const BASE_URL = "https://api.github.com";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function githubRequest(path, init = {}) {
  const headers = {
    "User-Agent": "github-analytics-dashboard",
    Accept: "application/vnd.github+json",
    ...init.headers,
  };

  if (TOKEN) {
    headers.Authorization = `Bearer ${TOKEN}`;
  }

  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  return fetch(url, { ...init, headers });
}

async function githubJson(path, init = {}) {
  const res = await githubRequest(path, init);
  await ensureOk(res);
  return res.json();
}

async function ensureOk(res) {
  if (res.ok) return;

  const status = res.status;
  const isRateLimited =
    status === 403 && res.headers.get("x-ratelimit-remaining") === "0";
  const message = await extractErrorMessage(res);

  if (isRateLimited) {
    throw new HttpError(429, `GitHub rate limit exceeded: ${message}`);
  }

  throw new HttpError(status, message || "GitHub API error");
}

async function extractErrorMessage(res) {
  try {
    const payload = await res.json();
    if (payload && payload.message) {
      return payload.message;
    }
    return JSON.stringify(payload);
  } catch (_err) {
    return res.statusText || "Unknown error";
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchUser(username) {
  return githubJson(`/users/${encodeURIComponent(username)}`);
}

async function fetchRepos(username, limit) {
  const perPage = Math.min(Math.max(limit, 1), 100);
  return githubJson(
    `/users/${encodeURIComponent(
      username
    )}/repos?per_page=${perPage}&sort=updated`
  );
}

async function fetchLanguagesForRepo(repo) {
  return githubJson(repo.languages_url);
}

async function fetchCommitActivity(owner, repo, retries = 3, delayMs = 1200) {
  const path = `/repos/${encodeURIComponent(
    owner
  )}/${encodeURIComponent(repo)}/stats/commit_activity`;

  for (let attempt = 0; attempt < retries; attempt += 1) {
    const res = await githubRequest(path);
    if (res.status === 202) {
      await wait(delayMs);
      continue;
    }

    await ensureOk(res);
    return res.json();
  }

  throw new HttpError(
    504,
    `GitHub is still generating commit statistics for ${owner}/${repo}. Please try again shortly.`
  );
}

module.exports = {
  HttpError,
  githubJson,
  githubRequest,
  fetchUser,
  fetchRepos,
  fetchLanguagesForRepo,
  fetchCommitActivity,
  wait,
};
