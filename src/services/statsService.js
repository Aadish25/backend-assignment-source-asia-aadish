const { getRedisClient } = require("../config/redis");

function statsKey(userId) {
  return `stats:${userId}`;
}

function rateLimitKey(userId) {
  return `rate_limit:${userId}`;
}

async function trackAcceptedRequest(userId) {
  const redis = getRedisClient();
  const now = new Date().toISOString();
  const key = statsKey(userId);

  const existingFirstSeen = await redis.hget(key, "first_seen");
  const multi = redis.multi();
  multi.hincrby(key, "total", 1);
  multi.hset(key, "last_seen", now);

  if (!existingFirstSeen) {
    multi.hset(key, "first_seen", now);
  }

  await multi.exec();
}

async function getStats(userId) {
  const redis = getRedisClient();
  const statsHashKey = statsKey(userId);
  const limiterKey = rateLimitKey(userId);
  const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60000);
  const minScore = Date.now() - windowMs;

  const [stats, lastMinuteCount] = await Promise.all([
    redis.hgetall(statsHashKey),
    redis.zcount(limiterKey, minScore, "+inf"),
  ]);

  return {
    user_id: userId,
    total_requests: Number(stats.total || 0),
    requests_last_minute: Number(lastMinuteCount || 0),
    first_seen: stats.first_seen || null,
    last_seen: stats.last_seen || null,
  };
}

module.exports = {
  trackAcceptedRequest,
  getStats,
};
