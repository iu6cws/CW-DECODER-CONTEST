// DX cluster via telnet (IU6CWS 2.0.0): collegamento a un nodo DX Spider /
// AR-Cluster / CC Cluster o al Reverse Beacon Network, accesso con il
// nominativo, lettura degli spot "DX de ...". Si riconnette da solo.
"use strict";

const net = require("node:net");

const SPOT_RE = /DX de ([A-Z0-9/#-]+?)-?#?:?\s+(\d+(?:\.\d+)?)\s+([A-Z0-9/]+)\s+(.*?)\s*(\d{4})Z/i;
const MAX_SPOTS = 400;
const RETRY_MS = 15000;

class DxCluster {
  constructor(emit) {
    this.emit = emit; // (channel, payload)
    this.socket = null;
    this.config = null;
    this.buffer = "";
    this.loggedIn = false;
    this.spots = [];
    this.lines = [];
    this.retry = null;
    this.state = { connected: false, connecting: false, host: "", port: 0, error: "" };
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    this.emit("cluster:state", this.state);
  }

  // nodes: elenco di nodi da provare in ordine (se uno non risponde si passa al successivo)
  connect({ host, port, nodes, call, commands } = {}) {
    const list = (Array.isArray(nodes) && nodes.length ? nodes : [{ host, port }])
      .map((n) => ({ host: String(n?.host ?? "").trim(), port: Number(n?.port), name: String(n?.name ?? "").slice(0, 20) }))
      .filter((n) => /^[A-Za-z0-9.-]{3,253}$/.test(n.host) && n.port > 0 && n.port < 65536)
      .slice(0, 20);
    const c = String(call ?? "").trim().toUpperCase();
    if (!list.length) return { ok: false, error: "indirizzo" };
    if (!/^[A-Z0-9/]{3,15}$/.test(c)) return { ok: false, error: "nominativo" };
    this.disconnect(false);
    this.config = { nodes: list, call: c, commands: Array.isArray(commands) ? commands.slice(0, 10).map(String) : [] };
    this.idx = 0;
    this.open();
    return { ok: true };
  }

  open() {
    if (!this.config) return;
    const node = this.config.nodes[this.idx % this.config.nodes.length];
    const { host, port } = node;
    this.loggedIn = false;
    this.buffer = "";
    this.gotData = false;
    this.setState({ connecting: true, connected: false, host, port, name: node.name, error: "" });
    const socket = net.createConnection({ host, port });
    this.socket = socket;
    socket.setEncoding("latin1");
    socket.setKeepAlive(true, 60000);
    // nessuna connessione entro 10 s: si chiude (e si passa al nodo successivo)
    const connectTimer = setTimeout(() => {
      if (!this.state.connected && this.socket === socket) socket.destroy(new Error("timeout"));
    }, 10000);
    socket.once("connect", () => clearTimeout(connectTimer));
    socket.once("close", () => clearTimeout(connectTimer));
    socket.setTimeout(20000, () => {
      // niente dati: se non siamo ancora dentro, proviamo comunque a mandare il nominativo
      if (!this.loggedIn) this.login();
    });
    socket.on("connect", () => this.setState({ connecting: false, connected: true }));
    socket.on("data", (chunk) => {
      this.gotData = true;
      this.onData(chunk);
    });
    socket.on("error", (error) => this.setState({ error: String(error?.message ?? error) }));
    socket.on("close", () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.setState({ connected: false, connecting: false });
      if (!this.config) return;
      // il nodo non ha risposto: si prova subito il successivo dell'elenco
      const failover = !this.gotData && this.config.nodes.length > 1;
      if (failover) this.idx = (this.idx + 1) % this.config.nodes.length;
      this.retry = setTimeout(() => this.open(), failover ? 2000 : RETRY_MS);
    });
  }

  login() {
    if (this.loggedIn || !this.socket) return;
    this.loggedIn = true;
    this.socket.write(`${this.config.call}\r\n`);
    // comandi dopo l'accesso (es. set/skimmer, sh/dx 30)
    let delay = 1500;
    for (const cmd of this.config.commands) {
      setTimeout(() => this.send(cmd), delay);
      delay += 500;
    }
  }

  onData(chunk) {
    this.buffer += chunk;
    // richiesta del nominativo (senza a capo)
    if (!this.loggedIn && /(login|call|callsign|your call)[^\n]*[:>]\s*$/i.test(this.buffer)) {
      this.login();
      // la richiesta resta senza a capo: si butta, così non si attacca alla riga dopo
      this.buffer = this.buffer.replace(/[^\n]*$/, "");
    }
    const parts = this.buffer.split(/\r?\n/);
    this.buffer = parts.pop() ?? "";
    for (const raw of parts) {
      const line = raw.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "").trimEnd();
      if (!line) continue;
      this.lines.push(line);
      if (this.lines.length > 200) this.lines.shift();
      this.emit("cluster:line", line);
      const m = SPOT_RE.exec(line);
      if (m) {
        // se arrivano spot siamo dentro
        this.loggedIn = true;
        const spot = {
          spotter: m[1].replace(/-#?$/, "").toUpperCase(),
          khz: Number(m[2]),
          call: m[3].toUpperCase(),
          comment: m[4].trim().slice(0, 60),
          utc: m[5],
          at: Date.now(),
        };
        if (spot.khz > 1000 && spot.khz < 500000) {
          this.spots.push(spot);
          if (this.spots.length > MAX_SPOTS) this.spots.shift();
          this.emit("cluster:spot", spot);
        }
      }
    }
  }

  send(text) {
    if (!this.socket || !this.state.connected) return false;
    const t = String(text ?? "").replace(/[\r\n]/g, " ").slice(0, 200);
    if (!t) return false;
    this.socket.write(`${t}\r\n`);
    return true;
  }

  disconnect(forget = true) {
    clearTimeout(this.retry);
    this.retry = null;
    if (forget) this.config = null;
    const s = this.socket;
    this.socket = null;
    if (s) {
      try {
        s.write("bye\r\n");
      } catch {
        // già chiuso
      }
      s.destroy();
    }
    this.setState({ connected: false, connecting: false });
  }

  snapshot() {
    return { state: this.state, spots: this.spots.slice(-MAX_SPOTS), lines: this.lines.slice(-60) };
  }
}

module.exports = { DxCluster };
