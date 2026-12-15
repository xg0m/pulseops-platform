import crypto from "node:crypto";
import type { MonitorStore } from "./store.js";
import type { AlertFn, CheckResult, Incident, Monitor, ProbeFn, ProbeOutcome } from "./types.js";

export async function defaultHttpProbe(monitor: Monitor): Promise<ProbeOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), monitor.timeoutMs);
  const start = performance.now();

  try {
    const res = await fetch(monitor.url, {
      method: monitor.method,
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    const ok = res.status === monitor.expectedStatus;
    return {
      ok,
      statusCode: res.status,
      latencyMs,
      error: ok ? null : `Expected HTTP ${monitor.expectedStatus}, got ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      ok: false,
      statusCode: null,
      latencyMs,
      error: err instanceof Error ? err.message : "Network probe failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runMonitorCheck(
  store: MonitorStore,
  monitor: Monitor,
  probeFn: ProbeFn = defaultHttpProbe,
  onAlert?: AlertFn,
): Promise<{ check: CheckResult; incident: Incident | null }> {
  const outcome = await probeFn(monitor);
  const checkedAt = new Date().toISOString();

  const check: CheckResult = {
    id: `chk_${crypto.randomBytes(6).toString("hex")}`,
    monitorId: monitor.id,
    ok: outcome.ok,
    statusCode: outcome.statusCode,
    latencyMs: outcome.latencyMs,
    error: outcome.error,
    checkedAt,
  };

  monitor.lastCheckedAt = checkedAt;
  monitor.lastLatencyMs = outcome.latencyMs;
  store.recordCheck(check);

  let affectedIncident: Incident | null = null;

  if (outcome.ok) {
    monitor.consecutiveFailures = 0;
    monitor.state = outcome.latencyMs > monitor.timeoutMs * 0.7 ? "DEGRADED" : "OPERATIONAL";
    const open = store.findOpenIncident(monitor.id);
    if (open) {
      affectedIncident = store.resolveIncident(open);
      if (onAlert) await onAlert(affectedIncident);
    }
  } else {
    monitor.consecutiveFailures += 1;
    if (monitor.consecutiveFailures >= monitor.failureThreshold) {
      monitor.state = "DOWN";
      if (!store.findOpenIncident(monitor.id)) {
        affectedIncident = store.openIncident(monitor, outcome.error ?? "Health check failed");
        if (onAlert) await onAlert(affectedIncident);
      }
    } else {
      monitor.state = "DEGRADED";
    }
  }

  return { check, incident: affectedIncident };
}
