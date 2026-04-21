const request = require("supertest");

const mockWindowByKey = new Map();
let mockNow = 0;

function mockRunSlidingWindow(key, now, windowMs, limit) {
  const timestamps = mockWindowByKey.get(key) || [];
  const fresh = timestamps.filter((ts) => ts > now - windowMs);

  if (fresh.length >= limit) {
    const oldest = fresh[0];
    const retryAfterMs = Math.max(0, windowMs - (now - oldest));
    mockWindowByKey.set(key, fresh);
    return [0, fresh.length, retryAfterMs];
  }

  fresh.push(now);
  mockWindowByKey.set(key, fresh);
  return [1, fresh.length, 0];
}

jest.mock("../src/config/redis", () => ({
  getRedisClient: () => ({
    eval: async (_script, _numKeys, key, now, windowMs, maxRequests) =>
      mockRunSlidingWindow(key, Number(now), Number(windowMs), Number(maxRequests)),
  }),
}));

jest.mock("../src/queue/requestQueue", () => ({
  enqueueRequestJob: async () => ({ id: "mock-job" }),
}));

const app = require("../src/app");

describe("rate limiter", () => {
  const originalRateLimitMax = process.env.RATE_LIMIT_MAX;
  const originalRateLimitWindow = process.env.RATE_LIMIT_WINDOW_MS;
  let dateNowSpy;

  beforeEach(() => {
    mockWindowByKey.clear();
    mockNow = 1_000;
    process.env.RATE_LIMIT_MAX = "5";
    process.env.RATE_LIMIT_WINDOW_MS = "60000";
    dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => mockNow);
  });

  afterEach(() => {
    dateNowSpy.mockRestore();
    process.env.RATE_LIMIT_MAX = originalRateLimitMax;
    process.env.RATE_LIMIT_WINDOW_MS = originalRateLimitWindow;
  });

  it("allows first five requests and rejects sixth", async () => {
    for (let i = 0; i < 5; i += 1) {
      const allowed = await request(app).post("/request").send({
        user_id: "user-a",
        payload: { index: i },
      });
      expect(allowed.status).toBe(202);
    }

    const blocked = await request(app).post("/request").send({
      user_id: "user-a",
      payload: { index: 6 },
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(typeof blocked.body.retryAfter).toBe("number");
  });

  it("resets after the sliding window elapses", async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post("/request").send({
        user_id: "user-b",
        payload: { index: i },
      });
      expect(res.status).toBe(202);
    }

    const blocked = await request(app).post("/request").send({
      user_id: "user-b",
      payload: { index: 6 },
    });
    expect(blocked.status).toBe(429);

    mockNow += 60001;

    const afterWindow = await request(app).post("/request").send({
      user_id: "user-b",
      payload: { index: 7 },
    });
    expect(afterWindow.status).toBe(202);
  });
});
