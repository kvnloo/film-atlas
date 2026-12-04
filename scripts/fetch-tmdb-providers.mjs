#!/usr/bin/env node
// US watch providers (JustWatch data, via TMDB) for every film in data/raw/wikidata.jsonl that has a TMDB id.
// Writes data/raw/tmdb-providers.jsonl (one trimmed row per film, sorted by TMDB id) and data/raw/TMDB_SNAPSHOT.json.
// Then run scripts/build-data.mjs.
//
// The key comes from the environment only: TMDB_API_KEY (a v3 key, or a v4 read token starting "eyJ"). It is never
// printed or written. Resumable: films already in the output are skipped unless --refresh.
// Usage: TMDB_API_KEY=... node scripts/fetch-tmdb-providers.mjs [--refresh]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { trimResponse } from "../app/lib/tmdb.js";

const KEY = process.env.TMDB_API_KEY;
if (!KEY) { console.error("TMDB_API_KEY is not set"); process.exit(2); }
const OUT = "data/raw/tmdb-providers.jsonl";
const API = "https://api.themoviedb.org/3";
const bearer = KEY.startsWith("eyJ");

async function providers(tmdb) {
  const url = `${API}/movie/${encodeURIComponent(tmdb)}/watch/providers${bearer ? "" : `?api_key=${encodeURIComponent(KEY)}`}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { accept: "application/json", ...(bearer ? { authorization: `Bearer ${KEY}` } : {}) } });
    if (res.status === 404) return { tmdb: String(tmdb), US: null, missing: true };
    if (res.ok) return trimResponse(tmdb, await res.json());
    if (res.status === 401) throw new Error("TMDB rejected the key (401)");
    if (attempt >= 4) throw new Error(`TMDB ${res.status} for movie ${tmdb}`);
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt)); // 429 and 5xx: back off
  }
}

const ids = [...new Set(readFileSync("data/raw/wikidata.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).tmdb).filter(Boolean).map(String))];
const rows = new Map();
if (existsSync(OUT) && !process.argv.includes("--refresh")) for (const l of readFileSync(OUT, "utf8").split("\n")) if (l) { const r = JSON.parse(l); rows.set(r.tmdb, r); }
const todo = ids.filter((id) => !rows.has(id));
console.log(`${ids.length} films with a TMDB id; ${todo.length} to fetch`);

const save = () => writeFileSync(OUT, [...rows.values()].sort((a, b) => +a.tmdb - +b.tmdb).map((r) => JSON.stringify(r)).join("\n") + "\n");
let next = 0, done = 0;
async function worker() {
  while (next < todo.length) {
    const id = todo[next++];
    rows.set(id, await providers(id));
    if (++done % 500 === 0) { save(); console.log(`${done}/${todo.length}`); }
  }
}
try { await Promise.all(Array.from({ length: 8 }, worker)); } finally { save(); }
const us = [...rows.values()].filter((r) => r.US);
writeFileSync("data/raw/TMDB_SNAPSHOT.json", JSON.stringify({
  fetched: new Date().toISOString().slice(0, 10), endpoint: `${API}/movie/{id}/watch/providers`, region: "US",
  rows: rows.size, with_us_providers: us.length, with_us_flatrate: us.filter((r) => r.US.flatrate).length,
  attribution: "Watch-provider data by JustWatch, via the TMDB API. This product uses the TMDB API but is not endorsed or certified by TMDB.",
}, null, 2) + "\n");
console.log(`${OUT}: ${rows.size} rows, ${us.length} with a US provider`);
