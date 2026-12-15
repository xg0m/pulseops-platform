import express, { type Express } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requireAuth, signToken } from "./auth.js";
import { defaultHttpProbe, runMonitorCheck } from "./checker.js";
import { MonitorStore } from "./store.js";
import { CreateMonitorSchema, type AlertFn, type ProbeFn } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface AppOptions {
  store?: MonitorStore;
  authSecret?: string;
  probeFn?: ProbeFn;
  onAlert?: AlertFn;
}

export function createApp(options: AppOptions = {}): Express {
  const store = options.store ?? new MonitorStore();
  const authSecret = options.authSecret ?? process.env.AUTH_SECRET ?? "pulseops-dev-secret";
  const probeFn = options.probeFn ?? defaultHttpProbe;
  const onAlert = options.onAlert;

  const app = express();
  app.use(express.json());
  app.use(express.static(path.resolve(__dirname, "../public")));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "pulseops-platform" });
  });

  app.post("/api/v1/auth/token", (req, res) => {
    const operator = typeof req.body?.operator === "string" && req.body.operator.trim()
      ? req.body.operator.trim()
      : "demo-operator";
    const token = signToken(
      { sub: operator, role: "operator", exp: Date.now() + 1000 * 60 * 60 * 12 },
      authSecret,
    );
    res.json({ token, tokenType: "Bearer", expiresInSeconds: 43200 });
  });

  app.get("/api/v1/status", (_req, res) => {
    res.json(store.getStatusSummary());
  });

  app.get("/api/v1/incidents", (_req, res) => {
    res.json({ incidents: store.listIncidents() });
  });

  const auth = requireAuth(authSecret);

  app.get("/api/v1/monitors", auth, (_req, res) => {
    res.json({ monitors: store.listMonitors() });
  });

  app.post("/api/v1/monitors", auth, (req, res) => {
    const parsed = CreateMonitorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
      return;
    }
    const monitor = store.createMonitor(parsed.data);
    res.status(201).json(monitor);
  });

  app.post("/api/v1/monitors/:id/check", auth, async (req, res) => {
    const monitor = store.getMonitor(req.params.id);
    if (!monitor) {
      res.status(404).json({ error: "Monitor not found" });
      return;
    }
    const outcome = await runMonitorCheck(store, monitor, probeFn, onAlert);
    res.json({ monitor, ...outcome });
  });

  app.delete("/api/v1/monitors/:id", auth, (req, res) => {
    const removed = store.deleteMonitor(req.params.id);
    if (!removed) {
      res.status(404).json({ error: "Monitor not found" });
      return;
    }
    res.status(204).send();
  });

  return app;
}
