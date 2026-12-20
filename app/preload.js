// Minimal bridge: the page tells the shell which UI language is active,
// and the shell tells the page when the language is changed from the menu.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("deepcw", {
  setLanguage: (language) => ipcRenderer.send("deepcw:language", language),
  onLanguage: (callback) => {
    const listener = (_event, language) => callback(language);
    ipcRenderer.on("deepcw:language", listener);
    return () => ipcRenderer.removeListener("deepcw:language", listener);
  },
  // MacLoggerDX: frequenza, lookup e registrazione del QSO.
  mldx: {
    radio: () => ipcRenderer.invoke("mldx:radio"),
    lookup: (call) => ipcRenderer.invoke("mldx:lookup", call),
    log: (qso) => ipcRenderer.invoke("mldx:log", qso),
    qsy: (hz, mode) => ipcRenderer.invoke("mldx:qsy", { hz, mode }),
    getEnabled: () => ipcRenderer.invoke("mldx:getEnabled"),
    setEnabled: (on) => ipcRenderer.invoke("mldx:setEnabled", Boolean(on)),
    on: (channel, callback) => {
      if (!["mldx:radio", "mldx:lookup", "mldx:logged", "mldx:enabled"].includes(channel)) return () => {};
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on(channel, listener);
      return () => ipcRenderer.removeListener(channel, listener);
    },
  },
  // Windows: impostazioni del programma di log via UDP (Log4OM, HRD, N1MM...).
  ...(process.platform === "darwin"
    ? {}
    : {
        logger: {
          getConfig: () => ipcRenderer.invoke("logger:getConfig"),
          setConfig: (config) => ipcRenderer.invoke("logger:setConfig", config),
          test: () => ipcRenderer.invoke("logger:test"),
          onConfig: (callback) => {
            const listener = (_event, config) => callback(config);
            ipcRenderer.on("logger:config", listener);
            return () => ipcRenderer.removeListener("logger:config", listener);
          },
        },
      }),
  // Rotore (rotctld), Super Check Partial e aggiornamenti (IU6CWS 1.7.0).
  rotor: {
    turn: (host, port, azimuth) => ipcRenderer.invoke("rotor:turn", { host, port, azimuth }),
    position: (host, port) => ipcRenderer.invoke("rotor:position", { host, port }),
  },
  dx: {
    scpText: () => ipcRenderer.invoke("dx:scpText"),
    scpUpdate: () => ipcRenderer.invoke("dx:scpUpdate"),
  },
  update: {
    check: () => ipcRenderer.invoke("update:check"),
  },
  // CAT della radio (IU6CWS 1.9.0): frequenza, modo, S-meter, battimento zero.
  cat: {
    getConfig: () => ipcRenderer.invoke("cat:getConfig"),
    setConfig: (config) => ipcRenderer.invoke("cat:setConfig", config),
    state: () => ipcRenderer.invoke("cat:state"),
    qsy: (hz) => ipcRenderer.invoke("cat:qsy", hz),
    command: (command) => ipcRenderer.invoke("cat:command", command),
    onState: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on("cat:state", listener);
      return () => ipcRenderer.removeListener("cat:state", listener);
    },
  },
  // Registro QSO (2.0.0): file ADIF locale e seconda destinazione UDP.
  qsolog: {
    getConfig: () => ipcRenderer.invoke("qsolog:getConfig"),
    setConfig: (config) => ipcRenderer.invoke("qsolog:setConfig", config),
    openFolder: () => ipcRenderer.invoke("qsolog:openFolder"),
  },
  // QRZ.com e LoTW (2.0.0)
  online: {
    getConfig: () => ipcRenderer.invoke("online:getConfig"),
    setConfig: (patch) => ipcRenderer.invoke("online:setConfig", patch),
    qrzLookup: (call) => ipcRenderer.invoke("online:qrzLookup", call),
    qrzTest: () => ipcRenderer.invoke("online:qrzTest"),
    pickTqsl: () => ipcRenderer.invoke("online:pickTqsl"),
    lotwUpload: (file) => ipcRenderer.invoke("online:lotwUpload", { file }),
    onLotw: (callback) => {
      const listener = (_event, r) => callback(r);
      ipcRenderer.on("online:lotw", listener);
      return () => ipcRenderer.removeListener("online:lotw", listener);
    },
  },
  // DX cluster (2.0.0)
  cluster: {
    connect: (config) => ipcRenderer.invoke("cluster:connect", config),
    disconnect: () => ipcRenderer.invoke("cluster:disconnect"),
    send: (text) => ipcRenderer.invoke("cluster:send", text),
    snapshot: () => ipcRenderer.invoke("cluster:snapshot"),
    onSpot: (callback) => {
      const listener = (_event, spot) => callback(spot);
      ipcRenderer.on("cluster:spot", listener);
      return () => ipcRenderer.removeListener("cluster:spot", listener);
    },
    onState: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on("cluster:state", listener);
      return () => ipcRenderer.removeListener("cluster:state", listener);
    },
    onLine: (callback) => {
      const listener = (_event, line) => callback(line);
      ipcRenderer.on("cluster:line", listener);
      return () => ipcRenderer.removeListener("cluster:line", listener);
    },
  },
  // contest (2.0.0): cartella del log ADIF e del Cabrillo
  contest: {
    getFolder: () => ipcRenderer.invoke("contest:getFolder"),
    pickFolder: () => ipcRenderer.invoke("contest:pickFolder"),
    resetFolder: () => ipcRenderer.invoke("contest:resetFolder"),
    openFolder: () => ipcRenderer.invoke("contest:openFolder"),
    saveText: (name, text, reveal) => ipcRenderer.invoke("contest:saveText", { name, text, reveal: Boolean(reveal) }),
  },
  // Registro delle sessioni: testo decodificato salvato per giorno.
  session: {
    append: (text) => ipcRenderer.invoke("session:append", text),
    list: () => ipcRenderer.invoke("session:list"),
    read: (name) => ipcRenderer.invoke("session:read", name),
    openFolder: () => ipcRenderer.invoke("session:openFolder"),
  },
  // Keyer CW sulla porta seriale (DTR/RTS).
  keyer: {
    listPorts: () => ipcRenderer.invoke("keyer:listPorts"),
    open: (path, line) => ipcRenderer.invoke("keyer:open", { path, line }),
    close: () => ipcRenderer.invoke("keyer:close"),
    send: (text) => ipcRenderer.invoke("keyer:send", text),
    stop: () => ipcRenderer.invoke("keyer:stop"),
    setWpm: (wpm) => ipcRenderer.invoke("keyer:setWpm", wpm),
    status: () => ipcRenderer.invoke("keyer:status"),
    onStatus: (callback) => {
      const listener = (_event, status) => callback(status);
      ipcRenderer.on("keyer:status", listener);
      return () => ipcRenderer.removeListener("keyer:status", listener);
    },
  },
});
