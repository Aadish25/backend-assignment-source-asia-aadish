const Redis = require("ioredis");

let redisClient;

function getRedisClient() {
  if (!redisClient) {
    const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
    });
  }

  return redisClient;
}

async function closeRedisClient() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = undefined;
  }
}

module.exports = {
  getRedisClient,
  closeRedisClient,
};
