const appState = {
  view: "punch",
  adminPin: sessionStorage.getItem("fichajeAdminPin") || "",
  publicData: null,
  adminData: null
};

const els = {
  clock: document.querySelector("#clock"),
  tabs: document.querySelectorAll(".tab"),
  views: {
    punch: document.querySelector("#punch-view"),
    admin: document.querySelector("#admin-view")
  },
  punchForm: document.querySelector("#punch-form"),
  pin: document.querySelector("#pin"),
  note: document.querySelector("#note"),
  punchMessage: document.querySelector("#punch-message"),
  recentRecords: document.querySelector("#recent-records"),
  refreshPublic: document.querySelector("#refresh-public"),
  serverStatus: document.querySelector("#server-status"),
  adminForm: document.querySelector("#admin-form"),
  adminLogin: document.querySelector("#admin-login"),
  adminPin: document.querySelector("#admin-pin"),
  adminMessage: document.querySelector("#admin-message"),
  adminArea: document.querySelector("#admin-area"),
  adminRefresh: document.querySelector("#admin-refresh"),
  exportCsv: document.querySelector("#export-csv"),
  clearRecords: document.querySelector("#clear-records"),
  metricRecords: document.querySelector("#metric-records"),
  metricEmployees: document.querySelector("#metric-employees"),
  metricHours: document.querySelector("#metric-hours"),
  recordsTable: document.querySelector("#records-table"),
  employeeForm: document.querySelector("#employee-form"),
  employeeId: document.querySelector("#employee-id"),
  employeeName: document.querySelector("#employee-name"),
  employeePin: document.querySelector("#employee-pin"),
  employeeList: document.querySelector("#employee-list")
};

function setView(view) {
  appState.view = view;
  for (const tab of els.tabs) tab.classList.toggle("is-active", tab.dataset.view === view);
  Object.keys(els.views).forEach(function(name) {
    els.views[name].classList.toggle("is-active", name === view);
  });
  if (view === "admin" && appState.adminPin) loadAdmin();
}

function setMessage(element, text, type) {
  element.textContent = text || "";
  element.className = "message";
  if (type) element.classList.add(type);
}

async function api(path, options) {
  const response = await fetch(path, Object.assign({ headers: { "Content-Type": "application/json" } }, options || {}));
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.indexOf("application/json") !== -1 ? await response.json() : await response.text();
  if (!response.ok) throw new Error(body.error || "No se pudo completar la operacion");
  return body;
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(dateText) {
  if (!dateText) return "";
  const parts = dateText.split("-");
  return parts[2] + "/" + parts[1] + "/" + parts[0];
}

function updateClock() {
  const now = new Date();
  const time = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
  const date = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }).format(now);
  els.clock.textContent = date + " · " + time;
}

function deviceLabel() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? "Celular" : "Computadora";
}

function renderRecent(records) {
  if (!records || records.length === 0) {
    els.recentRecords.innerHTML = '<div class="empty">Sin fichajes cargados</div>';
    return;
  }
  els.recentRecords.innerHTML = records.slice(0, 12).map(function(record) {
    const typeClass = record.type === "Entrada" ? "entry" : "exit";
    return '<article class="record-item">' +
      '<div><strong>' + escapeHtml(record.employeeName) + '</strong>' +
      '<span>' + formatDate(record.date) + ' ' + escapeHtml(record.time) + ' · ' + escapeHtml(record.source) + '</span></div>' +
      '<span class="tag ' + typeClass + '">' + escapeHtml(record.type) + '</span>' +
      '</article>';
  }).join("");
}

async function loadPublic() {
  try {
    const data = await api("/api/public");
    appState.publicData = data;
    renderRecent(data.recent);
    els.serverStatus.textContent = "Activo";
    els.serverStatus.style.background = "";
    els.serverStatus.style.color = "";
  } catch (error) {
    els.serverStatus.textContent = "Sin conexion";
    els.serverStatus.style.background = "var(--red-bg)";
    els.serverStatus.style.color = "var(--red)";
    renderRecent([]);
  }
}

async function registerPunch(event) {
  event.preventDefault();
  const submitter = event.submitter;
  const type = submitter && submitter.value ? submitter.value : "Entrada";
  const pin = els.pin.value.trim();
  const note = els.note.value.trim();
  if (!pin) {
    setMessage(els.punchMessage, "Ingresa tu PIN.", "error");
    return;
  }
  if (submitter) submitter.disabled = true;
  try {
    const data = await api("/api/punch", {
      method: "POST",
      body: JSON.stringify({ pin: pin, note: note, type: type, source: deviceLabel() })
    });
    const record = data.record;
    setMessage(els.punchMessage, record.employeeName + ": " + record.type + " registrada a las " + record.time + ".", "success");
    els.pin.value = "";
    els.note.value = "";
    renderRecent(data.recent);
    els.pin.focus();
  } catch (error) {
    setMessage(els.punchMessage, error.message, "error");
  } finally {
    if (submitter) submitter.disabled = false;
  }
}

function estimateHours(records) {
  const grouped = new Map();
  records.forEach(function(record) {
    const key = record.employeeId + "-" + record.date;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(record);
  });
  let minutes = 0;
  grouped.forEach(function(group) {
    group.sort(function(a, b) { return (a.date + " " + a.time).localeCompare(b.date + " " + b.time); });
    let openEntry = null;
    group.forEach(function(record) {
      if (record.type === "Entrada") openEntry = record;
      if (record.type === "Salida" && openEntry) {
        const start = new Date(openEntry.date + "T" + openEntry.time);
        const end = new Date(record.date + "T" + record.time);
        minutes += Math.max(0, Math.round((end - start) / 60000));
        openEntry = null;
      }
    });
  });
  const hours = minutes / 60;
  return hours.toLocaleString("es-AR", { maximumFractionDigits: 1 }) + " h";
}

