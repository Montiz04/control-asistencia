// ============================================================
// CONTROL DE ASISTENCIA - LÓGICA PRINCIPAL
// Todo se guarda localmente con localStorage, sin necesidad de internet.
// ============================================================

const DB_KEY = "asistencia_db_v1";

const TIPOS_MARCA = {
  entrada:       { label: "Entrada",                color: "entrada" },
  salida:        { label: "Salida",                 color: "salida" },
  descanso_in:   { label: "Entrada descanso (15m)",  color: "descanso-in" },
  descanso_out:  { label: "Salida descanso (15m)",   color: "descanso-out" },
  almuerzo_in:   { label: "Entrada almuerzo (30m)",  color: "almuerzo-in" },
  almuerzo_out:  { label: "Salida almuerzo (30m)",   color: "almuerzo-out" },
};

// ---------- BASE DE DATOS LOCAL ----------
function loadDB() {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch (e) { /* fallthrough */ }
  }
  // DB inicial
  const initial = {
    adminPin: "9999",
    employees: [],
    records: [],
  };
  saveDB(initial);
  return initial;
}

function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

let db = loadDB();

// ---------- UTILIDADES ----------
function pad(n) { return n.toString().padStart(2, "0"); }

function formatTime(date) {
  let h = date.getHours();
  const m = pad(date.getMinutes());
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
}

function formatDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
}

function formatDateDisplay(date) {
  const dias = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
  return `${dias[date.getDay()]} ${pad(date.getDate())}/${pad(date.getMonth()+1)}/${date.getFullYear()}`;
}

function genUniquePin(excludeId) {
  const existing = new Set(
    db.employees.filter(e => e.id !== excludeId).map(e => e.pin)
  );
  let pin;
  do {
    pin = String(Math.floor(1000 + Math.random() * 9000));
  } while (existing.has(pin) || pin === db.adminPin);
  return pin;
}

function findEmployeeByPin(pin) {
  return db.employees.find(e => e.pin === pin);
}

function initials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0,2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// ---------- RELOJ ----------
function tickClock() {
  const el = document.getElementById("clock");
  if (el) el.textContent = formatTime(new Date());
}
setInterval(tickClock, 1000);
tickClock();

// ============================================================
// NAVEGACIÓN DE PANTALLAS
// ============================================================
function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

// ============================================================
// PANTALLA KIOSCO: TECLADO DE PIN
// ============================================================
let kioskPin = "";
let selectedEmployee = null;

const pinDotsEl = document.getElementById("pin-dots");
const pinLabelEl = document.getElementById("pin-label");
const actionColEl = document.getElementById("action-col");
const errorToastEl = document.getElementById("error-toast");

function renderPinDots(container, length) {
  const dots = container.querySelectorAll(".pin-dot");
  dots.forEach((d, i) => d.classList.toggle("filled", i < length));
}

function resetKiosk() {
  kioskPin = "";
  selectedEmployee = null;
  renderPinDots(pinDotsEl, 0);
  pinLabelEl.textContent = "Ingresa tu PIN";
  actionColEl.innerHTML = `<div class="placeholder-box">Ingresa tu PIN de 4 dígitos<br>para ver tus opciones de marcaje</div>`;
}

function showError(msg) {
  errorToastEl.textContent = msg;
  errorToastEl.classList.add("show");
  setTimeout(() => errorToastEl.classList.remove("show"), 1800);
}

function onKioskPinComplete() {
  const emp = findEmployeeByPin(kioskPin);
  if (!emp) {
    showError("PIN incorrecto, intenta de nuevo");
    kioskPin = "";
    renderPinDots(pinDotsEl, 0);
    return;
  }
  selectedEmployee = emp;
  pinLabelEl.textContent = "PIN correcto";
  renderEmployeeActions(emp);
}

function lastRecordTypeForToday(empId) {
  const today = formatDate(new Date());
  const todays = db.records.filter(r => r.employeeId === empId && r.date === today);
  if (todays.length === 0) return null;
  return todays[todays.length - 1].type;
}

