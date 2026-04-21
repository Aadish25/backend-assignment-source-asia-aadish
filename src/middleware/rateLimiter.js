const { getRedisClient } = require("../config/redis");

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local max_requests = tonumber(ARGV[3])
local member = ARGV[4]

local min_score = now - window_ms
redis.call("ZREMRANGEBYSCORE", key, 0, min_score)

local count = redis.call("ZCARD", key)
if count >= max_requests then
  local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
  local retry_after_ms = window_ms

  if oldest[2] then
    retry_after_ms = window_ms - (now - tonumber(oldest[2]))
  end

  if retry_after_ms < 0 then
    retry_after_ms = 0
  end

  return {0, count, retry_after_ms}
end

redis.call("ZADD", key, now, member)
redis.call("PEXPIRE", key, window_ms)
return {1, count + 1, 0}
`;

function createRateLimitError(retryAfterMs) {
  const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  const err = new Error("Rate limit exceeded");
  err.code = "RATE_LIMIT_EXCEEDED";
  err.statusCode = 429;
  err.retryAfter = retryAfterSeconds;
  return err;
}

function createRedisUnavailableError() {
  const err = new Error("Rate limiter unavailable");
  err.code = "RATE_LIMITER_UNAVAILABLE";
  err.statusCode = 503;
  return err;
}

async function rateLimiter(req, _res, next) {
  const userId = typeof req.body.user_id === "string" ? req.body.user_id.trim() : "";
  if (!userId) {
    return next();
  }

  const redis = getRedisClient();
  const now = Date.now();
  const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60000);
  const maxRequests = Number(process.env.RATE_LIMIT_MAX || 5);
  const key = `rate_limit:${userId}`;
  const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;

  try {
    const result = await redis.eval(
      SLIDING_WINDOW_LUA,
      1,
      key,
      now,
      windowMs,
      maxRequests,
      member
    );

    const [allowed, _count, retryAfterMs] = Array.isArray(result) ? result : [0, 0, windowMs];
    if (Number(allowed) !== 1) {
      throw createRateLimitError(Number(retryAfterMs) || windowMs);
    }

    return next();
  } catch (err) {
    if (err.code === "RATE_LIMIT_EXCEEDED") {
      return next(err);
    }

    return next(createRedisUnavailableError());
  }
}

module.exports = rateLimiter;