function renderAdmin(data) {
  const employees = data.employees || [];
  const records = data.punches || [];
  const activeEmployees = employees.filter(function(employee) { return employee.active; });
  els.metricRecords.textContent = records.length;
  els.metricEmployees.textContent = activeEmployees.length;
  els.metricHours.textContent = estimateHours(records);

  els.recordsTable.innerHTML = records.length === 0
    ? '<tr><td colspan="5">Sin fichajes cargados</td></tr>'
    : records.map(function(record) {
        const typeClass = record.type === "Entrada" ? "entry" : "exit";
        return '<tr>' +
          '<td>' + formatDate(record.date) + '</td>' +
          '<td>' + escapeHtml(record.time) + '</td>' +
          '<td>' + escapeHtml(record.employeeName) + '</td>' +
          '<td><span class="tag ' + typeClass + '">' + escapeHtml(record.type) + '</span></td>' +
          '<td>' + escapeHtml(record.source) + '</td>' +
          '</tr>';
      }).join("");

  els.employeeList.innerHTML = employees.length === 0
    ? '<div class="empty">Sin personal cargado</div>'
    : employees.map(function(employee) {
        const tag = employee.active ? '<span class="tag entry">Activo</span>' : '<span class="tag inactive">Inactivo</span>';
        return '<article class="employee-item">' +
          '<div><strong>' + escapeHtml(employee.name) + '</strong>' +
          '<span>ID ' + escapeHtml(employee.id) + ' · PIN ' + escapeHtml(employee.pin) + '</span></div>' +
          '<div class="toolbar">' + tag +
          '<button class="ghost" type="button" data-edit-employee="' + escapeHtml(employee.id) + '">Editar</button>' +
          '<button class="ghost" type="button" data-toggle-employee="' + escapeHtml(employee.id) + '">' + (employee.active ? "Desactivar" : "Activar") + '</button>' +
          '</div></article>';
      }).join("");
}

async function loadAdmin() {
  try {
    const data = await api("/api/admin?pin=" + encodeURIComponent(appState.adminPin));
    appState.adminData = data;
    sessionStorage.setItem("fichajeAdminPin", appState.adminPin);
    els.adminLogin.hidden = true;
    els.adminArea.hidden = false;
    setMessage(els.adminMessage, "");
    renderAdmin(data);
  } catch (error) {
    appState.adminPin = "";
    sessionStorage.removeItem("fichajeAdminPin");
    els.adminLogin.hidden = false;
    els.adminArea.hidden = true;
    setMessage(els.adminMessage, error.message, "error");
  }
}

async function saveEmployee(event) {
  event.preventDefault();
  try {
    await api("/api/admin/employee", {
      method: "POST",
      body: JSON.stringify({
        adminPin: appState.adminPin,
        id: els.employeeId.value.trim(),
        name: els.employeeName.value.trim(),
        pin: els.employeePin.value.trim(),
        active: true
      })
    });
    els.employeeForm.reset();
    await loadAdmin();
  } catch (error) {
    setMessage(els.adminMessage, error.message, "error");
  }
}

async function toggleEmployee(id) {
  try {
    await api("/api/admin/employee/toggle", {
      method: "POST",
      body: JSON.stringify({ adminPin: appState.adminPin, id: id })
    });
    await loadAdmin();
  } catch (error) {
    setMessage(els.adminMessage, error.message, "error");
  }
}

function editEmployee(id) {
  const employee = appState.adminData && appState.adminData.employees ? appState.adminData.employees.find(function(item) { return item.id === id; }) : null;
  if (!employee) return;
  els.employeeId.value = employee.id;
  els.employeeName.value = employee.name;
  els.employeePin.value = employee.pin;
  els.employeeName.focus();
}

async function clearRecords() {
  const confirmed = window.confirm("Vaciar todos los fichajes cargados?");
  if (!confirmed) return;
  try {
    await api("/api/admin/records/clear", {
      method: "POST",
      body: JSON.stringify({ adminPin: appState.adminPin })
    });
    await loadAdmin();
    await loadPublic();
  } catch (error) {
    setMessage(els.adminMessage, error.message, "error");
  }
}

function bindEvents() {
  for (const tab of els.tabs) tab.addEventListener("click", function() { setView(tab.dataset.view); });
  els.punchForm.addEventListener("submit", registerPunch);
  els.refreshPublic.addEventListener("click", loadPublic);
  els.adminForm.addEventListener("submit", function(event) {
    event.preventDefault();
    appState.adminPin = els.adminPin.value.trim();
    loadAdmin();
  });
  els.adminRefresh.addEventListener("click", loadAdmin);
  els.employeeForm.addEventListener("submit", saveEmployee);
  els.exportCsv.addEventListener("click", function() {
    window.location.href = "/api/export.csv?pin=" + encodeURIComponent(appState.adminPin);
  });
  els.clearRecords.addEventListener("click", clearRecords);
  els.employeeList.addEventListener("click", function(event) {
    const editButton = event.target.closest("[data-edit-employee]");
    const toggleButton = event.target.closest("[data-toggle-employee]");
    if (editButton) editEmployee(editButton.dataset.editEmployee);
    if (toggleButton) toggleEmployee(toggleButton.dataset.toggleEmployee);
  });
}

updateClock();
setInterval(updateClock, 1000);
bindEvents();
loadPublic();
if (appState.adminPin) els.adminPin.value = appState.adminPin;
