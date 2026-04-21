const express = require("express");
const { getStats } = require("../services/statsService");

const router = express.Router();

function makeError(message, code, statusCode) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

router.get("/", async (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id.trim() : "";

  if (!userId) {
    throw makeError("user_id query parameter is required", "INVALID_USER_ID", 400);
  }

  const stats = await getStats(userId);

  res.status(200).json(stats);
});

module.exports = router;
