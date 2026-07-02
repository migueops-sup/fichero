const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const HOST = process.env.HOST || "0.0.0.0";
const START_PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "fichajes.json");

const defaultData = {
  adminPin: "9999",
  employees: [
    { id: "001", name: "Ana Perez", pin: "1001", active: true },
    { id: "002", name: "Bruno Gomez", pin: "1002", active: true },
    { id: "003", name: "Carla Ruiz", pin: "1003", active: true }
  ],
  punches: []
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), "utf8");
  }
}

function readData() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const data = JSON.parse(raw);
  return {
    adminPin: process.env.ADMIN_PIN || data.adminPin || defaultData.adminPin,
    employees: Array.isArray(data.employees) ? data.employees : defaultData.employees,
    punches: Array.isArray(data.punches) ? data.punches : []
  };
}

function writeData(data) {
  ensureDataFile();
  const tempFile = DATA_FILE + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tempFile, DATA_FILE);
}

function send(res, status, body, headers) {
  res.writeHead(status, headers || {});
  res.end(body);
}

function sendJson(res, status, body) {
  send(res, status, JSON.stringify(body), {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
}

function parseJsonBody(req) {
  return new Promise(function(resolve, reject) {
    let raw = "";
    req.on("data", function(chunk) {
      raw += chunk;
      if (raw.length > 1000000) {
        reject(new Error("Pedido demasiado grande"));
        req.destroy();
      }
    });
    req.on("end", function() {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("JSON invalido"));
      }
    });
  });
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function localParts() {
  const now = new Date();
  return {
    iso: now.toISOString(),
    date: now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()),
    time: pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds()),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "local"
  };
}

function cleanText(value, maxLength) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, maxLength || 120);
}

function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Date.now() + "-" + crypto.randomBytes(8).toString("hex");
}

function isAdmin(data, pin) {
  return String(pin || "") === String(data.adminPin || "");
}

function findEmployeeByPin(data, pin) {
  return data.employees.find(function(employee) {
    return employee.active && String(employee.pin) === String(pin || "").trim();
  });
}

function recentPunches(data, limit) {
  return data.punches.slice().sort(function(a, b) {
    return String(b.iso).localeCompare(String(a.iso));
  }).slice(0, limit || 12);
}

function clientInfo(req, body) {
  const userAgent = req.headers["user-agent"] || "";
  const forwarded = req.headers["x-forwarded-for"] || "";
  const ip = forwarded ? forwarded.split(",")[0].trim() : (req.socket.remoteAddress || "");
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
  return {
    source: cleanText(body.source || (isMobile ? "Celular" : "Computadora"), 40),
    ip: ip,
    userAgent: userAgent
  };
}

