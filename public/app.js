const state = {
  token: localStorage.getItem("token") || "",
  me: null,
  projects: [],
  tasks: [],
  filters: { projectId: "all", q: "", responsible: "" }
};

let deferredPrompt = null;
const DAY_WIDTH = 40;

const els = {
  authCard: document.getElementById("authCard"),
  userCard: document.getElementById("userCard"),
  projectCard: document.getElementById("projectCard"),
  taskCard: document.getElementById("taskCard"),
  filtersCard: document.getElementById("filtersCard"),
  projectsListCard: document.getElementById("projectsListCard"),
  tasksCard: document.getElementById("tasksCard"),
  ganttCard: document.getElementById("ganttCard"),
  loginForm: document.getElementById("loginForm"),
  registerForm: document.getElementById("registerForm"),
  projectForm: document.getElementById("projectForm"),
  taskForm: document.getElementById("taskForm"),
  taskProjectId: document.getElementById("taskProjectId"),
  dependenciesSelect: document.getElementById("dependenciesSelect"),
  editDependenciesSelect: document.getElementById("editDependenciesSelect"),
  editProjectId: document.getElementById("editProjectId"),
  closeDialogBtn: document.getElementById("closeDialogBtn"),
  editDialog: document.getElementById("editDialog"),
  editTaskForm: document.getElementById("editTaskForm"),
  userInfo: document.getElementById("userInfo"),
  logoutBtn: document.getElementById("logoutBtn"),
  projectFilter: document.getElementById("projectFilter"),
  searchInput: document.getElementById("searchInput"),
  responsibleFilter: document.getElementById("responsibleFilter"),
  statusText: document.getElementById("statusText"),
  taskTableBody: document.getElementById("taskTableBody"),
  taskCount: document.getElementById("taskCount"),
  ganttEmpty: document.getElementById("ganttEmpty"),
  ganttHeader: document.getElementById("ganttHeader"),
  ganttBody: document.getElementById("ganttBody"),
  rangeLabel: document.getElementById("rangeLabel"),
  projectsList: document.getElementById("projectsList"),
  refreshBtn: document.getElementById("refreshBtn"),
  installBtn: document.getElementById("installBtn")
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindTabs();
  bindForms();
  bindFilters();
  bindPwa();
  if (state.token) {
    try {
      await loadSession();
    } catch (e) {
      logout();
    }
  }
  updateAuthUI();
}

function bindTabs() {
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".form-pane").forEach(f => f.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`${btn.dataset.tab}Form`).classList.add("active");
    });
  });
}

function bindForms() {
  els.loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    const data = formToJson(e.target);
    try {
      const result = await api("/api/auth/login", { method: "POST", body: data, auth: false });
      state.token = result.token;
      localStorage.setItem("token", state.token);
      await loadSession();
      updateAuthUI();
    } catch (error) {
      alert(error.message);
    }
  });

  els.registerForm.addEventListener("submit", async e => {
    e.preventDefault();
    const data = formToJson(e.target);
    try {
      const result = await api("/api/auth/register", { method: "POST", body: data, auth: false });
      state.token = result.token;
      localStorage.setItem("token", state.token);
      await loadSession();
      updateAuthUI();
    } catch (error) {
      alert(error.message);
    }
  });

  els.projectForm.addEventListener("submit", async e => {
    e.preventDefault();
    try {
      await api("/api/projects", { method: "POST", body: formToJson(e.target) });
      e.target.reset();
      e.target.color.value = "#2563eb";
      await refreshData();
    } catch (error) {
      alert(error.message);
    }
  });

  els.taskForm.addEventListener("submit", async e => {
    e.preventDefault();
    try {
      await api("/api/tasks", { method: "POST", body: readTaskForm(e.target) });
      e.target.reset();
      await refreshData();
    } catch (error) {
      alert(error.message);
    }
  });

  els.editTaskForm.addEventListener("submit", async e => {
    e.preventDefault();
    const id = new FormData(e.target).get("id");
    try {
      await api(`/api/tasks/${id}`, { method: "PUT", body: readTaskForm(e.target) });
      els.editDialog.close();
      await refreshData();
    } catch (error) {
      alert(error.message);
    }
  });

  els.closeDialogBtn.addEventListener("click", () => els.editDialog.close());
  els.logoutBtn.addEventListener("click", logout);
  els.refreshBtn.addEventListener("click", refreshData);
}

function bindFilters() {
  els.projectFilter.addEventListener("change", e => {
    state.filters.projectId = e.target.value;
    render();
  });
  els.searchInput.addEventListener("input", e => {
    state.filters.q = e.target.value.toLowerCase();
    render();
  });
  els.responsibleFilter.addEventListener("input", e => {
    state.filters.responsible = e.target.value.toLowerCase();
    render();
  });
}

function bindPwa() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(console.error);
  }

  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredPrompt = e;
    els.installBtn.classList.remove("hidden");
  });

  els.installBtn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    els.installBtn.classList.add("hidden");
  });
}

async function loadSession() {
  state.me = await api("/api/me");
  await refreshData();
}

