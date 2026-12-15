import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Incident, ProbeOutcome } from "../src/types.js";

describe("PulseOps Platform API & Incident State Machine", () => {
  it("protects monitor creation with HMAC Bearer auth and validates payloads", async () => {
    const app = createApp({ authSecret: "test-secret" });

    const unauth = await request(app).post("/api/v1/monitors").send({
      name: "Billing API",
      url: "https://example.com/health",
    });
    expect(unauth.status).toBe(401);

    const tokenRes = await request(app).post("/api/v1/auth/token").send({ operator: "oliwier" });
    expect(tokenRes.status).toBe(200);
    const token = tokenRes.body.token as string;

    const badPayload = await request(app)
      .post("/api/v1/monitors")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "x", url: "not-a-url" });
    expect(badPayload.status).toBe(400);

    const created = await request(app)
      .post("/api/v1/monitors")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Billing API", url: "https://example.com/health", failureThreshold: 2 });
    expect(created.status).toBe(201);
    expect(created.body.state).toBe("UNKNOWN");
  });

  it("opens an incident after consecutive failures and auto-resolves upon recovery", async () => {
    const outcomes: ProbeOutcome[] = [
      { ok: false, statusCode: 503, latencyMs: 120, error: "Expected HTTP 200, got 503" },
      { ok: false, statusCode: 503, latencyMs: 140, error: "Expected HTTP 200, got 503" },
      { ok: true, statusCode: 200, latencyMs: 42, error: null },
    ];
    const alerts: Incident[] = [];
    const app = createApp({
      authSecret: "test-secret",
      probeFn: async () => outcomes.shift() ?? { ok: true, statusCode: 200, latencyMs: 25, error: null },
      onAlert: (inc) => {
        alerts.push({ ...inc });
      },
    });

    const { body: authBody } = await request(app).post("/api/v1/auth/token").send({});
    const authHeader = `Bearer ${authBody.token}`;

    const { body: mon } = await request(app)
      .post("/api/v1/monitors")
      .set("Authorization", authHeader)
      .send({ name: "Auth Service", url: "https://auth.internal/health", failureThreshold: 2 });

    const first = await request(app)
      .post(`/api/v1/monitors/${mon.id}/check`)
      .set("Authorization", authHeader);
    expect(first.body.monitor.state).toBe("DEGRADED");
    expect(first.body.incident).toBeNull();

    const second = await request(app)
      .post(`/api/v1/monitors/${mon.id}/check`)
      .set("Authorization", authHeader);
    expect(second.body.monitor.state).toBe("DOWN");
    expect(second.body.incident.status).toBe("OPEN");

    const statusDown = await request(app).get("/api/v1/status");
    expect(statusDown.body.overallStatus).toBe("INCIDENT_ACTIVE");
    expect(statusDown.body.openIncidentCount).toBe(1);

    const third = await request(app)
      .post(`/api/v1/monitors/${mon.id}/check`)
      .set("Authorization", authHeader);
    expect(third.body.monitor.state).toBe("OPERATIONAL");
    expect(third.body.incident.status).toBe("RESOLVED");

    expect(alerts.map((a) => a.status)).toEqual(["OPEN", "RESOLVED"]);
  });
});
