import { z } from "zod";

export const CreateMonitorSchema = z.object({
  name: z.string().min(2).max(80),
  url: z.string().url(),
  method: z.enum(["GET", "HEAD"]).default("GET"),
  expectedStatus: z.number().int().min(100).max(599).default(200),
  timeoutMs: z.number().int().min(200).max(30000).default(5000),
  failureThreshold: z.number().int().min(1).max(10).default(2),
});

export type CreateMonitorInput = z.infer<typeof CreateMonitorSchema>;

export type ServiceState = "OPERATIONAL" | "DEGRADED" | "DOWN" | "UNKNOWN";

export interface Monitor extends CreateMonitorInput {
  id: string;
  createdAt: string;
  consecutiveFailures: number;
  state: ServiceState;
  lastCheckedAt: string | null;
  lastLatencyMs: number | null;
}

export interface CheckResult {
  id: string;
  monitorId: string;
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  error: string | null;
  checkedAt: string;
}

export interface Incident {
  id: string;
  monitorId: string;
  monitorName: string;
  status: "OPEN" | "RESOLVED";
  openedAt: string;
  resolvedAt: string | null;
  reason: string;
}

export interface ProbeOutcome {
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  error: string | null;
}

export type ProbeFn = (monitor: Monitor) => Promise<ProbeOutcome>;
export type AlertFn = (incident: Incident) => void | Promise<void>;
