const express = require("express");
const crypto = require("crypto");
const rateLimiter = require("../middleware/rateLimiter");
const { enqueueRequestJob } = require("../queue/requestQueue");

const router = express.Router();

function makeError(message, code, statusCode) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

function sanitizeUserId(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

function sanitizePayload(value) {
  if (typeof value === "string") {
    return value.trim();
  }

  if (value && typeof value === "object") {
    return value;
  }

  return "";
}

router.post("/", rateLimiter, async (req, res) => {
  const userId = sanitizeUserId(req.body.user_id);
  const payload = sanitizePayload(req.body.payload);

  if (!userId) {
    throw makeError("user_id is required", "INVALID_USER_ID", 400);
  }

  if (payload === "") {
    throw makeError("payload is required", "INVALID_PAYLOAD", 400);
  }

  const requestId = crypto.randomUUID();
  await enqueueRequestJob(
    {
      user_id: userId,
      payload,
    },
    requestId
  );

  res.status(202).json({
    success: true,
    request_id: requestId,
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
