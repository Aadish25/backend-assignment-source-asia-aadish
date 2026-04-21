# Rate-Limited API

Backend assignment implementation of a rate-limited API using Express, Redis, and Bull queue.

## Steps to Run the Project

### Option 1: Run Locally

1. Start Redis:
  - `docker run --name rl-redis -p 6379:6379 -d redis:7`
2. Install dependencies:
  - `npm install`
3. Create a `.env` file (or export env vars) with:
  - `PORT=3000`
  - `REDIS_URL=redis://localhost:6379`
  - `RATE_LIMIT_MAX=5`
  - `RATE_LIMIT_WINDOW_MS=60000`
  - `WORKER_CONCURRENCY=5`
4. Start the app:
  - `npm run dev`
5. Server runs at:
  - `http://localhost:3000`

### Option 2: Run with Docker Compose

1. Start app + Redis:
  - `docker compose up --build`
2. App is available at:
  - `http://localhost:3001`
3. Stop containers:
  - `docker compose down`

### Run Tests

- `npm test`
- `npx jest tests/request.test.js --runInBand`
- `npx jest tests/rateLimiter.test.js --runInBand`
- `npx jest tests/concurrent.test.js --runInBand`

## Design Decisions

1. Sliding window rate limiting with Redis Lua script.
  - Chosen to avoid bursty behavior at fixed-window boundaries.
  - Lua script keeps read/write operations atomic under concurrent requests.

2. Queue-based request handling with Bull.
  - `/request` returns `202 Accepted` because processing is asynchronous.
  - Helps absorb spikes and keeps API response time stable.

3. Redis as centralized state store.
  - Rate limiting and per-user stats are maintained in one fast data store.
  - Supports easier horizontal scaling than in-memory process state.

4. API surface kept minimal.
  - `POST /request` for incoming work.
  - `GET /stats?user_id=<id>` for user usage visibility.

## API Endpoints

- `POST /request`
  - Body: `{ "user_id": "u1", "payload": { ... } }`
  - Success: `202 { success, request_id, timestamp }`
  - Rate-limited: `429 { error, code, retryAfter }`

- `GET /stats?user_id=u1`
  - Response: `200 { user_id, total_requests, requests_last_minute, first_seen, last_seen }`

## What I Would Improve with More Time

1. Add end-to-end integration tests with real Redis and worker processes in Docker.
2. Add per-request status tracking endpoint by `request_id` (queued, processing, done, failed).
3. Add observability: structured logs, queue metrics, and alerts on rejection/error rates.
4. Add resilience features: retry/backoff policy tuning, dead-letter queue strategy, and idempotency handling.
5. Harden deployment: health checks, graceful shutdown improvements, and autoscaling-friendly worker setup.

## Project Structure

```text
src/
  app.js
  server.js
  routes/
  middleware/
  queue/
  services/
  config/
tests/
```

## Azure Deployment Workflow

GitHub Actions workflow file: `azure/azure-deploy.yml`

Runs on push to `main` and performs:
- Azure login
- ACR login
- image build and push
- Azure Web App deployment

Required repository secrets:
- `AZURE_CREDENTIALS`
- `ACR_NAME`
- `ACR_LOGIN_SERVER`
- `AZURE_WEBAPP_NAME`
