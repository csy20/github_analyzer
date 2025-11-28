const path = require("path");
const express = require("express");
const { MemoryCache } = require("./cache");
const { buildDashboard } = require("./dashboardService");
const { HttpError } = require("./githubClient");

const PORT = Number(process.env.PORT || 3000);
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS || 5 * 60 * 1000);

const app = express();
const cache = new MemoryCache(CACHE_TTL_MS);

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    cacheTtlMs: CACHE_TTL_MS,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/dashboard", async (req, res) => {
  const username = (req.query.username || "").trim();

  if (!username) {
    return res.status(400).json({ error: "username query parameter is required" });
  }

  const cacheKey = `dashboard:${username.toLowerCase()}`;
  const cached = cache.get(cacheKey);

  if (cached) {
    return res.json({ ...cached, cached: true });
  }

  try {
    const payload = await buildDashboard(username);
    cache.set(cacheKey, payload);
    res.json({ ...payload, cached: false });
  } catch (err) {
    handleError(res, err);
  }
});

// Fallback to index for direct browser navigation.
app.use((req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.use((err, req, res, _next) => {
  handleError(res, err);
});

function handleError(res, error) {
  if (error instanceof HttpError) {
    return res
      .status(error.status || 500)
      .json({ error: error.message, status: error.status });
  }

  console.error("Unexpected error", error);
  return res.status(500).json({ error: "Unexpected server error" });
}

app.listen(PORT, () => {
  console.log(`GitHub analytics server running on http://localhost:${PORT}`);
});
