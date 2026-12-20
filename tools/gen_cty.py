#!/usr/bin/env python3
"""Genera web/public/data/cty.json da cty.dat (country-files.com, AD1C).

Uso:  python3 tools/gen_cty.py cty.dat
cty.json = {"v": data, "e": [[nome, continente, zona CQ, zona ITU, lat, lon, prefisso]],
            "p": {prefisso: indice}, "x": {nominativo esatto: indice}}
La longitudine in cty.dat è positiva a ovest: qui è già girata (est positiva).
"""
import datetime, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "web", "public", "data", "cty.json")


def parse(path):
    text = open(path, encoding="latin-1").read()
    entities, prefixes, exact = [], {}, {}
    version = datetime.date.fromtimestamp(os.path.getmtime(path)).isoformat()
    for block in text.split(";"):
        block = block.strip()
        if not block or ":" not in block:
            continue
        head, _, rest = block.rpartition(":")
        f = [x.strip() for x in head.split(":")]
        if len(f) < 8:
            continue
        name, cq, itu, cont, lat, lon, _tz, pfx = f[:8]
        idx = len(entities)
        entities.append([name, cont, int(cq), int(itu), round(float(lat), 2), round(-float(lon), 2), pfx.lstrip("*")])
        for alias in rest.replace("\n", " ").split(","):
            a = alias.strip()
            if not a:
                continue
            a = re.sub(r"\(.*?\)|\[.*?\]|<.*?>|\{.*?\}|~.*?~", "", a).strip()
            if a.startswith("="):
                if a != "=VERSION":
                    exact[a[1:]] = idx
            elif a:
                prefixes.setdefault(a, idx)
    return {"v": version, "e": entities, "p": prefixes, "x": exact}


if __name__ == "__main__":
    data = parse(sys.argv[1] if len(sys.argv) > 1 else "cty.dat")
    with open(OUT, "w", encoding="utf-8") as o:
        json.dump(data, o, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(data['e'])} paesi, {len(data['p'])} prefissi, {len(data['x'])} nominativi -> {OUT}")