async function refreshData() {
  const [projects, tasks] = await Promise.all([api("/api/projects"), api("/api/tasks")]);
  state.projects = projects;
  state.tasks = tasks.map(task => ({
    ...task,
    projectId: task.project_id,
    start: task.start_date,
    end: task.end_date,
    dependencies: Array.isArray(task.dependencies) ? task.dependencies : [],
    project_name: task.project_name,
    project_color: task.project_color
  }));
  render();
}

function updateAuthUI() {
  const logged = !!state.token && !!state.me;
  toggle(els.authCard, !logged);
  toggle(els.userCard, logged);
  toggle(els.projectCard, logged);
  toggle(els.taskCard, logged);
  toggle(els.filtersCard, logged);
  toggle(els.projectsListCard, logged);
  toggle(els.tasksCard, logged);
  toggle(els.ganttCard, logged);
  toggle(els.refreshBtn, logged);

  els.userInfo.textContent = logged ? `${state.me.name} • ${state.me.email}` : "";
  els.statusText.textContent = logged
    ? `Bem-vindo, ${state.me.name}. ${state.tasks.length} tarefa(s) carregadas.`
    : "Entre na conta para começar.";
}

function render() {
  renderProjectOptions();
  renderDependencyOptions();
  renderProjectsList();
  const tasks = getFilteredTasks();
  renderTable(tasks);
  renderGantt(tasks);
  els.taskCount.textContent = `${tasks.length} tarefa(s)`;
  els.statusText.textContent = state.me
    ? `${state.projects.length} projeto(s) • ${tasks.length} tarefa(s) visíveis`
    : "Entre na conta para começar.";
}

function renderProjectOptions() {
  const all = `<option value="all">Todos os projetos</option>`;
  const options = state.projects.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join("");
  els.projectFilter.innerHTML = all + options;
  els.taskProjectId.innerHTML = options;
  els.editProjectId.innerHTML = options;
  els.projectFilter.value = state.filters.projectId;
}

