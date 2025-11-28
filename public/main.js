const form = document.getElementById("user-form");
const usernameInput = document.getElementById("username");
const statusEl = document.getElementById("status");
const repoCards = document.getElementById("repo-cards");
const warningsEl = document.getElementById("warnings");

const charts = {};

const palette = ["#22d3ee", "#10b981", "#f59e0b", "#0ea5e9", "#34d399", "#fb923c"];

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = usernameInput.value.trim();
  if (!username) {
    setStatus("Please enter a GitHub username.", "error");
    return;
  }
  loadDashboard(username);
});

async function loadDashboard(username) {
  setStatus(`Fetching data for ${username}...`, "loading");

  try {
    const res = await fetch(`/api/dashboard?username=${encodeURIComponent(username)}`);
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      const message = payload.error || "Failed to fetch dashboard data.";
      throw new Error(message);
    }

    const data = await res.json();
    renderDashboard(username, data);
    const cachedLabel = data.cached ? " (cached)" : "";
    setStatus(`Updated analytics for ${username}${cachedLabel}`, "success");
  } catch (err) {
    console.error(err);
    setStatus(err.message || "Unexpected error", "error");
  }
}

function renderDashboard(username, data) {
  updateProfile(data.user);
  updateStats(data.totals);
  renderRepoCards(data.topRepos);
  renderWarnings(data.warnings);
  renderCharts(data);
  if (!usernameInput.value) {
    usernameInput.value = username;
  }
}

function updateProfile(user = {}) {
  const avatar = document.getElementById("avatar");
  const name = document.getElementById("name");
  const profileLink = document.getElementById("profile-link");
  const bio = document.getElementById("bio");
  const location = document.getElementById("location");

  avatar.src = user.avatarUrl || "";
  avatar.alt = `${user.login || "User"} avatar`;
  name.textContent = user.name || user.login || "Unknown user";
  profileLink.href = user.htmlUrl || "#";
  profileLink.textContent = `@${user.login || "profile"}`;
  bio.textContent = user.bio || "";
  location.textContent = user.location || user.company || "";
}

function updateStats(totals = {}) {
  document.getElementById("stat-repos").textContent = formatNumber(totals.repos);
  document.getElementById("stat-stars").textContent = formatNumber(totals.stars);
  document.getElementById("stat-forks").textContent = formatNumber(totals.forks);
  document.getElementById("stat-commits").textContent = formatNumber(totals.commits);
  document.getElementById(
    "stat-commit-repos"
  ).textContent = `${formatNumber(totals.commitReposAnalyzed)} repos analyzed`;
}

function renderRepoCards(repos = []) {
  if (!repos.length) {
    repoCards.innerHTML = `<p class="empty">No repositories to display.</p>`;
    return;
  }

  repoCards.innerHTML = repos
    .map(
      (repo) => `
      <article class="repo-card">
        <h4><a href="${repo.url}" target="_blank" rel="noreferrer">${repo.name}</a></h4>
        <p class="meta">${repo.description || "No description provided."}</p>
        <div class="repo-meta">
          <span>⭐ ${formatNumber(repo.stars)}</span>
          <span>🍴 ${formatNumber(repo.forks)}</span>
          <span>↗ ${repo.defaultBranch}</span>
        </div>
      </article>
    `
    )
    .join("");
}

function renderWarnings(warnings = []) {
  if (!warnings.length) {
    warningsEl.hidden = true;
    warningsEl.innerHTML = "";
    return;
  }

  warningsEl.hidden = false;
  warningsEl.innerHTML = warnings
    .map(
      (msg) => `
        <div><span class="warning-badge">Heads up</span>${msg}</div>
      `
    )
    .join("");
}

function renderCharts(data) {
  renderWeeklyChart(data.weeklyCommits || []);
  renderLanguagesChart(data.languages || []);
  renderTopReposChart(data.topRepos || []);
  renderActiveDaysChart(data.activeDays || []);
}

function renderWeeklyChart(weekly) {
  const ctx = document.getElementById("weekly-chart");
  const labels = weekly.map((w) => w.weekStart);
  const values = weekly.map((w) => w.count);
  const gradient = ctx.getContext("2d").createLinearGradient(0, 0, 0, 180);
  gradient.addColorStop(0, "rgba(34, 211, 238, 0.4)");
  gradient.addColorStop(1, "rgba(34, 211, 238, 0.05)");

  updateChart("weekly", ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Commits",
          data: values,
          borderColor: "#22d3ee",
          backgroundColor: gradient,
          fill: true,
          tension: 0.35,
        },
      ],
    },
    options: {
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: { ticks: { maxTicksLimit: 12, color: "#cbd5e1" } },
        y: { beginAtZero: true, ticks: { color: "#cbd5e1" } },
      },
      animation: { duration: 400 },
    },
  });
}

function renderLanguagesChart(languages) {
  const ctx = document.getElementById("language-chart");
  const labels = languages.map((l) => `${l.name} (${l.percent}%)`);
  const values = languages.map((l) => l.percent);

  updateChart("languages", ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: palette,
        },
      ],
    },
    options: {
      plugins: {
        legend: { position: "bottom", labels: { color: "#cbd5e1" } },
      },
      cutout: "55%",
    },
  });
}

function renderTopReposChart(repos) {
  const ctx = document.getElementById("top-repos-chart");
  const labels = repos.map((r) => r.name);
  const values = repos.map((r) => r.stars);

  updateChart("topRepos", ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Stars",
          data: values,
          backgroundColor: "#10b981",
          borderRadius: 6,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#cbd5e1" } },
        y: { beginAtZero: true, ticks: { color: "#cbd5e1" } },
      },
    },
  });
}

function renderActiveDaysChart(activeDays) {
  const ctx = document.getElementById("active-days-chart");
  const labels = activeDays.map((d) => d.label);
  const values = activeDays.map((d) => d.count);

  updateChart("activeDays", ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Commits",
          data: values,
          backgroundColor: "#f59e0b",
          borderRadius: 6,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#cbd5e1" } },
        y: { beginAtZero: true, ticks: { color: "#cbd5e1" } },
      },
    },
  });
}

function updateChart(key, ctx, config) {
  if (charts[key]) {
    charts[key].destroy();
  }
  charts[key] = new Chart(ctx, config);
}

function setStatus(message, tone = "info") {
  statusEl.textContent = message;
  statusEl.parentElement.className = `status-bar ${tone}`;
}

function formatNumber(value) {
  if (value === undefined || value === null || Number.isNaN(Number(value))) {
    return "-";
  }
  return Number(value).toLocaleString();
}

// Prefill and show a quick demo on load.
window.addEventListener("DOMContentLoaded", () => {
  const demoUser = "octocat";
  usernameInput.value = demoUser;
  loadDashboard(demoUser);
});
