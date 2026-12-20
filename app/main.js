// DeepCW + HamNoise desktop shell.
// Serves the bundled web app from a private secure scheme so that audio
// capture, AudioWorklet, WebAssembly threads and WebGPU all work offline.
const { app, BrowserWindow, protocol, session, shell, systemPreferences, Menu, ipcMain, net, dialog, safeStorage } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const { CwKeyer } = require("./keyer");
const { MacLoggerDX } = require("./mldx");
const { NetLogger } = require("./netlog");
const { RigCat } = require("./cat");
const { QsoLog } = require("./qsolog");
const { DxCluster } = require("./cluster");
const { Online } = require("./online");
const { buildAdifRecord } = require("./netlog");
const { bandOf } = require("./mldx");
const rotor = require("./rotor");
const { checkUpdate, readScp, updateScp } = require("./update");

const WEB_ROOT = path.join(__dirname, "web");

const APP_NAME = "CW DECODER CONTEST";
// Keep settings where earlier versions saved them, whatever the app is called.
app.setPath("userData", path.join(app.getPath("appData"), "DeepCW"));
app.setName(APP_NAME);
const ORIGIN = "app://deepcw";

const LOG_FILE = path.join(app.getPath("userData"), "cw-decoder.log");
function writeLog(line) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 1_000_000) fs.renameSync(LOG_FILE, LOG_FILE + ".old");
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${String(line).slice(0, 2000)}\n`);
  } catch {
    /* il log non deve mai bloccare l'app */
  }
}
process.on("uncaughtException", (error) => writeLog(`[main] ${error?.stack ?? error}`));
app.on("child-process-gone", (_e, d) => writeLog(`[crash] ${d.type} ${d.reason} ${d.exitCode}`));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
  },
]);

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

function serve(request) {
  const url = new URL(request.url);
  let relative = decodeURIComponent(url.pathname);
  if (relative === "/" || relative === "") relative = "/index.html";
  const filePath = path.normalize(path.join(WEB_ROOT, relative));
  if (!filePath.startsWith(WEB_ROOT + path.sep)) {
    return new Response("Forbidden", { status: 403 });
  }
  let data;
  try {
    data = fs.readFileSync(filePath);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(data, {
    status: 200,
    headers: {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] ?? "application/octet-stream",
      "Content-Length": String(data.length),
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": "no-cache",
    },
  });
}

const MENU_TEXT = {
  it: {
    about: `Informazioni su ${APP_NAME}`, hide: `Nascondi ${APP_NAME}`, hideOthers: "Nascondi altre",
    unhide: "Mostra tutte", quit: `Esci da ${APP_NAME}`, file: "File", exit: "Esci",
    edit: "Modifica", copy: "Copia", selectAll: "Seleziona tutto",
    view: "Vista", reload: "Ricarica", fullscreen: "Schermo intero", actualSize: "Dimensione reale",
    zoomIn: "Ingrandisci", zoomOut: "Riduci", devTools: "Strumenti per sviluppatori",
    language: "Lingua", window: "Finestra", minimize: "Contrai", zoom: "Ridimensiona", close: "Chiudi",
  },
  en: {
    about: `About ${APP_NAME}`, hide: `Hide ${APP_NAME}`, hideOthers: "Hide Others",
    unhide: "Show All", quit: `Quit ${APP_NAME}`, file: "File", exit: "Exit",
    edit: "Edit", copy: "Copy", selectAll: "Select All",
    view: "View", reload: "Reload", fullscreen: "Toggle Full Screen", actualSize: "Actual Size",
    zoomIn: "Zoom In", zoomOut: "Zoom Out", devTools: "Developer Tools",
    language: "Language", window: "Window", minimize: "Minimize", zoom: "Zoom", close: "Close",
  },
};

let menuLanguage = "en";

function sendLanguage(language) {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("deepcw:language", language);
  }
}

function buildMenuTemplate(language, platform = process.platform) {
  const t = MENU_TEXT[language] ?? MENU_TEXT.en;
  const isMac = platform === "darwin";
  const languageMenu = {
    label: t.language,
    submenu: [
      { label: "Italiano", type: "radio", checked: language === "it", click: () => sendLanguage("it") },
      { label: "English", type: "radio", checked: language === "en", click: () => sendLanguage("en") },
    ],
  };
  const first = isMac
    ? {
        label: APP_NAME,
        submenu: [
          { role: "about", label: t.about },
          { type: "separator" },
          { role: "hide", label: t.hide },
          { role: "hideOthers", label: t.hideOthers },
          { role: "unhide", label: t.unhide },
          { type: "separator" },
          { role: "quit", label: t.quit },
        ],
      }
    : { label: t.file, submenu: [{ role: "quit", label: t.exit }] };
  return [
    first,
    { label: t.edit, submenu: [{ role: "copy", label: t.copy }, { role: "selectAll", label: t.selectAll }] },
    {
      label: t.view,
      submenu: [
        { role: "reload", label: t.reload },
        { type: "separator" },
        { role: "resetZoom", label: t.actualSize },
        { role: "zoomIn", label: t.zoomIn },
        { role: "zoomOut", label: t.zoomOut },
        { type: "separator" },
        { role: "togglefullscreen", label: t.fullscreen },
        { role: "toggleDevTools", label: t.devTools },
      ],
    },
    languageMenu,
    {
      label: t.window,
      submenu: [
        { role: "minimize", label: t.minimize },
        ...(isMac ? [{ role: "zoom", label: t.zoom }] : []),
        { role: "close", label: t.close },
      ],
    },
  ];
}

function applyMenu(language) {
  menuLanguage = language === "it" ? "it" : "en";
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate(menuLanguage)));
}

module.exports = { buildMenuTemplate };

function isAppUrl(target) {
  return target.startsWith(ORIGIN + "/");
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1300,
    height: 860,
    minWidth: 480,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: "#18222f",
    // The app draws its own top bar; macOS window buttons sit inside it.
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 20 } }
      : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
      backgroundThrottling: false, // keep decoding when the window is hidden
    },
  });

  // Links to GitHub etc. open in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      if (/^https?:/.test(url)) void shell.openExternal(url);
    }
  });

  // Errori della pagina e dei worker in un file, per capire i problemi sul PC
  // dell'utente: %APPDATA%\DeepCW\cw-decoder.log (macOS: ~/Library/Application Support/DeepCW).
  win.webContents.on("console-message", (details) => {
    const level = details?.level ?? "";
    if (level === "error" || level === "warning") writeLog(`[${level}] ${details.message} (${details.sourceId ?? ""}:${details.lineNumber ?? ""})`);
  });
  win.webContents.on("render-process-gone", (_e, d) => writeLog(`[crash] renderer ${d.reason} ${d.exitCode}`));

  // Keep the platform's app name in the title bar instead of the page title.
  win.on("page-title-updated", (event) => event.preventDefault());
  void win.loadURL(ORIGIN + "/index.html");
  return win;
}

// ---- Keyer CW su porta seriale (DTR/RTS) ----
let keyerPort = null;
let keyerLine = "dtr";
let keyerPortPath = null;
// 2.0.0: keyer sulla stessa porta del CAT (IC-7300 e altre radio con una sola
// porta USB: CI-V sui dati, tasto CW su DTR o RTS). La porta la apre il CAT;
// il keyer ne muove solo la linea del tasto.
let keyerShared = false;

function sendKeyer(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload);
}

function setKeyLine(down) {
  const port = keyerShared ? rigCat?.port : keyerPort;
  if (!port || !port.isOpen) return Promise.resolve();
  // sulla porta del CAT l'altra linea resta come la vuole il CAT (RTS alto solo se impostato)
  const catRts = keyerShared && rigCat?.getConfig().rts === "high";
  const signals = keyerLine === "rts" ? { rts: down, dtr: false } : { dtr: down, rts: catRts };
  return new Promise((resolve) => port.set(signals, () => resolve()));
}

const keyer = new CwKeyer(setKeyLine, {
  onProgress: (status) => sendKeyer("keyer:status", { ...status, port: keyerPortPath, line: keyerLine }),
});

function loadSerialPort() {
  try {
    return require("serialport").SerialPort;
  } catch (error) {
    throw new Error("Porta seriale non disponibile: " + error.message);
  }
}

async function closeKeyerPort() {
  await keyer.stop();
  if (keyerShared) {
    // la porta resta al CAT: si alza solo il tasto
    await setKeyLine(false);
    keyerShared = false;
  }
  const port = keyerPort;
  keyerPort = null;
  keyerPortPath = null;
  if (port?.isOpen) {
    await new Promise((resolve) => port.set({ dtr: false, rts: false }, () => port.close(() => resolve())));
  }
  sendKeyer("keyer:status", { ...keyer.status(), port: null, line: keyerLine });
}

function registerKeyerIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");

  ipcMain.handle("keyer:listPorts", async (event) => {
    if (!fromApp(event)) return [];
    const SerialPort = loadSerialPort();
    const ports = await SerialPort.list();
    return ports.map((p) => ({
      // su macOS /dev/cu.* non aspetta il segnale di portante
      path: process.platform === "darwin" ? p.path.replace("/dev/tty.", "/dev/cu.") : p.path,
      manufacturer: p.manufacturer ?? "",
      serialNumber: p.serialNumber ?? "",
    }));
  });

  ipcMain.handle("keyer:open", async (event, { path: portPath, line }) => {
    if (!fromApp(event)) return { ok: false, error: "denied" };
    const catConfig = rigCat?.getConfig();
    if (catConfig?.mode === "serial" && catConfig.path === String(portPath)) {
      // stessa porta del CAT: il keyer usa la porta già aperta dal CAT
      if (!rigCat?.port?.isOpen) return { ok: false, error: "CAT non collegato: collega prima il CAT" };
      await closeKeyerPort();
      keyerLine = line === "rts" ? "rts" : "dtr";
      keyerShared = true;
      keyerPortPath = String(portPath);
      await setKeyLine(false);
      writeLog(`[keyer] sulla porta del CAT ${keyerPortPath} (${keyerLine})`);
      sendKeyer("keyer:status", { ...keyer.status(), port: keyerPortPath, line: keyerLine });
      return { ok: true, shared: true };
    }
    await closeKeyerPort();
    keyerLine = line === "rts" ? "rts" : "dtr";
    const SerialPort = loadSerialPort();
    const port = new SerialPort({ path: String(portPath), baudRate: 9600, autoOpen: false, hupcl: false });
    try {
      await new Promise((resolve, reject) => port.open((err) => (err ? reject(err) : resolve())));
      // aprendo la porta macOS alza DTR/RTS: abbassali subito, altrimenti la radio trasmette
      await new Promise((resolve) => port.set({ dtr: false, rts: false }, () => resolve()));
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
    port.on("close", () => {
      if (keyerPort === port) {
        keyerPort = null;
        keyerPortPath = null;
        void keyer.stop();
      }
    });
    port.on("error", () => {});
    keyerPort = port;
    keyerPortPath = String(portPath);
    sendKeyer("keyer:status", { ...keyer.status(), port: keyerPortPath, line: keyerLine });
    return { ok: true };
  });

  ipcMain.handle("keyer:close", async (event) => {
    if (fromApp(event)) await closeKeyerPort();
  });
  ipcMain.handle("keyer:send", (event, text) => {
    if (!fromApp(event) || !(keyerPort || keyerShared)) return false;
    keyer.send(String(text ?? "").slice(0, 2000));
    return true;
  });
  ipcMain.handle("keyer:stop", async (event) => {
    if (fromApp(event)) await keyer.stop();
  });
  ipcMain.handle("keyer:setWpm", (event, wpm) => {
    if (fromApp(event)) keyer.setWpm(wpm);
    return keyer.wpm;
  });
  ipcMain.handle("keyer:status", (event) =>
    fromApp(event) ? { ...keyer.status(), port: keyerPortPath, line: keyerLine } : null,
  );
}

// ---- Programma di log: frequenza, lookup del nominativo, registrazione QSO ----
// macOS: MacLoggerDX (UDP + AppleScript). Windows: Log4OM, HRD, N1MM... via UDP.
const emitLogger = (channel, payload) => sendKeyer(channel, payload);
const mldx =
  process.platform === "darwin"
    ? new MacLoggerDX(emitLogger)
    : new NetLogger(emitLogger, path.join(app.getPath("userData"), "logger.json"));

// 2.0.0: collegamento con il programma di log attivabile e disattivabile.
// Spento: niente UDP né AppleScript verso MacLoggerDX; i QSO vanno solo nel
// file ADIF locale e alla destinazione UDP del registro (se accesi).
const mldxEnabledFile = path.join(app.getPath("userData"), "logger-enabled.json");
let mldxEnabled = true;
try {
  mldxEnabled = JSON.parse(fs.readFileSync(mldxEnabledFile, "utf8")).enabled !== false;
} catch {
  // prima volta: acceso
}
function setMldxEnabled(on) {
  const next = Boolean(on);
  if (next === mldxEnabled) return mldxEnabled;
  mldxEnabled = next;
  try {
    fs.writeFileSync(mldxEnabledFile, JSON.stringify({ enabled: next }));
  } catch {
    // non salvato: vale fino alla chiusura
  }
  if (next) mldx.start();
  else {
    mldx.stop();
    mldx.radio = null;
    emitLogger("mldx:radio", null);
  }
  emitLogger("mldx:enabled", next);
  return mldxEnabled;
}

function registerMldxIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  const OFF = { ok: false, error: "disabled" };
  ipcMain.handle("mldx:getEnabled", (event) => (fromApp(event) ? mldxEnabled : null));
  ipcMain.handle("mldx:setEnabled", (event, on) => (fromApp(event) ? setMldxEnabled(on) : null));
  ipcMain.handle("mldx:radio", (event) => (fromApp(event) && mldxEnabled ? mldx.radio : null));
  ipcMain.handle("mldx:lookup", (event, call) => (!fromApp(event) ? { ok: false } : mldxEnabled ? mldx.lookup(call) : OFF));
  // 2.0.0: il QSO va anche nel file ADIF locale e alla seconda destinazione UDP.
  // È "registrato" se almeno uno dei tre l'ha preso; la pagina dice quali.
  ipcMain.handle("mldx:log", async (event, qso) => {
    if (!fromApp(event)) return { ok: false };
    const q = qso ?? {};
    const own = await qsoLog.record(q, currentRadio());
    const r = mldxEnabled ? await mldx.log(q) : OFF;
    // QRZ Logbook (subito) e LoTW (in sottofondo, TQSL impiega qualche secondo)
    const record = buildAdifRecord({ ...q, radio: currentRadio() });
    const qrz = await online.qrzInsert(record);
    if (qrz && !qrz.ok) writeLog(`[qrz] ${qrz.error}`);
    void online.lotwUploadRecord(record, q.call).then((l) => l && !l.ok && writeLog(`[lotw] ${l.message} ${l.detail ?? ""}`));
    if (own.file && !own.file.ok) writeLog(`[qsolog] file: ${own.file.error}`);
    if (own.udp && !own.udp.ok) writeLog(`[qsolog] udp: ${own.udp.error}`);
    const ok = Boolean(r.ok || own.file?.ok || own.udp?.ok);
    return {
      ok,
      error: ok ? undefined : r.error,
      logger: Boolean(r.ok),
      loggerError: r.ok ? undefined : r.error,
      file: own.file ? own.file.ok : null,
      udp: own.udp ? own.udp.ok : null,
      qrz: qrz ? qrz.ok : null,
      qrzError: qrz && !qrz.ok ? qrz.error : undefined,
      lotw: online.getConfig().lotwAuto ? "pending" : null,
    };
  });
  ipcMain.handle("mldx:qsy", (event, { hz, mode } = {}) => (!fromApp(event) ? { ok: false } : mldxEnabled ? mldx.qsy(hz, mode) : OFF));
  if (mldx instanceof NetLogger) {
    ipcMain.handle("logger:getConfig", (event) => (fromApp(event) ? mldx.getConfig() : null));
    ipcMain.handle("logger:setConfig", (event, config) => (fromApp(event) ? mldx.setConfig(config) : null));
    ipcMain.handle("logger:test", (event) => (fromApp(event) ? mldx.test() : { ok: false }));
  }
  if (mldxEnabled) mldx.start();
}

// ---- Registro QSO: file ADIF locale + seconda destinazione UDP (IU6CWS 2.0.0) ----
const qsoLog = new QsoLog(
  path.join(app.getPath("userData"), "qsolog.json"),
  path.join(app.getPath("documents"), "CW DECODER"),
);
/** Frequenza per il QSO: dal CAT se collegato, altrimenti dal programma di log. */
function currentRadio() {
  const s = rigCat?.state;
  // in SPLIT il QSO si registra sulla frequenza di trasmissione (B), con quella di ascolto in FREQ_RX
  if (s?.connected && s.mhz && s.split && s.mhzB) return { mhz: s.mhzB, band: bandOf(s.mhzB), mhzRx: s.mhz };
  if (s?.connected && s.mhz) return { mhz: s.mhz, band: bandOf(s.mhz) };
  return mldx.radio ?? null;
}
function registerQsoLogIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  ipcMain.handle("qsolog:getConfig", (event) => (fromApp(event) ? { ...qsoLog.getConfig(), count: qsoLog.count() } : null));
  ipcMain.handle("qsolog:setConfig", (event, config) => (fromApp(event) ? { ...qsoLog.setConfig(config), count: qsoLog.count() } : null));
  // ---- contest (2.0.0): cartella scelta dall'utente per il log ADIF e il Cabrillo del contest
  const contestCfg = path.join(app.getPath("userData"), "contest.json");
  const contestFolder = () => {
    try {
      const f = JSON.parse(fs.readFileSync(contestCfg, "utf8")).folder;
      if (typeof f === "string" && path.isAbsolute(f)) return f;
    } catch {
      // nessuna cartella scelta: quella di serie
    }
    return path.join(app.getPath("documents"), "CW DECODER", "Contest");
  };
  ipcMain.handle("contest:getFolder", (event) => (fromApp(event) ? contestFolder() : null));
  ipcMain.handle("contest:pickFolder", async (event) => {
    if (!fromApp(event)) return null;
    const win = BrowserWindow.fromWebContents(event.sender);
    const current = contestFolder();
    fs.mkdirSync(current, { recursive: true });
    const r = await dialog.showOpenDialog(win, {
      title: "Cartella del log del contest",
      defaultPath: current,
      properties: ["openDirectory", "createDirectory"],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    fs.writeFileSync(contestCfg, JSON.stringify({ folder: r.filePaths[0] }, null, 2));
    return r.filePaths[0];
  });
  ipcMain.handle("contest:resetFolder", (event) => {
    if (!fromApp(event)) return null;
    try {
      fs.rmSync(contestCfg, { force: true });
    } catch {
      // niente da togliere
    }
    return contestFolder();
  });
  // ADIF (.adi) e Cabrillo (.log/.cbr) del contest; reveal = mostra il file nel Finder
  ipcMain.handle("contest:saveText", async (event, { name, text, reveal } = {}) => {
    if (!fromApp(event)) return { ok: false };
    const safe = String(name ?? "").replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 100);
    if (!/\.(log|cbr|adi)$/i.test(safe)) return { ok: false, error: "nome" };
    const file = path.join(contestFolder(), safe);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, String(text ?? "").slice(0, 50_000_000));
      if (reveal) shell.showItemInFolder(file);
      return { ok: true, file };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  });
  ipcMain.handle("contest:openFolder", async (event) => {
    if (!fromApp(event)) return false;
    const folder = contestFolder();
    fs.mkdirSync(folder, { recursive: true });
    return (await shell.openPath(folder)) === "";
  });
  ipcMain.handle("qsolog:openFolder", async (event) => {
    if (!fromApp(event)) return false;
    const file = qsoLog.file();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file)) {
      shell.showItemInFolder(file);
      return true;
    }
    return (await shell.openPath(path.dirname(file))) === "";
  });
}

// ---- QRZ.com e LoTW (2.0.0) ----
const online = new Online(path.join(app.getPath("userData"), "online.json"), safeStorage, (channel, payload) => {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload);
});
function registerOnlineIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  ipcMain.handle("online:getConfig", (event) => (fromApp(event) ? online.getConfig() : null));
  ipcMain.handle("online:setConfig", (event, patch) => (fromApp(event) ? online.setConfig(patch) : null));
  ipcMain.handle("online:qrzLookup", (event, call) => (fromApp(event) ? online.qrzLookup(call) : { ok: false }));
  ipcMain.handle("online:qrzTest", async (event) => {
    if (!fromApp(event)) return null;
    return { login: await online.qrzTestLogin(), logbook: await online.qrzTestKey() };
  });
  ipcMain.handle("online:pickTqsl", async (event) => {
    if (!fromApp(event)) return null;
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
      title: "TQSL",
      defaultPath: "/Applications",
      properties: ["openFile", "treatPackageAsDirectory"],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    let p = r.filePaths[0];
    // scelta dell'app: il programma è dentro il pacchetto
    if (p.endsWith(".app")) p = path.join(p, "Contents", "MacOS", "tqsl");
    return online.setConfig({ tqslPath: p });
  });
  // carica su LoTW un file ADIF: quello del contest (nome nella cartella del contest) o uno scelto
  ipcMain.handle("online:lotwUpload", async (event, { file } = {}) => {
    if (!fromApp(event)) return { ok: false };
    let target = typeof file === "string" && /\.(adi|adif)$/i.test(file) ? file : "";
    if (target && !path.isAbsolute(target)) target = "";
    if (!target) {
      const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
        title: "File ADIF da caricare su LoTW",
        defaultPath: path.join(app.getPath("documents"), "CW DECODER"),
        properties: ["openFile"],
        filters: [{ name: "ADIF", extensions: ["adi", "adif"] }],
      });
      if (r.canceled || !r.filePaths[0]) return { ok: false, error: "annullato" };
      target = r.filePaths[0];
    }
    if (!fs.existsSync(target)) return { ok: false, error: "file non trovato" };
    return online.lotwUploadFile(target);
  });
}

// ---- DX cluster (2.0.0) ----
const dxCluster = new DxCluster((channel, payload) => {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload);
});
function registerClusterIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  ipcMain.handle("cluster:connect", (event, config) => (fromApp(event) ? dxCluster.connect(config) : { ok: false }));
  ipcMain.handle("cluster:disconnect", (event) => {
    if (fromApp(event)) dxCluster.disconnect();
    return true;
  });
  ipcMain.handle("cluster:send", (event, text) => (fromApp(event) ? dxCluster.send(text) : false));
  ipcMain.handle("cluster:snapshot", (event) => (fromApp(event) ? dxCluster.snapshot() : null));
  app.on("before-quit", () => dxCluster.disconnect());
}

// ---- Rotore (rotctld), Super Check Partial, aggiornamenti (IU6CWS 1.7.0) ----
function registerStationIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  const userData = app.getPath("userData");
  ipcMain.handle("rotor:turn", (event, { host, port, azimuth } = {}) =>
    fromApp(event) ? rotor.turn(host, port, azimuth) : { ok: false, error: "denied" },
  );
  ipcMain.handle("rotor:position", (event, { host, port } = {}) =>
    fromApp(event) ? rotor.position(host, port) : { ok: false, error: "denied" },
  );
  ipcMain.handle("dx:scpText", (event) => (fromApp(event) ? readScp(userData) : null));
  ipcMain.handle("dx:scpUpdate", async (event) => {
    if (!fromApp(event)) return { ok: false, error: "denied" };
    const r = await updateScp((url, init) => net.fetch(url, init), userData);
    writeLog(`[scp] aggiornamento ${r.ok ? "ok" : r.error}`);
    return r;
  });
  ipcMain.handle("update:check", (event) =>
    fromApp(event) ? checkUpdate((url, init) => net.fetch(url, init), app.getVersion(), process.platform) : null,
  );
}


// ---- CAT della radio: frequenza, modo, S-meter, battimento zero (IU6CWS 1.9.0) ----
let rigCat = null;
function registerCatIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  rigCat = new RigCat(
    (state) => sendKeyer("cat:state", state),
    path.join(app.getPath("userData"), "cat.json"),
    // la porta del keyer non si apre una seconda volta, salvo che sia condivisa col CAT
    () => (keyerShared ? null : keyerPortPath),
  );
  ipcMain.handle("cat:getConfig", (event) => (fromApp(event) ? rigCat.getConfig() : null));
  ipcMain.handle("cat:setConfig", async (event, config) => {
    if (!fromApp(event)) return null;
    const c = await rigCat.setConfig(config);
    writeLog(`[cat] ${c.mode} ${c.protocol} ${c.mode === "rigctld" ? `${c.host}:${c.port}` : `${c.path} ${c.baud}`}`);
    return c;
  });
  ipcMain.handle("cat:state", (event) => (fromApp(event) ? rigCat.state : null));
  ipcMain.handle("cat:qsy", (event, hz) => (fromApp(event) ? rigCat.qsy(hz) : { ok: false, error: "denied" }));
  // pannello radio (2.0.0): banda, modo, manopola, VFO A/B, filtro, potenza, antenna
  ipcMain.handle("cat:command", (event, command) => (fromApp(event) ? rigCat.command(command) : { ok: false, error: "denied" }));
  void rigCat.start();
}

// ---- Registro delle sessioni: testo decodificato salvato per giorno ----
const SESSION_DIR = () => path.join(app.getPath("userData"), "sessioni");
const SESSION_NAME = /^\d{4}-\d{2}-\d{2}\.txt$/;
function registerSessionIpc() {
  const fromApp = (event) => isAppUrl(event.senderFrame?.url ?? "");
  ipcMain.handle("session:append", (event, text) => {
    if (!fromApp(event)) return false;
    const body = String(text ?? "").slice(0, 200000);
    if (!body.trim()) return false;
    const name = `${new Date().toISOString().slice(0, 10)}.txt`;
    try {
      fs.mkdirSync(SESSION_DIR(), { recursive: true });
      fs.appendFileSync(path.join(SESSION_DIR(), name), body.endsWith("\n") ? body : body + "\n");
      return true;
    } catch (error) {
      writeLog(`[session] ${error?.message ?? error}`);
      return false;
    }
  });
  ipcMain.handle("session:list", (event) => {
    if (!fromApp(event)) return [];
    try {
      return fs
        .readdirSync(SESSION_DIR())
        .filter((n) => SESSION_NAME.test(n))
        .map((n) => {
          const st = fs.statSync(path.join(SESSION_DIR(), n));
          return { name: n, size: st.size, mtime: st.mtimeMs };
        })
        .sort((a, b) => b.name.localeCompare(a.name))
        .slice(0, 366);
    } catch {
      return [];
    }
  });
  ipcMain.handle("session:read", (event, name) => {
    if (!fromApp(event) || !SESSION_NAME.test(String(name))) return "";
    try {
      const file = path.join(SESSION_DIR(), String(name));
      const st = fs.statSync(file);
      const fd = fs.openSync(file, "r");
      const len = Math.min(st.size, 2_000_000);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, st.size - len);
      fs.closeSync(fd);
      return buf.toString("utf8");
    } catch {
      return "";
    }
  });
  ipcMain.handle("session:openFolder", async (event) => {
    if (!fromApp(event)) return false;
    fs.mkdirSync(SESSION_DIR(), { recursive: true });
    return (await shell.openPath(SESSION_DIR())) === "";
  });
}

// Uscendo dall'app il tasto non deve mai restare abbassato.
let quitting = false;
app.on("before-quit", (event) => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  void Promise.allSettled([closeKeyerPort(), rigCat?.stop()]).finally(() => app.quit());
});

app.whenReady().then(async () => {
  registerKeyerIpc();
  registerMldxIpc();
  registerStationIpc();
  registerCatIpc();
  registerSessionIpc();
  registerQsoLogIpc();
  registerClusterIpc();
  registerOnlineIpc();
  protocol.handle("app", serve);

  // Only the bundled app may use audio devices; nothing else is granted.
  const allowed = new Set(["media", "audioCapture", "speaker-selection", "clipboard-sanitized-write"]);
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    callback(isAppUrl(wc.getURL()) && allowed.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => {
    return (origin ?? "").startsWith(ORIGIN) && allowed.has(permission);
  });

  if (process.platform === "darwin") {
    // Triggers the macOS microphone prompt the first time.
    await systemPreferences.askForMediaAccess("microphone").catch(() => false);
  }

  // Menu language: system language first, then whatever the page reports.
  applyMenu(app.getLocale().toLowerCase().startsWith("it") ? "it" : "en");
  ipcMain.on("deepcw:language", (event, language) => {
    if (!isAppUrl(event.senderFrame?.url ?? "")) return;
    if (language !== "it" && language !== "en") return;
    if (language !== menuLanguage) applyMenu(language);
  });

  writeLog(`avvio ${APP_NAME} ${app.getVersion()} ${process.platform} ${process.arch} Electron ${process.versions.electron} GPU ${app.getGPUFeatureStatus()?.webgpu ?? "?"}`);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => app.quit());
