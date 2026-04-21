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

describe("concurrent request behavior", () => {
  const originalRateLimitMax = process.env.RATE_LIMIT_MAX;
  const originalRateLimitWindow = process.env.RATE_LIMIT_WINDOW_MS;
  let dateNowSpy;

  beforeEach(() => {
    mockWindowByKey.clear();
    mockNow = 10_000;
    process.env.RATE_LIMIT_MAX = "5";
    process.env.RATE_LIMIT_WINDOW_MS = "60000";
    dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => mockNow);
  });

  afterEach(() => {
    dateNowSpy.mockRestore();
    process.env.RATE_LIMIT_MAX = originalRateLimitMax;
    process.env.RATE_LIMIT_WINDOW_MS = originalRateLimitWindow;
  });

  it("allows exactly 5 out of 10 parallel requests", async () => {
    const userId = "concurrent-user";
    const tasks = Array.from({ length: 10 }, (_, idx) =>
      request(app).post("/request").send({
        user_id: userId,
        payload: { index: idx },
      })
    );

    const responses = await Promise.all(tasks);
    const accepted = responses.filter((res) => res.status === 202).length;
    const rejected = responses.filter((res) => res.status === 429).length;

    expect(accepted).toBe(5);
    expect(rejected).toBe(5);
  });
});