function renderDependencyOptions() {
  const options = state.tasks.map(t => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join("");
  els.dependenciesSelect.innerHTML = options;
  els.editDependenciesSelect.innerHTML = options;
}

function renderProjectsList() {
  els.projectsList.innerHTML = state.projects.length
    ? state.projects.map(p => `
        <div class="project-chip">
          <div><span class="color-dot" style="background:${p.color}"></span><strong>${escapeHtml(p.name)}</strong></div>
          <div style="margin-top:10px">
            <button class="secondary" onclick="deleteProject('${p.id}')">Excluir</button>
          </div>
        </div>
      `).join("")
    : `<div class="empty-state">Nenhum projeto cadastrado.</div>`;
}

function getFilteredTasks() {
  return state.tasks
    .filter(t => state.filters.projectId === "all" || t.projectId === state.filters.projectId)
    .filter(t => {
      if (!state.filters.q) return true;
      const joined = `${t.name} ${t.responsible || ""} ${t.status || ""}`.toLowerCase();
      return joined.includes(state.filters.q);
    })
    .filter(t => {
      if (!state.filters.responsible) return true;
      return (t.responsible || "").toLowerCase().includes(state.filters.responsible);
    })
    .sort((a, b) => new Date(a.start) - new Date(b.start));
}

function renderTable(tasks) {
  if (!tasks.length) {
    els.taskTableBody.innerHTML = `<tr><td colspan="7">Nenhuma tarefa encontrada.</td></tr>`;
    return;
  }

  els.taskTableBody.innerHTML = tasks.map(task => `
    <tr>
      <td><strong>${escapeHtml(task.name)}</strong>${task.notes ? `<div style="color:#94a3b8">${escapeHtml(task.notes)}</div>` : ""}</td>
      <td>${escapeHtml(task.project_name || "-")}</td>
      <td>${formatDate(task.start)} → ${formatDate(task.end)}</td>
      <td>${escapeHtml(task.responsible || "-")}</td>
      <td><span class="status-badge status-${slug(task.status)}">${escapeHtml(task.status)}</span></td>
      <td>${Number(task.progress || 0)}%</td>
      <td>
        <div class="actions">
          <button class="secondary" onclick="openEditTask('${task.id}')">Editar</button>
          <button class="secondary" onclick="deleteTask('${task.id}')">Excluir</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function renderGantt(tasks) {
  els.ganttHeader.innerHTML = "";
  els.ganttBody.innerHTML = "";
  toggle(els.ganttEmpty, !tasks.length);

  if (!tasks.length) {
    els.rangeLabel.textContent = "";
    return;
  }

  const starts = tasks.map(t => new Date(t.start + "T00:00:00"));
  const ends = tasks.map(t => new Date(t.end + "T00:00:00"));
  const start = addDays(new Date(Math.min(...starts)), -2);
  const end = addDays(new Date(Math.max(...ends)), 2);
  const columns = [];

  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    columns.push(new Date(d));
  }

  els.rangeLabel.textContent = `${formatDate(start)} → ${formatDate(end)}`;

  const top = document.createElement("div");
  top.className = "gantt-top-row";
  top.style.gridTemplateColumns = `280px repeat(${columns.length}, ${DAY_WIDTH}px)`;
  top.innerHTML = `<div class="gantt-top-cell">Tarefa</div>` + columns.map(d =>
    `<div class="gantt-top-cell">${d.toLocaleDateString("pt-BR", { day: "2-digit" })}</div>`
  ).join("");

  const bottom = document.createElement("div");
  bottom.className = "gantt-bottom-row";
  bottom.style.gridTemplateColumns = `280px repeat(${columns.length}, ${DAY_WIDTH}px)`;
  bottom.innerHTML = `<div class="gantt-bottom-cell">Mês</div>` + columns.map(d =>
    `<div class="gantt-bottom-cell">${d.toLocaleDateString("pt-BR", { month: "short" })}</div>`
  ).join("");

  els.ganttHeader.append(top, bottom);

  tasks.forEach(task => {
    const row = document.createElement("div");
    row.className = "gantt-row";
    const label = document.createElement("div");
    label.className = "gantt-label";
    label.innerHTML = `<div><strong>${escapeHtml(task.name)}</strong><div style="color:#94a3b8;font-size:12px">${escapeHtml(task.project_name || "")} • ${escapeHtml(task.responsible || "Sem responsável")}</div></div><span>${task.progress}%</span>`;

    const track = document.createElement("div");
    track.className = "gantt-track";
    track.style.width = `${columns.length * DAY_WIDTH}px`;

    const offset = diffInDays(start, new Date(task.start + "T00:00:00"));
    const duration = Math.max(1, diffInDays(new Date(task.start + "T00:00:00"), addDays(new Date(task.end + "T00:00:00"), 1)));
    const bar = document.createElement("div");
    bar.className = "gantt-bar";
    bar.style.left = `${offset * DAY_WIDTH}px`;
    bar.style.width = `${duration * DAY_WIDTH - 6}px`;
    bar.style.background = task.project_color || "#2563eb";

    const progress = document.createElement("div");
    progress.className = "gantt-progress";
    progress.style.width = `${task.progress || 0}%`;

    const content = document.createElement("div");
    content.className = "gantt-bar-content";
    content.innerHTML = `<span>${escapeHtml(task.name)}</span><span>${task.progress || 0}%</span>`;

    bar.append(progress, content);
    track.appendChild(bar);
    row.append(label, track);
    els.ganttBody.appendChild(row);
  });
}

function openEditTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;

  const form = els.editTaskForm;
  form.id.value = task.id;
  form.projectId.value = task.projectId;
  form.name.value = task.name;
  form.start.value = task.start;
  form.end.value = task.end;
  form.progress.value = task.progress;
  form.status.value = task.status;
  form.responsible.value = task.responsible || "";
  form.notes.value = task.notes || "";

  Array.from(els.editDependenciesSelect.options).forEach(option => {
    option.selected = (task.dependencies || []).includes(option.value) && option.value !== task.id;
    option.disabled = option.value === task.id;
  });

  els.editDialog.showModal();
}
window.openEditTask = openEditTask;

async function deleteTask(id) {
  if (!confirm("Excluir esta tarefa?")) return;
  try {
    await api(`/api/tasks/${id}`, { method: "DELETE" });
    await refreshData();
  } catch (error) {
    alert(error.message);
  }
}
window.deleteTask = deleteTask;

async function deleteProject(id) {
  if (!confirm("Excluir este projeto?")) return;
  try {
    await api(`/api/projects/${id}`, { method: "DELETE" });
    await refreshData();
  } catch (error) {
    alert(error.message);
  }
}
window.deleteProject = deleteProject;

function readTaskForm(formEl) {
  const form = new FormData(formEl);
  const deps = Array.from(formEl.querySelector('[name="dependencies"]').selectedOptions).map(o => o.value);
  return {
    projectId: form.get("projectId"),
    name: form.get("name"),
    start: form.get("start"),
    end: form.get("end"),
    progress: Number(form.get("progress") || 0),
    status: form.get("status"),
    responsible: form.get("responsible"),
    dependencies: deps.filter(Boolean),
    notes: form.get("notes")
  };
}

function formToJson(formEl) {
  const form = new FormData(formEl);
  return Object.fromEntries(form.entries());
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.auth === false ? {} : state.token ? { Authorization: `Bearer ${state.token}` } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  if (!response.ok) {
    let message = "Erro na requisição";
    try {
      const payload = await response.json();
      message = payload.error || message;
    } catch {}
    throw new Error(message);
  }

  if (response.status === 204) return null;
  return response.json();
}

function logout() {
  state.token = "";
  state.me = null;
  state.projects = [];
  state.tasks = [];
  localStorage.removeItem("token");
  updateAuthUI();
  render();
}

function toggle(el, show) {
  el.classList.toggle("hidden", !show);
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function diffInDays(a, b) {
  const ms = 1000 * 60 * 60 * 24;
  return Math.round((stripTime(b) - stripTime(a)) / ms);
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatDate(dateLike) {
  const d = typeof dateLike === "string" ? new Date(dateLike + "T00:00:00") : dateLike;
  return d.toLocaleDateString("pt-BR");
}

function slug(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-").toLowerCase();
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
