const request = require("supertest");

jest.mock("../src/config/redis", () => ({
  getRedisClient: () => ({
    eval: async () => [1, 1, 0],
  }),
}));

jest.mock("../src/queue/requestQueue", () => ({
  enqueueRequestJob: async () => ({ id: "mock-job" }),
}));

jest.mock("../src/services/statsService", () => ({
  trackAcceptedRequest: async () => {},
  getStats: async (userId) => ({
    user_id: userId,
    total_requests: 1,
    requests_last_minute: 1,
    first_seen: "2026-01-01T00:00:00.000Z",
    last_seen: "2026-01-01T00:00:01.000Z",
  }),
}));

const app = require("../src/app");

describe("request routes", () => {
  it("accepts valid request payload", async () => {
    const res = await request(app).post("/request").send({
      user_id: "user-1",
      payload: { action: "submit" },
    });

    expect(res.status).toBe(202);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.request_id).toBe("string");
    expect(typeof res.body.timestamp).toBe("string");
  });

  it("rejects missing user_id", async () => {
    const res = await request(app).post("/request").send({
      payload: { action: "submit" },
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "user_id is required",
      code: "INVALID_USER_ID",
    });
  });

  it("rejects user_id with only whitespace", async () => {
    const res = await request(app).post("/request").send({
      user_id: "   ",
      payload: { action: "submit" },
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "user_id is required",
      code: "INVALID_USER_ID",
    });
  });

  it("rejects invalid payload", async () => {
    const res = await request(app).post("/request").send({
      user_id: "user-2",
      payload: "",
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "payload is required",
      code: "INVALID_PAYLOAD",
    });
  });

  it("returns stats for a user", async () => {
    const res = await request(app).get("/stats").query({ user_id: "stats-user" });

    expect(res.status).toBe(200);
    expect(res.body.user_id).toBe("stats-user");
    expect(res.body.total_requests).toBe(1);
    expect(typeof res.body.first_seen).toBe("string");
    expect(typeof res.body.last_seen).toBe("string");
  });
});
