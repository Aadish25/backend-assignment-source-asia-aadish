require("express-async-errors");
require("dotenv").config();

const express = require("express");
const requestRouter = require("./routes/request");
const statsRouter = require("./routes/stats");

const app = express();

app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/request", requestRouter);
app.use("/stats", statsRouter);

app.use((req, res) => {
  res.status(404).json({
    error: "Not Found",
    code: "NOT_FOUND",
  });
});

app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  const body = {
    error: err.message || "Internal Server Error",
    code: err.code || "INTERNAL_ERROR",
  };

  if (typeof err.retryAfter === "number") {
    body.retryAfter = err.retryAfter;
  }

  res.status(status).json(body);
});

module.exports = app;
