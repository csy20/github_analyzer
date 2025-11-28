const {
  HttpError,
  fetchUser,
  fetchRepos,
  fetchLanguagesForRepo,
  fetchCommitActivity,
} = require("./githubClient");

const REPO_LIMIT = Number(process.env.REPO_LIMIT || 20);
const LANGUAGE_REPO_LIMIT = Number(process.env.LANGUAGE_REPO_LIMIT || REPO_LIMIT);
const COMMIT_REPO_LIMIT = Number(process.env.COMMIT_REPO_LIMIT || 8);
const COMMIT_ACTIVITY_RETRIES = Number(
  process.env.COMMIT_ACTIVITY_RETRIES || 3
);
const COMMIT_ACTIVITY_RETRY_DELAY = Number(
  process.env.COMMIT_ACTIVITY_RETRY_DELAY || 1200
);

async function buildDashboard(username) {
  if (!username) {
    throw new HttpError(400, "username is required");
  }

  const user = await fetchUser(username);
  const repos = await fetchRepos(username, REPO_LIMIT);

  if (!Array.isArray(repos) || repos.length === 0) {
    return {
      user: formatUser(user),
      totals: { repos: 0, stars: 0, forks: 0, commits: 0, commitReposAnalyzed: 0 },
      topRepos: [],
      languages: [],
      weeklyCommits: [],
      activeDays: [],
      warnings: ["No repositories found for this user"],
      generatedAt: new Date().toISOString(),
    };
  }

  const { totalStars, totalForks, topRepos } = summarizeRepos(repos);

  const sortedByPushed = [...repos].sort(
    (a, b) => new Date(b.pushed_at) - new Date(a.pushed_at)
  );

  const languageTargetRepos = sortedByPushed.slice(0, LANGUAGE_REPO_LIMIT);
  const languageData = await aggregateLanguages(languageTargetRepos);

  const commitTargetRepos = sortedByPushed
    .filter((repo) => !repo.fork)
    .slice(0, COMMIT_REPO_LIMIT);
  const commitData = await aggregateCommits(
    username,
    commitTargetRepos,
    COMMIT_ACTIVITY_RETRIES,
    COMMIT_ACTIVITY_RETRY_DELAY
  );

  return {
    user: formatUser(user),
    totals: {
      repos: repos.length,
      stars: totalStars,
      forks: totalForks,
      commits: commitData.totalCommits,
      commitReposAnalyzed: commitData.analyzedCount,
    },
    topRepos,
    languages: languageData.languages,
    weeklyCommits: commitData.weeklyCommits,
    activeDays: commitData.activeDays,
    warnings: [...languageData.warnings, ...commitData.warnings],
    generatedAt: new Date().toISOString(),
  };
}

function formatUser(user) {
  return {
    login: user.login,
    name: user.name || user.login,
    avatarUrl: user.avatar_url,
    htmlUrl: user.html_url,
    followers: user.followers,
    following: user.following,
    publicRepos: user.public_repos,
    bio: user.bio,
    company: user.company,
    location: user.location,
  };
}

function summarizeRepos(repos) {
  const sortedByStars = [...repos].sort(
    (a, b) => b.stargazers_count - a.stargazers_count
  );

  const totalStars = repos.reduce(
    (sum, repo) => sum + (repo.stargazers_count || 0),
    0
  );
  const totalForks = repos.reduce(
    (sum, repo) => sum + (repo.forks_count || 0),
    0
  );

  const topRepos = sortedByStars.slice(0, 6).map((repo) => ({
    name: repo.name,
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    url: repo.html_url,
    description: repo.description,
    defaultBranch: repo.default_branch,
  }));

  return { totalStars, totalForks, topRepos };
}

async function aggregateLanguages(repos) {
  const totals = {};
  const warnings = [];

  const results = await Promise.allSettled(
    repos.map((repo) => fetchLanguagesForRepo(repo))
  );

  results.forEach((result, idx) => {
    const repo = repos[idx];
    if (result.status === "fulfilled") {
      const languages = result.value || {};
      Object.entries(languages).forEach(([name, bytes]) => {
        totals[name] = (totals[name] || 0) + bytes;
      });
    } else {
      warnings.push(
        `Languages unavailable for ${repo.full_name || repo.name}: ${
          result.reason?.message || result.reason
        }`
      );
    }
  });

  const totalBytes = Object.values(totals).reduce(
    (sum, value) => sum + value,
    0
  );

  const languages = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({
      name,
      bytes,
      percent: totalBytes ? Number(((bytes / totalBytes) * 100).toFixed(2)) : 0,
    }));

  return { languages, warnings };
}

async function aggregateCommits(
  username,
  repos,
  retries,
  retryDelayMs
) {
  const warnings = [];
  const weeklyTotals = new Map();
  const weekdayTotals = Array(7).fill(0);
  let analyzedCount = 0;

  const results = await Promise.allSettled(
    repos.map((repo) =>
      fetchCommitActivity(username, repo.name, retries, retryDelayMs)
    )
  );

  results.forEach((result, idx) => {
    const repo = repos[idx];

    if (result.status === "fulfilled") {
      analyzedCount += 1;
      const weeks = result.value || [];
      weeks.forEach((weekEntry) => {
        const weekKey = weekEntry.week;
        weeklyTotals.set(
          weekKey,
          (weeklyTotals.get(weekKey) || 0) + (weekEntry.total || 0)
        );

        (weekEntry.days || []).forEach((count, dayIndex) => {
          weekdayTotals[dayIndex] =
            (weekdayTotals[dayIndex] || 0) + (count || 0);
        });
      });
    } else {
      warnings.push(
        `Commit stats unavailable for ${repo.full_name || repo.name}: ${
          result.reason?.message || result.reason
        }`
      );
    }
  });

  const weeklyCommits = [...weeklyTotals.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([weekStart, count]) => ({
      weekStart: new Date(weekStart * 1000).toISOString().slice(0, 10),
      count,
    }));

  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const activeDays = dayLabels.map((label, idx) => ({
    label,
    count: weekdayTotals[idx] || 0,
  }));

  const totalCommits = weeklyCommits.reduce(
    (sum, week) => sum + week.count,
    0
  );

  return { weeklyCommits, activeDays, totalCommits, analyzedCount, warnings };
}

module.exports = { buildDashboard };
