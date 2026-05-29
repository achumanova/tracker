const KEYS = {
  projects: "tt_projects",
  logs: "tt_logs",
};

const LEGACY_ENTRIES_KEY = "effort-tracker.entries.v1";
const LEGACY_TIMER_KEY = "effort-tracker.active-timer.v1";
const PALETTE = [
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#84cc16",
  "#22c55e",
  "#10b981",
  "#14b8a6",
  "#06b6d4",
  "#0ea5e9",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#a855f7",
  "#d946ef",
  "#ec4899",
  "#64748b",
];

const els = {
  projectForm: document.querySelector("#projectForm"),
  newProject: document.querySelector("#newProject"),
  projectsList: document.querySelector("#projectsList"),
  logForm: document.querySelector("#logForm"),
  logId: document.querySelector("#logId"),
  logDate: document.querySelector("#logDate"),
  logProject: document.querySelector("#logProject"),
  logTime: document.querySelector("#logTime"),
  logDesc: document.querySelector("#logDesc"),
  logSubmit: document.querySelector("#logSubmit"),
  cancelEdit: document.querySelector("#cancelEdit"),
  totalHours: document.querySelector("#totalHours"),
  projectCount: document.querySelector("#projectCount"),
  logCount: document.querySelector("#logCount"),
  summaryPanel: document.querySelector("#summaryPanel"),
  summaryBody: document.querySelector("#summaryBody"),
  logsBody: document.querySelector("#logsBody"),
  emptyLogs: document.querySelector("#emptyLogs"),
  exportBtn: document.querySelector("#exportBtn"),
  clearBtn: document.querySelector("#clearBtn"),
};

const state = loadState();

init();

function init() {
  els.logDate.value = toDateInput(new Date());
  bindEvents();
  render();
}

function bindEvents() {
  els.projectForm.addEventListener("submit", addProject);
  els.projectsList.addEventListener("click", removeProject);
  els.logForm.addEventListener("submit", saveLog);
  els.cancelEdit.addEventListener("click", resetLogForm);
  els.logsBody.addEventListener("click", handleLogAction);
  els.exportBtn.addEventListener("click", exportCsv);
  els.clearBtn.addEventListener("click", clearData);
}

function loadState() {
  let projects = readJson(KEYS.projects, []);
  let logs = readJson(KEYS.logs, []);

  const normalizedProjects = [];
  projects.forEach((project) => {
    const name = typeof project === "string" ? project : project.name;
    if (!name || normalizedProjects.some((item) => item.name === name)) {
      return;
    }

    normalizedProjects.push({
      name,
      color: typeof project === "object" && project.color
        ? project.color
        : getNextColor(normalizedProjects.map((item) => item.color)),
    });
  });
  projects = normalizedProjects;

  if (!logs.length) {
    const legacyEntries = readJson(LEGACY_ENTRIES_KEY, []);
    if (legacyEntries.length) {
      logs = legacyEntries.map((entry) => ({
        id: entry.id || makeId(),
        date: entry.date,
        project: entry.project,
        hours: (Number(entry.minutes) || 0) / 60,
        desc: [entry.task, entry.notes].filter(Boolean).join(". "),
        created: new Date(entry.createdAt || Date.now()).getTime(),
      }));
    }
  }

  logs.forEach((log) => {
    if (log.project && !projects.some((project) => project.name === log.project)) {
      projects.push({
        name: log.project,
        color: getNextColor(projects.map((project) => project.color)),
      });
    }
  });

  return { projects, logs };
}

function addProject(event) {
  event.preventDefault();
  const name = els.newProject.value.trim();
  const exists = state.projects.some((project) => project.name.toLowerCase() === name.toLowerCase());

  if (!name || exists) {
    window.alert("Проект уже существует или имя пустое.");
    return;
  }

  state.projects.push({
    name,
    color: getNextColor(state.projects.map((project) => project.color)),
  });

  persist();
  els.projectForm.reset();
  render();
}

function removeProject(event) {
  const button = event.target.closest("[data-project]");
  if (!button) {
    return;
  }

  const name = button.dataset.project;
  const ok = window.confirm(`Удалить проект "${name}"? Записи останутся в журнале.`);
  if (!ok) {
    return;
  }

  state.projects = state.projects.filter((project) => project.name !== name);
  persist();
  render();
}

