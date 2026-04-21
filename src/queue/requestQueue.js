const Queue = require("bull");
const { trackAcceptedRequest } = require("../services/statsService");

let requestQueue;
let workerInitialized = false;

function getRequestQueue() {
  if (!requestQueue) {
    const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
    requestQueue = new Queue("request-processing", redisUrl, {
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
  }

  return requestQueue;
}

function initializeRequestWorker() {
  if (workerInitialized) {
    return;
  }

  const queue = getRequestQueue();
  const workerConcurrency = Number(process.env.WORKER_CONCURRENCY || 5);

  queue.process(workerConcurrency, async (job) => {
    const { user_id: userId } = job.data;
    await trackAcceptedRequest(userId);
    return { processed_at: new Date().toISOString() };
  });

  workerInitialized = true;
}

async function enqueueRequestJob(data, requestId) {
  const queue = getRequestQueue();
  return queue.add(
    {
      ...data,
      request_id: requestId,
      enqueued_at: new Date().toISOString(),
    },
    {
      jobId: requestId,
    }
  );
}

module.exports = {
  enqueueRequestJob,
  initializeRequestWorker,
};
