// Rotore d'antenna via protocollo rotctld di Hamlib (IU6CWS 1.7.0).
// Funziona col ponte GS-232 del Radio Station Control (porta 4533 sul Mac),
// con rotctld di Hamlib e con i programmi che ne imitano il protocollo.
//   "P <az> <el>\n"  → "RPRT 0"      gira l'antenna
//   "p\n"            → "<az>\n<el>\n" posizione attuale
"use strict";

const net = require("node:net");

const HOST_RE = /^[A-Za-z0-9.\-:]{1,100}$/;

function clean(host, port) {
  const h = HOST_RE.test(String(host ?? "")) ? String(host) : "127.0.0.1";
  const p = Math.round(Number(port));
  return { host: h, port: Number.isFinite(p) && p > 0 && p <= 65535 ? p : 4533 };
}

/** Manda una riga e aspetta la risposta (o il timeout). */
function exchange(host, port, line, { lines = 1, timeoutMs = 3000 } = {}) {
  const target = clean(host, port);
  return new Promise((resolve) => {
    let data = "";
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    };
    const socket = net.createConnection(target, () => socket.write(line + "\n"));
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      data += chunk;
      const got = data.split("\n").filter((l) => l.trim() !== "");
      if (/RPRT\s+-?\d+/.test(data) || got.length >= lines) finish({ ok: true, text: data });
    });
    socket.on("error", (error) => finish({ ok: false, error: String(error?.code ?? error?.message ?? error) }));
    const timer = setTimeout(() => finish(data ? { ok: true, text: data } : { ok: false, error: "timeout" }), timeoutMs);
  });
}

async function turn(host, port, azimuth) {
  const az = ((Math.round(Number(azimuth)) % 360) + 360) % 360;
  if (!Number.isFinite(az)) return { ok: false, error: "azimuth" };
  const r = await exchange(host, port, `P ${az} 0`);
  if (!r.ok) return r;
  const m = /RPRT\s+(-?\d+)/.exec(r.text);
  return m && m[1] !== "0" ? { ok: false, error: `RPRT ${m[1]}` } : { ok: true };
}

async function position(host, port) {
  const r = await exchange(host, port, "p", { lines: 2 });
  if (!r.ok) return r;
  const first = r.text.split("\n").map((l) => l.trim()).find((l) => /^-?\d+(\.\d+)?$/.test(l));
  if (first === undefined) return { ok: false, error: r.text.trim().slice(0, 60) || "risposta" };
  return { ok: true, azimuth: Math.round(Number(first)) };
}

module.exports = { turn, position, exchange };
