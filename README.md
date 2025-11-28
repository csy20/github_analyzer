# GitHub Commit Analytics Dashboard

Interactive dashboard that pulls GitHub repository data, aggregates commit activity, and visualizes languages, cadence, and top projects. Backend is an Express server that proxies GitHub's API; frontend uses Chart.js for visuals.

## Features
- Repository overview with stars, forks, and commit totals across analyzed repos
- Weekly commit momentum (last 52 weeks), active weekdays, and top repositories
- Language mix aggregation across recent repositories
- In-memory caching to reduce GitHub API calls (configurable TTL)
- Single-page UI served from the same server; ready to deploy as-is

## Prerequisites
- Node.js **18+** (uses built-in `fetch`)
- GitHub API token recommended (`GITHUB_TOKEN` or `GH_TOKEN`) to avoid rate limits for public data

## Getting started
```bash
cd github-analytics-dashboard
npm install

# Optional: set a token to increase rate limits
export GITHUB_TOKEN=ghp_your_token_here

npm start
# open http://localhost:3000
```

## Configuration (env vars)
- `PORT` – default `3000`
- `CACHE_TTL_MS` – cache time in milliseconds (default `300000` / 5 minutes)
- `REPO_LIMIT` – how many repos to fetch per user (default `20`)
- `LANGUAGE_REPO_LIMIT` – repos to sample for languages (default same as `REPO_LIMIT`)
- `COMMIT_REPO_LIMIT` – repos to sample for commit stats (default `8`)
- `COMMIT_ACTIVITY_RETRIES` – retries when GitHub responds `202` for commit stats (default `3`)
- `COMMIT_ACTIVITY_RETRY_DELAY` – delay between retries in ms (default `1200`)

## API
- `GET /api/dashboard?username={githubUser}` – returns aggregated data:
  - `user`, `totals` (repos, stars, forks, commits, commitReposAnalyzed)
  - `topRepos` (name, stars, forks, url, defaultBranch)
  - `languages` (name, bytes, percent)
  - `weeklyCommits` (weekStart, count)
  - `activeDays` (label, count)
  - `warnings` (non-fatal issues from GitHub API)

## Notes
- Commit stats come from GitHub's `stats/commit_activity` endpoint; GitHub may return `202` while generating data. The service retries briefly and surfaces a warning if stats are still unavailable.
- All caching is in-memory. For multi-instance deployments, swap `MemoryCache` in `src/cache.js` with a shared store (Redis, etc.).