function renderEmployeeActions(emp) {
  const lastType = lastRecordTypeForToday(emp.id);

  actionColEl.innerHTML = `
    <div class="greeting">
      <div>
        <div class="name">${escapeHtml(emp.name)}</div>
        <div class="hint">Selecciona el tipo de marca</div>
      </div>
      <div class="avatar">${initials(emp.name)}</div>
    </div>
    <div class="action-grid">
      <button class="action-btn entrada" data-type="entrada">
        <span class="big">Entrada</span><span class="small">Inicio de jornada</span>
      </button>
      <button class="action-btn salida" data-type="salida">
        <span class="big">Salida</span><span class="small">Fin de jornada</span>
      </button>
      <button class="action-btn descanso-in" data-type="descanso_in">
        <span class="big">Entrada descanso</span><span class="small">15 minutos</span>
      </button>
      <button class="action-btn descanso-out" data-type="descanso_out">
        <span class="big">Salida descanso</span><span class="small">15 minutos</span>
      </button>
      <button class="action-btn almuerzo-in" data-type="almuerzo_in">
        <span class="big">Entrada almuerzo</span><span class="small">30 minutos</span>
      </button>
      <button class="action-btn almuerzo-out" data-type="almuerzo_out">
        <span class="big">Salida almuerzo</span><span class="small">30 minutos</span>
      </button>
    </div>
  `;

  actionColEl.querySelectorAll(".action-btn").forEach(btn => {
    btn.addEventListener("click", () => registerMark(emp, btn.dataset.type));
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function registerMark(emp, type) {
  const now = new Date();
  const record = {
    id: "r_" + Date.now() + "_" + Math.floor(Math.random()*1000),
    employeeId: emp.id,
    employeeName: emp.name,
    type: type,
    date: formatDate(now),
    time: formatTime(now),
    timestamp: now.toISOString(),
  };
  db.records.push(record);
  saveDB(db);
  showConfirmation(emp, type, now);
}

function showConfirmation(emp, type, date) {
  const overlay = document.getElementById("confirm-overlay");
  const isOut = type === "salida" || type.endsWith("_out");
  const iconWrap = document.getElementById("confirm-icon");
  iconWrap.style.background = isOut ? "var(--go-out)" : "var(--go-in)";
  document.getElementById("confirm-name").textContent = emp.name;
  document.getElementById("confirm-type").textContent = TIPOS_MARCA[type].label;
  document.getElementById("confirm-time").textContent = formatTime(date);
  overlay.classList.add("show");

  setTimeout(() => {
    overlay.classList.remove("show");
    resetKiosk();
  }, 2200);
}

// Numpad principal del kiosco
document.getElementById("numpad").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  if (selectedEmployee) return; // ya marcó, esperando que vuelva a 0 vía reset

  if (btn.dataset.num !== undefined) {
    if (kioskPin.length >= 4) return;
    kioskPin += btn.dataset.num;
    renderPinDots(pinDotsEl, kioskPin.length);
    if (kioskPin.length === 4) {
      setTimeout(onKioskPinComplete, 120);
    }
  } else if (btn.dataset.action === "clear") {
    kioskPin = "";
    renderPinDots(pinDotsEl, 0);
  } else if (btn.dataset.action === "back") {
    kioskPin = kioskPin.slice(0, -1);
    renderPinDots(pinDotsEl, kioskPin.length);
  }
});

// ============================================================
// LOGIN ADMIN
// ============================================================
let adminPinInput = "";
const adminPinDotsEl = document.getElementById("admin-pin-dots");

document.getElementById("btn-go-admin").addEventListener("click", () => {
  adminPinInput = "";
  renderPinDots(adminPinDotsEl, 0);
  showScreen("screen-admin-login");
});

document.getElementById("btn-back-from-login").addEventListener("click", () => {
  resetKiosk();
  showScreen("screen-kiosk");
});

document.getElementById("admin-numpad").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;

  if (btn.dataset.num !== undefined) {
    if (adminPinInput.length >= 4) return;
    adminPinInput += btn.dataset.num;
    renderPinDots(adminPinDotsEl, adminPinInput.length);
    if (adminPinInput.length === 4) {
      setTimeout(() => {
        if (adminPinInput === db.adminPin) {
          openAdminDashboard();
        } else {
          showError("PIN de administrador incorrecto");
          adminPinInput = "";
          renderPinDots(adminPinDotsEl, 0);
        }
      }, 120);
    }
  } else if (btn.dataset.action === "clear") {
    adminPinInput = "";
    renderPinDots(adminPinDotsEl, 0);
  } else if (btn.dataset.action === "back") {
    adminPinInput = adminPinInput.slice(0, -1);
    renderPinDots(adminPinDotsEl, adminPinInput.length);
  }
});

document.getElementById("btn-exit-admin").addEventListener("click", () => {
  resetKiosk();
  showScreen("screen-kiosk");
});