function saveLog(event) {
  event.preventDefault();
  const date = els.logDate.value;
  const project = els.logProject.value;
  const hours = parseTimeInput(els.logTime.value);
  const desc = els.logDesc.value.trim();

  if (hours === null) {
    window.alert("Введите время в формате Ч:ММ, например 1:30 или 0:45.");
    els.logTime.focus();
    return;
  }

  if (!date || !project || !desc) {
    window.alert("Заполните дату, проект, время и описание.");
    return;
  }

  const nextLog = {
    id: els.logId.value || makeId(),
    date,
    project,
    hours,
    desc,
    created: Date.now(),
  };

  const existingIndex = state.logs.findIndex((log) => String(log.id) === String(nextLog.id));
  if (existingIndex >= 0) {
    nextLog.created = state.logs[existingIndex].created;
    state.logs.splice(existingIndex, 1, nextLog);
  } else {
    state.logs.push(nextLog);
  }

  persist();
  resetLogForm();
  render();
}

function handleLogAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) {
    return;
  }

  const id = button.dataset.id;
  if (button.dataset.action === "edit") {
    editLog(id);
  }

  if (button.dataset.action === "delete") {
    deleteLog(id);
  }
}

function editLog(id) {
  const log = state.logs.find((item) => String(item.id) === String(id));
  if (!log) {
    return;
  }

  ensureProjectOption(log.project);
  els.logId.value = log.id;
  els.logDate.value = log.date;
  els.logProject.value = log.project;
  els.logTime.value = formatTimeOutput(log.hours);
  els.logDesc.value = log.desc;
  els.logSubmit.textContent = "Обновить запись";
  els.cancelEdit.hidden = false;
  els.logDate.focus();
}

function deleteLog(id) {
  const ok = window.confirm("Удалить запись?");
  if (!ok) {
    return;
  }

  state.logs = state.logs.filter((log) => String(log.id) !== String(id));
  persist();
  render();
}

function clearData() {
  const ok = window.confirm("Удалить все проекты, записи и старые данные таймера?");
  if (!ok) {
    return;
  }

  state.projects = [];
  state.logs = [];
  localStorage.removeItem(KEYS.projects);
  localStorage.removeItem(KEYS.logs);
  localStorage.removeItem(LEGACY_ENTRIES_KEY);
  localStorage.removeItem(LEGACY_TIMER_KEY);
  resetLogForm();
  render();
}

function resetLogForm() {
  els.logForm.reset();
  els.logId.value = "";
  els.logDate.value = toDateInput(new Date());
  els.logSubmit.textContent = "Сохранить запись";
  els.cancelEdit.hidden = true;
}

function render() {
  renderProjects();
  renderStats();
  renderSummary();
  renderLogs();
}

function renderProjects() {
  const selected = els.logProject.value;
  els.projectsList.innerHTML = "";
  els.logProject.innerHTML = '<option value="">Выберите проект</option>';

  state.projects.forEach((project) => {
    const tag = document.createElement("div");
    tag.className = "tag";
    tag.style.borderLeftColor = project.color;

    const name = document.createElement("span");
    name.className = "tag-name";
    name.textContent = project.name;

    const remove = document.createElement("button");
    remove.className = "tag-remove";
    remove.type = "button";
    remove.dataset.project = project.name;
    remove.title = "Удалить проект";
    remove.setAttribute("aria-label", `Удалить проект ${project.name}`);
    remove.textContent = "×";

    tag.append(name, remove);
    els.projectsList.append(tag);

    const option = document.createElement("option");
    option.value = project.name;
    option.textContent = project.name;
    els.logProject.append(option);
  });

  if (selected && state.projects.some((project) => project.name === selected)) {
    els.logProject.value = selected;
  }
}

function renderStats() {
  const total = state.logs.reduce((sum, log) => sum + log.hours, 0);
  els.totalHours.textContent = formatTimeOutput(total);
  els.projectCount.textContent = String(state.projects.length);
  els.logCount.textContent = String(state.logs.length);
}

function renderSummary() {
  els.summaryBody.innerHTML = "";
  els.summaryPanel.hidden = state.logs.length === 0;

  if (!state.logs.length) {
    return;
  }

  const grouped = new Map();
  state.logs.forEach((log) => {
    const key = `${log.date}__${log.project}`;
    const current = grouped.get(key) || { date: log.date, project: log.project, hours: 0 };
    current.hours += log.hours;
    grouped.set(key, current);
  });

  const rows = Array.from(grouped.values()).sort(
    (a, b) => b.date.localeCompare(a.date) || a.project.localeCompare(b.project),
  );

  let currentWeek = "";
  let previousDate = "";

  rows.forEach((row) => {
    const weekStart = getLocalWeekStart(row.date);
    if (weekStart !== currentWeek) {
      currentWeek = weekStart;
      els.summaryBody.append(makeWeekHeader(formatWeekRange(weekStart), 3));
      previousDate = "";
    }

    const tr = document.createElement("tr");
    if (previousDate && previousDate !== row.date) {
      tr.className = "day-separator";
    }

    tr.innerHTML = `
      <td class="date-cell">${formatDate(row.date)}</td>
      <td>${renderProjectBadge(row.project)}</td>
      <td class="hours-cell"><strong>${formatTimeOutput(row.hours)}</strong></td>
    `;
    els.summaryBody.append(tr);
    previousDate = row.date;
  });
}

