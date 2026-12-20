// DX cluster (IU6CWS 2.0.0): impostazioni, stato del collegamento e spot
// ricevuti (gli ultimi per nominativo e banda).
import { useCallback, useEffect, useState } from "react";
import { usePersistedState } from "./usePersistedState";
import type { ClusterSpot, ClusterState } from "../i18n";

export const clusterBridge = () => (typeof window !== "undefined" ? window.deepcw?.cluster : undefined);

export type ClusterNode = { name: string; host: string; port: number; on: boolean };

/** Nodi di partenza: RBN (skimmer CW) e i nodi DX Spider usati in SkookumLogger. */
export const DEFAULT_NODES: ClusterNode[] = [
  { name: "RBN", host: "telnet.reversebeacon.net", port: 7000, on: true },
  { name: "IZ3MEZ", host: "cluster.iz3mez.it", port: 8000, on: true },
  { name: "DA0BCC", host: "dx.da0bcc.de", port: 7300, on: true },
  { name: "W1WRA", host: "coax.w1wra.net", port: 7300, on: true },
  { name: "N2WQ", host: "dxc.n2wq.com", port: 8300, on: true },
  { name: "JG1VGX", host: "5925.jp", port: 7300, on: true },
  { name: "VE7CC", host: "dxc.ve7cc.net", port: 23, on: false },
];

export type ClusterConfig = { nodes: ClusterNode[]; commands: string; auto: boolean };
const DEFAULT: ClusterConfig = { nodes: DEFAULT_NODES, commands: "", auto: false };
const isNode = (n: unknown): n is ClusterNode =>
  Boolean(n) && typeof (n as ClusterNode).host === "string" && typeof (n as ClusterNode).port === "number";
// accetta anche la configurazione vecchia (un solo host/porta) e la trasforma in elenco
const isConfig = (v: unknown): v is ClusterConfig => Boolean(v) && typeof v === "object";
const normalize = (v: Partial<ClusterConfig> & { host?: string; port?: number }): ClusterConfig => {
  let nodes = Array.isArray(v.nodes) ? v.nodes.filter(isNode).map((n) => ({ name: String(n.name ?? ""), host: n.host, port: n.port, on: n.on !== false })) : null;
  if (!nodes) {
    nodes = DEFAULT_NODES.map((n) => ({ ...n }));
    if (v.host && v.port && !nodes.some((n) => n.host === v.host && n.port === v.port))
      nodes.unshift({ name: v.host.split(".")[0].toUpperCase(), host: v.host, port: v.port, on: true });
  }
  return { nodes, commands: typeof v.commands === "string" ? v.commands : "", auto: v.auto === true };
};

const OFF: ClusterState = { connected: false, connecting: false, host: "", port: 0, error: "" };
const MAX_AGE_MS = 30 * 60_000;
const spotKey = (s: ClusterSpot) => `${s.call}|${Math.round(s.khz / 2)}`;

export function useClusterConfig() {
  const [stored, setStored] = usePersistedState<ClusterConfig>("cluster.config", DEFAULT, isConfig);
  const config = normalize(stored);
  return { config, setConfig: (patch: Partial<ClusterConfig>) => setStored((c) => ({ ...normalize(c), ...patch })) };
}

export function useCluster(myCall: string) {
  const bridge = clusterBridge();
  const { config, setConfig } = useClusterConfig();
  const [state, setState] = useState<ClusterState>(OFF);
  const [spots, setSpots] = useState<ClusterSpot[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!bridge) return;
    const merge = (list: ClusterSpot[], s: ClusterSpot) => {
      const k = spotKey(s);
      return [...list.filter((x) => spotKey(x) !== k && Date.now() - x.at < MAX_AGE_MS), s].slice(-400);
    };
    void bridge.snapshot().then((snap) => {
      if (!snap) return;
      setState(snap.state);
      setSpots(snap.spots.reduce(merge, [] as ClusterSpot[]));
      setLines(snap.lines);
    });
    const offSpot = bridge.onSpot((s) => setSpots((l) => merge(l, s)));
    const offState = bridge.onState(setState);
    const offLine = bridge.onLine((line) => setLines((l) => [...l.slice(-59), line]));
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      offSpot();
      offState();
      offLine();
      window.clearInterval(tick);
    };
  }, [bridge]);

  const connect = useCallback(async () => {
    if (!bridge) return { ok: false, error: "app" };
    const commands = config.commands.split(/[;\n]/).map((c) => c.trim()).filter(Boolean);
    // i nodi accesi, in ordine: se uno non risponde si passa al successivo
    const nodes = config.nodes.filter((n) => n.on).map(({ name, host, port }) => ({ name, host, port }));
    return bridge.connect({ nodes, call: myCall, commands });
  }, [bridge, config.commands, config.nodes, myCall]);
  const disconnect = useCallback(() => void bridge?.disconnect(), [bridge]);
  const send = useCallback((text: string) => bridge?.send(text) ?? Promise.resolve(false), [bridge]);

  // collegamento automatico all'avvio, se richiesto
  useEffect(() => {
    if (config.auto && bridge && myCall && !state.connected && !state.connecting && !state.host) void connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.auto, bridge, myCall]);

  const fresh = spots.filter((s) => now - s.at < MAX_AGE_MS);
  return { available: Boolean(bridge), config, setConfig, state, spots: fresh, lines, connect, disconnect, send, now };
}

export type ClusterHook = ReturnType<typeof useCluster>;
