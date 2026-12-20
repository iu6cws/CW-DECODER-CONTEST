// Controllo aggiornamenti e Super Check Partial (IU6CWS 1.7.0).
// - Aggiornamenti: legge le release di GitHub e cerca lo zip per questa
//   piattaforma (mac-arm64 o win-x64) con versione più alta di quella in uso.
//   Non scarica niente: la pagina mostra solo un avviso con il link.
// - SCP: scarica MASTER.SCP da supercheckpartial.com nella cartella dati.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

// CW DECODER CONTEST 2.0.0: le versioni si cercano nel repository nuovo e in
// quello di CW DECODER; contano solo gli zip "CW-DECODER-CONTEST-<versione>-…".
const REPOS = ["iu6cws/CW-DECODER-CONTEST", "iu6cws/CW-DECODER-mac-arm64-windows"];
const ASSET_PREFIX = "CW-DECODER-CONTEST-";
const SCP_URL = "https://www.supercheckpartial.com/MASTER.SCP";

const parseVersion = (v) => {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v ?? ""));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};
const newer = (a, b) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
};

/** Versione più alta che ha uno zip per questa piattaforma. */
function bestRelease(releases, platformTag, repo) {
  let best = null;
  for (const rel of Array.isArray(releases) ? releases : []) {
    if (rel?.draft || rel?.prerelease) continue;
    for (const asset of rel?.assets ?? []) {
      const name = String(asset?.name ?? "");
      if (!name.startsWith(ASSET_PREFIX) || !name.includes(platformTag) || !name.endsWith(".zip")) continue;
      // CW-DECODER-1.7.0-mac-arm64.zip; i vecchi zip senza numero prendono quello del tag
      const version = parseVersion(name) ?? parseVersion(rel.tag_name);
      if (version && (!best || newer(version, best.version))) {
        best = { version, url: String(rel.html_url ?? `https://github.com/${repo}/releases`), notes: String(rel.name ?? rel.tag_name ?? "") };
      }
    }
  }
  return best;
}

async function checkUpdate(fetchImpl, currentVersion, platform) {
  const current = parseVersion(currentVersion);
  const tag = platform === "darwin" ? "mac-arm64" : "win-x64";
  try {
    let best = null;
    let reached = false;
    for (const repo of REPOS) {
      const get = () =>
        fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=20`, {
          headers: { Accept: "application/vnd.github+json", "User-Agent": "CW-DECODER-CONTEST" },
        });
      let res = await get();
      if (!res.ok && res.status !== 404) {
        // un secondo tentativo dopo qualche secondo (rete appena collegata, limiti di GitHub)
        await new Promise((resolve) => setTimeout(resolve, 3000));
        res = await get();
      }
      if (!res.ok) continue; // repository che non esiste (ancora): si passa all'altro
      reached = true;
      const b = bestRelease(await res.json(), tag, repo);
      if (b && (!best || newer(b.version, best.version))) best = b;
    }
    if (!reached) return null;
    if (!best || !current) return { available: false, version: "", url: "", current: currentVersion };
    return {
      available: newer(best.version, current),
      version: best.version.join("."),
      url: best.url,
      notes: best.notes,
      current: currentVersion,
    };
  } catch {
    return null; // senza rete: nessun avviso
  }
}

function scpPath(userData) {
  return path.join(userData, "MASTER.SCP");
}

function readScp(userData) {
  try {
    return fs.readFileSync(scpPath(userData), "utf8");
  } catch {
    return null;
  }
}

const looksLikeScp = (text) =>
  text.split(/\r?\n/).filter((l) => /^[A-Z0-9/]{3,15}$/.test(l.trim())).length >= 1000;

async function updateScp(fetchImpl, userData) {
  try {
    const res = await fetchImpl(SCP_URL, { headers: { "User-Agent": "CW-DECODER" } });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const text = await res.text();
    if (!looksLikeScp(text)) return { ok: false, error: "file non valido" };
    fs.mkdirSync(userData, { recursive: true });
    fs.writeFileSync(scpPath(userData), text);
    return { ok: true, text };
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) };
  }
}

module.exports = { checkUpdate, bestRelease, parseVersion, newer, readScp, updateScp, looksLikeScp };