function renderLogs() {
  els.logsBody.innerHTML = "";
  els.emptyLogs.hidden = state.logs.length > 0;

  if (!state.logs.length) {
    return;
  }

  const sorted = getSortedLogs();
  let currentWeek = "";
  let currentDate = "";

  sorted.forEach((log) => {
    const weekStart = getLocalWeekStart(log.date);
    if (weekStart !== currentWeek) {
      currentWeek = weekStart;
      currentDate = "";
      els.logsBody.append(makeWeekHeader(formatWeekRange(weekStart), 5));
    }

    if (log.date !== currentDate) {
      currentDate = log.date;
      const dayTotal = sorted
        .filter((item) => item.date === log.date)
        .reduce((sum, item) => sum + item.hours, 0);

      const dayHeader = document.createElement("tr");
      dayHeader.className = "day-header";
      dayHeader.innerHTML = `
        <td colspan="5">
          <span class="day-title">${formatDate(log.date)}</span>
          <span class="day-total">Итого: ${formatTimeOutput(dayTotal)}</span>
        </td>
      `;
      els.logsBody.append(dayHeader);
    }

    const tr = document.createElement("tr");
    const color = getProjectColor(log.project);
    tr.innerHTML = `
      <td><span class="marker-dot" style="background:${color}"></span></td>
      <td>${renderProjectBadge(log.project)}</td>
      <td><strong>${formatTimeOutput(log.hours)}</strong></td>
      <td>${escapeHtml(log.desc)}</td>
      <td>
        <div class="row-actions">
          <button class="row-button" type="button" data-action="edit" data-id="${escapeHtml(log.id)}">Изменить</button>
          <button class="row-button danger" type="button" data-action="delete" data-id="${escapeHtml(log.id)}">Удалить</button>
        </div>
      </td>
    `;
    els.logsBody.append(tr);
  });
}

function renderProjectBadge(projectName) {
  const color = getProjectColor(projectName);
  return `<span class="project-badge" style="background-color:${color}25">${escapeHtml(projectName)}</span>`;
}

function makeWeekHeader(label, colspan) {
  const row = document.createElement("tr");
  row.className = "week-header";
  row.innerHTML = `<td colspan="${colspan}">${escapeHtml(label)}</td>`;
  return row;
}

function exportCsv() {
  if (!state.logs.length) {
    window.alert("Нет данных для экспорта.");
    return;
  }

  const rows = [
    ["Дата", "Проект", "Часы", "Описание"],
    ...getSortedLogs().map((log) => [log.date, log.project, formatTimeOutput(log.hours), log.desc]),
  ];

  const csv = rows.map((row) => row.map(toCsvCell).join(";")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `trudozatraty-${toDateInput(new Date())}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function persist() {
  writeJson(KEYS.projects, state.projects);
  writeJson(KEYS.logs, state.logs);
}

function ensureProjectOption(projectName) {
  if (state.projects.some((project) => project.name === projectName)) {
    return;
  }

  const option = document.createElement("option");
  option.value = projectName;
  option.textContent = projectName;
  els.logProject.append(option);
}

function getSortedLogs() {
  return state.logs
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.created) - Number(a.created));
}

function getProjectColor(projectName) {
  const project = state.projects.find((item) => item.name === projectName);
  return project ? project.color : "#94a3b8";
}

function getNextColor(usedColors) {
  return PALETTE.find((color) => !usedColors.includes(color)) || PALETTE[usedColors.length % PALETTE.length];
}

function parseTimeInput(value) {
  const text = value.trim().replace(",", ".");
  const timeMatch = text.match(/^(\d{1,2}):([0-5]\d)$/);
  if (timeMatch) {
    const hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    const total = hours + minutes / 60;
    return total > 0 && total <= 24 ? total : null;
  }

  const decimal = Number(text);
  if (Number.isFinite(decimal) && decimal > 0 && decimal <= 24) {
    return decimal;
  }

  return null;
}

function formatTimeOutput(value) {
  const totalMinutes = Math.round(Number(value) * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

function getLocalWeekStart(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const dayOfWeek = date.getDay();
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  date.setDate(date.getDate() + diff);
  return toDateInput(date);
}

function formatWeekRange(mondayStr) {
  const [year, month, day] = mondayStr.split("-").map(Number);
  const monday = new Date(year, month - 1, day);
  const sunday = new Date(year, month - 1, day);
  sunday.setDate(monday.getDate() + 6);
  const format = (date) => date.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
  return `${format(monday)} - ${format(sunday)}, ${monday.getFullYear()} г.`;
}

function formatDate(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function toDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function makeId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `log-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function toCsvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = String(value ?? "");
  return div.innerHTML;
}