function csvEscape(value) {
  const text = String(value == null ? "" : value);
  if (/[;"\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
  return text;
}

function toCsv(records) {
  const headers = ["Fecha", "Hora", "Empleado ID", "Empleado", "Tipo", "Observacion", "Dispositivo", "IP", "Zona horaria", "Registro ID"];
  const rows = records.map(function(record) {
    return [record.date, record.time, record.employeeId, record.employeeName, record.type, record.note, record.source, record.ip, record.timezone, record.id];
  });
  return [headers].concat(rows).map(function(row) {
    return row.map(csvEscape).join(";");
  }).join("\r\n");
}

function publicEmployees(data) {
  return data.employees.filter(function(employee) {
    return employee.active;
  }).map(function(employee) {
    return { id: employee.id, name: employee.name, active: Boolean(employee.active) };
  });
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const decoded = decodeURIComponent(safePath);
  const filePath = path.normalize(path.join(PUBLIC_DIR, decoded));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 404, { error: "No encontrado" });
    return;
  }
  fs.readFile(filePath, function(error, content) {
    if (error) {
      sendJson(res, 404, { error: "No encontrado" });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, content, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
  });
}

async function handleApi(req, res, url) {
  const data = readData();

  if (req.method === "GET" && url.pathname === "/api/public") {
    sendJson(res, 200, { employees: publicEmployees(data), recent: recentPunches(data, 12), serverTime: localParts() });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/punch") {
    const body = await parseJsonBody(req);
    const employee = findEmployeeByPin(data, body.pin);
    const type = cleanText(body.type, 20);
    if (!employee) {
      sendJson(res, 401, { error: "PIN no encontrado o empleado inactivo" });
      return;
    }
    if (["Entrada", "Salida"].indexOf(type) === -1) {
      sendJson(res, 400, { error: "Tipo de fichaje invalido" });
      return;
    }
    const parts = localParts();
    const client = clientInfo(req, body || {});
    const record = {
      id: newId(),
      iso: parts.iso,
      date: parts.date,
      time: parts.time,
      timezone: parts.timezone,
      employeeId: employee.id,
      employeeName: employee.name,
      type: type,
      note: cleanText(body.note, 180),
      source: client.source,
      ip: client.ip,
      userAgent: client.userAgent
    };
    data.punches.push(record);
    writeData(data);
    sendJson(res, 201, { ok: true, record: record, recent: recentPunches(data, 12) });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/admin") {
    if (!isAdmin(data, url.searchParams.get("pin"))) {
      sendJson(res, 401, { error: "PIN administrador incorrecto" });
      return;
    }
    sendJson(res, 200, { employees: data.employees, punches: recentPunches(data, 5000), serverTime: localParts() });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/admin/employee") {
    const body = await parseJsonBody(req);
    if (!isAdmin(data, body.adminPin)) {
      sendJson(res, 401, { error: "PIN administrador incorrecto" });
      return;
    }
    const id = cleanText(body.id, 20);
    const name = cleanText(body.name, 80);
    const pin = cleanText(body.pin, 20);
    if (!id || !name || !pin) {
      sendJson(res, 400, { error: "Completa ID, nombre y PIN" });
      return;
    }
    const pinOwner = data.employees.find(function(employee) { return employee.pin === pin && employee.id !== id; });
    if (pinOwner) {
      sendJson(res, 409, { error: "Ese PIN ya esta asignado" });
      return;
    }
    const existing = data.employees.find(function(employee) { return employee.id === id; });
    if (existing) {
      existing.name = name;
      existing.pin = pin;
      existing.active = body.active !== false;
    } else {
      data.employees.push({ id: id, name: name, pin: pin, active: body.active !== false });
    }
    writeData(data);
    sendJson(res, 200, { ok: true, employees: data.employees });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/admin/employee/toggle") {
    const body = await parseJsonBody(req);
    if (!isAdmin(data, body.adminPin)) {
      sendJson(res, 401, { error: "PIN administrador incorrecto" });
      return;
    }
    const employee = data.employees.find(function(item) { return item.id === cleanText(body.id, 20); });
    if (!employee) {
      sendJson(res, 404, { error: "Empleado no encontrado" });
      return;
    }
    employee.active = !employee.active;
    writeData(data);
    sendJson(res, 200, { ok: true, employees: data.employees });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/admin/records/clear") {
    const body = await parseJsonBody(req);
    if (!isAdmin(data, body.adminPin)) {
      sendJson(res, 401, { error: "PIN administrador incorrecto" });
      return;
    }
    data.punches = [];
    writeData(data);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/export.csv") {
    if (!isAdmin(data, url.searchParams.get("pin"))) {
      sendJson(res, 401, { error: "PIN administrador incorrecto" });
      return;
    }
    const csv = toCsv(recentPunches(data, 100000).reverse());
    const fileName = "fichajes-" + localParts().date + ".csv";
    send(res, 200, "\uFEFF" + csv, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"" + fileName + "\"",
      "Cache-Control": "no-store"
    });
    return;
  }

  sendJson(res, 404, { error: "No encontrado" });
}

function createServer() {
  return http.createServer(function(req, res) {
    const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
    if (url.pathname.indexOf("/api/") === 0) {
      handleApi(req, res, url).catch(function(error) {
        sendJson(res, 500, { error: error.message || "Error interno" });
      });
      return;
    }
    serveStatic(req, res, url.pathname);
  });
}

function networkUrls(port) {
  const urls = ["http://localhost:" + port];
  const interfaces = os.networkInterfaces();
  Object.keys(interfaces).forEach(function(name) {
    (interfaces[name] || []).forEach(function(item) {
      if (item.family === "IPv4" && !item.internal) urls.push("http://" + item.address + ":" + port);
    });
  });
  return urls;
}

function listen(port) {
  const server = createServer();
  server.on("error", function(error) {
    if (error.code === "EADDRINUSE" && port < START_PORT + 20) {
      listen(port + 1);
      return;
    }
    throw error;
  });
  server.listen(port, HOST, function() {
    ensureDataFile();
    console.log("Sistema de fichaje activo");
    networkUrls(port).forEach(function(url) { console.log("- " + url); });
    console.log("PIN administrador: " + (process.env.ADMIN_PIN ? "configurado por ADMIN_PIN" : "9999"));
    console.log("PINes de prueba: 1001, 1002, 1003");
  });
}

listen(START_PORT);