// ============================================================
// DASHBOARD ADMIN
// ============================================================
function openAdminDashboard() {
  showScreen("screen-admin");
  renderEmployeeList();
  renderFilterEmployeeOptions();
  renderRecordsList();
}

// Tabs
document.querySelectorAll(".admin-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".admin-tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".admin-pane").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.pane).classList.add("active");
  });
});

// ---------- EMPLEADOS ----------
function renderEmployeeList() {
  const wrap = document.getElementById("employee-list");
  if (db.employees.length === 0) {
    wrap.innerHTML = `
      <div class="empty-state">
        <div class="big-num">👷</div>
        <p>Todavía no hay trabajadores registrados.<br>Agrega el primero con el botón de arriba.</p>
      </div>`;
    return;
  }

  let rows = db.employees.map(emp => `
    <tr>
      <td>${escapeHtml(emp.name)}</td>
      <td><span class="pin-pill">${emp.pin}</span></td>
      <td style="text-align:right;">
        <button class="row-btn edit" data-id="${emp.id}" data-act="edit">Editar</button>
        <button class="row-btn del" data-id="${emp.id}" data-act="del">Eliminar</button>
      </td>
    </tr>
  `).join("");

  wrap.innerHTML = `
    <table class="emp-table">
      <thead><tr><th>Nombre</th><th>PIN</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

  wrap.querySelectorAll('[data-act="edit"]').forEach(b =>
    b.addEventListener("click", () => openEmployeeModal(b.dataset.id)));
  wrap.querySelectorAll('[data-act="del"]').forEach(b =>
    b.addEventListener("click", () => openDeleteConfirm(b.dataset.id)));
}

let editingEmployeeId = null;
let pendingNewPin = null;

function openEmployeeModal(empId) {
  editingEmployeeId = empId || null;
  const modal = document.getElementById("modal-employee");
  const title = document.getElementById("modal-emp-title");
  const nameInput = document.getElementById("input-emp-name");
  const pinWrap = document.getElementById("pin-display-wrap");
  const pinDisplay = document.getElementById("display-emp-pin");

  if (empId) {
    const emp = db.employees.find(e => e.id === empId);
    title.textContent = "Editar trabajador";
    nameInput.value = emp.name;
    pendingNewPin = emp.pin;
    pinDisplay.textContent = emp.pin;
    pinWrap.style.display = "block";
  } else {
    title.textContent = "Agregar trabajador";
    nameInput.value = "";
    pendingNewPin = genUniquePin(null);
    pinDisplay.textContent = pendingNewPin;
    pinWrap.style.display = "block";
  }
  modal.classList.add("show");
  setTimeout(() => nameInput.focus(), 50);
}

document.getElementById("btn-add-employee").addEventListener("click", () => openEmployeeModal(null));
document.getElementById("btn-cancel-emp").addEventListener("click", () => {
  document.getElementById("modal-employee").classList.remove("show");
});

document.getElementById("btn-save-emp").addEventListener("click", () => {
  const name = document.getElementById("input-emp-name").value.trim();
  if (!name) { alert("Por favor ingresa el nombre del trabajador."); return; }

  if (editingEmployeeId) {
    const emp = db.employees.find(e => e.id === editingEmployeeId);
    emp.name = name;
  } else {
    db.employees.push({
      id: "e_" + Date.now() + "_" + Math.floor(Math.random()*1000),
      name: name,
      pin: pendingNewPin,
      createdAt: new Date().toISOString(),
    });
  }
  saveDB(db);
  document.getElementById("modal-employee").classList.remove("show");
  renderEmployeeList();
  renderFilterEmployeeOptions();
  showToast("Trabajador guardado correctamente");
});

let deletingEmployeeId = null;
function openDeleteConfirm(empId) {
  deletingEmployeeId = empId;
  const emp = db.employees.find(e => e.id === empId);
  document.getElementById("confirm-del-text").textContent = `¿Eliminar a ${emp.name}?`;
  document.getElementById("modal-confirm-del").classList.add("show");
}
document.getElementById("btn-cancel-del").addEventListener("click", () => {
  document.getElementById("modal-confirm-del").classList.remove("show");
});
document.getElementById("btn-confirm-del").addEventListener("click", () => {
  db.employees = db.employees.filter(e => e.id !== deletingEmployeeId);
  saveDB(db);
  document.getElementById("modal-confirm-del").classList.remove("show");
  renderEmployeeList();
  renderFilterEmployeeOptions();
  renderRecordsList();
  showToast("Trabajador eliminado");
});

// ---------- MARCAS / RECORDS ----------
function renderFilterEmployeeOptions() {
  const sel = document.getElementById("filter-employee");
  const current = sel.value;
  sel.innerHTML = `<option value="">Todos los trabajadores</option>` +
    db.employees.map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join("");
  sel.value = current;
}

function getFilteredRecords() {
  const empFilter = document.getElementById("filter-employee").value;
  const dateFilter = document.getElementById("filter-date").value;
  return db.records
    .filter(r => !empFilter || r.employeeId === empFilter)
    .filter(r => !dateFilter || r.date === dateFilter)
    .sort((a,b) => b.timestamp.localeCompare(a.timestamp));
}

function renderRecordsList() {
  const wrap = document.getElementById("records-list");
  const records = getFilteredRecords();

  if (records.length === 0) {
    wrap.innerHTML = `
      <div class="empty-state">
        <div class="big-num">🗂️</div>
        <p>No hay marcas registradas con estos filtros.</p>
      </div>`;
    return;
  }

  let rows = records.map(r => `
    <tr>
      <td>${escapeHtml(r.employeeName)}</td>
      <td><span class="badge ${TIPOS_MARCA[r.type].color}">${TIPOS_MARCA[r.type].label}</span></td>
      <td>${formatDateDisplay(new Date(r.timestamp))}</td>
      <td>${r.time}</td>
    </tr>
  `).join("");

  wrap.innerHTML = `
    <table class="emp-table">
      <thead><tr><th>Trabajador</th><th>Tipo</th><th>Fecha</th><th>Hora</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

document.getElementById("filter-employee").addEventListener("change", renderRecordsList);
document.getElementById("filter-date").addEventListener("change", renderRecordsList);
document.getElementById("btn-clear-filters").addEventListener("click", () => {
  document.getElementById("filter-employee").value = "";
  document.getElementById("filter-date").value = "";
  renderRecordsList();
});

// ---------- EXPORTAR CSV ----------
document.getElementById("btn-export-csv").addEventListener("click", () => {
  const records = getFilteredRecords();
  if (records.length === 0) {
    alert("No hay marcas para exportar con los filtros actuales.");
    return;
  }

  const header = ["Trabajador","Tipo de marca","Fecha","Hora","Fecha y hora (ISO)"];
  const lines = [header.join(",")];

  records.slice().reverse().forEach(r => {
    const row = [
      csvEscape(r.employeeName),
      csvEscape(TIPOS_MARCA[r.type].label),
      r.date,
      csvEscape(r.time),
      r.timestamp,
    ];
    lines.push(row.join(","));
  });

  const csvContent = "\uFEFF" + lines.join("\n"); // BOM para que Excel detecte UTF-8
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const fileName = `marcas_asistencia_${formatDate(new Date())}.csv`;

  // Intento 1: Web Share API (abre el menú nativo de compartir en Android)
  if (navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: "text/csv" });
    if (navigator.canShare({ files: [file] })) {
      navigator.share({
        files: [file],
        title: "Marcas de asistencia",
      }).catch(() => downloadCsvFallback(blob, fileName));
      return;
    }
  }
  downloadCsvFallback(blob, fileName);
});

function downloadCsvFallback(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast("Archivo CSV descargado");
}

function csvEscape(str) {
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

// ---------- AJUSTES ----------
document.getElementById("btn-save-admin-pin").addEventListener("click", () => {
  const val = document.getElementById("new-admin-pin").value.trim();
  if (!/^\d{4}$/.test(val)) {
    alert("El PIN debe tener exactamente 4 dígitos.");
    return;
  }
  db.adminPin = val;
  saveDB(db);
  document.getElementById("new-admin-pin").value = "";
  showToast("PIN de administrador actualizado");
});

document.getElementById("btn-wipe-records").addEventListener("click", () => {
  if (confirm("¿Seguro que quieres borrar TODAS las marcas registradas? Esta acción no se puede deshacer.")) {
    db.records = [];
    saveDB(db);
    renderRecordsList();
    showToast("Todas las marcas fueron eliminadas");
  }
});

// ---------- TOAST GENÉRICO ----------
function showToast(msg) {
  const t = document.getElementById("toast-ok");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

// ============================================================
// INICIO
// ============================================================
resetKiosk();

// Registrar service worker para que funcione como PWA instalable sin conexión
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
