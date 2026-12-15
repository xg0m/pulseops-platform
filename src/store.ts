import crypto from "node:crypto";
import type { CheckResult, CreateMonitorInput, Incident, Monitor } from "./types.js";

export class MonitorStore {
  private monitors = new Map<string, Monitor>();
  private checks: CheckResult[] = [];
  private incidents: Incident[] = [];

  createMonitor(input: CreateMonitorInput): Monitor {
    const monitor: Monitor = {
      ...input,
      id: `mon_${crypto.randomBytes(6).toString("hex")}`,
      createdAt: new Date().toISOString(),
      consecutiveFailures: 0,
      state: "UNKNOWN",
      lastCheckedAt: null,
      lastLatencyMs: null,
    };
    this.monitors.set(monitor.id, monitor);
    return monitor;
  }

  listMonitors(): Monitor[] {
    return Array.from(this.monitors.values());
  }

  getMonitor(id: string): Monitor | undefined {
    return this.monitors.get(id);
  }

  deleteMonitor(id: string): boolean {
    return this.monitors.delete(id);
  }

  recordCheck(result: CheckResult): void {
    this.checks.unshift(result);
    if (this.checks.length > 500) {
      this.checks.length = 500;
    }
  }

  listChecks(monitorId?: string): CheckResult[] {
    return monitorId ? this.checks.filter((c) => c.monitorId === monitorId) : [...this.checks];
  }

  findOpenIncident(monitorId: string): Incident | undefined {
    return this.incidents.find((i) => i.monitorId === monitorId && i.status === "OPEN");
  }

  openIncident(monitor: Monitor, reason: string): Incident {
    const incident: Incident = {
      id: `inc_${crypto.randomBytes(6).toString("hex")}`,
      monitorId: monitor.id,
      monitorName: monitor.name,
      status: "OPEN",
      openedAt: new Date().toISOString(),
      resolvedAt: null,
      reason,
    };
    this.incidents.unshift(incident);
    return incident;
  }

  resolveIncident(incident: Incident): Incident {
    incident.status = "RESOLVED";
    incident.resolvedAt = new Date().toISOString();
    return incident;
  }

  listIncidents(): Incident[] {
    return [...this.incidents];
  }

  getStatusSummary() {
    const monitors = this.listMonitors();
    const totalChecks = this.checks.length;
    const okChecks = this.checks.filter((c) => c.ok).length;
    const latencies = this.checks.map((c) => c.latencyMs).sort((a, b) => a - b);
    const p95Index = latencies.length ? Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95)) : 0;
    const p95LatencyMs = latencies.length ? latencies[p95Index] : 0;
    const openIncidents = this.incidents.filter((i) => i.status === "OPEN");

    const overallStatus = openIncidents.length > 0
      ? "INCIDENT_ACTIVE"
      : monitors.some((m) => m.state === "DEGRADED")
        ? "DEGRADED"
        : "ALL_OPERATIONAL";

    return {
      overallStatus,
      monitorCount: monitors.length,
      openIncidentCount: openIncidents.length,
      uptimePercent: totalChecks ? Number(((okChecks / totalChecks) * 100).toFixed(2)) : 100,
      p95LatencyMs,
      monitors,
      openIncidents,
    };
  }
}
