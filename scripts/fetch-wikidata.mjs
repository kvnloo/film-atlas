#!/usr/bin/env node
// Fetch the film snapshot from Wikidata (CC0) into data/raw/wikidata.jsonl: one raw SPARQL row per film.
// A service id statement counts only when it is not deprecated and not marked as a trailer (P3831 = Q622550);
// YouTube ids on film items are often trailers.
// Usage: node scripts/fetch-wikidata.mjs            (network; ~2-4 min; deterministic order by QID)
// build-data.mjs turns the raw rows into app/data/films.json. Never hand-edit either file.
import { writeFileSync, mkdirSync } from "node:fs";
import { SERVICES } from "../app/lib/services.js";

const UA = "film-atlas/0.1 (https://github.com/kvnloo/film-atlas)";
const ENDPOINT = "https://query.wikidata.org/sparql";

export async function sparql(query, tries = 4) {
  for (let i = 0; ; i++) {
    const res = await fetch(ENDPOINT, { method: "POST", headers: { "user-agent": UA, accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ query }) });
    if (res.ok) return { status: res.status, rows: (await res.json()).results.bindings };
    if (i >= tries) throw new Error(`wikidata ${res.status}: ${(await res.text()).slice(0, 200)}`);
    await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
  }
}

const svcProps = SERVICES.flatMap((s) => Object.keys(s.wikidata));

// The pool: well-known films (30+ Wikipedia sitelinks, with a TMDB id) plus less famous films that a streaming
// service lists (12+ sitelinks). Popularity = sitelinks, the one signal Wikidata has for every film.
const POOL = `SELECT DISTINCT ?f WHERE {
  { ?f wdt:P31 wd:Q11424; wdt:P4947 []; wikibase:sitelinks ?sl. FILTER(?sl >= 30) }
  UNION { ?f wdt:P31 wd:Q11424; wikibase:sitelinks ?sl. FILTER(?sl >= 12)
          { ?f wdt:P6466 [] } UNION { ?f wdt:P7595 [] } UNION { ?f wdt:P8055 [] } UNION { ?f wdt:P14440 [] } }
  UNION { ?f wdt:P31 wd:Q11424; wdt:P1874 []; wikibase:sitelinks ?sl. FILTER(?sl >= 22) }
}`;

const detail = (qids) => `SELECT ?f ?label ?sl (MIN(?date) AS ?released) (MAX(?dur) AS ?minutes) ?tmdb ?imdb
  (GROUP_CONCAT(DISTINCT ?genreLabel; separator="|") AS ?genres)
  (GROUP_CONCAT(DISTINCT CONCAT(STRAFTER(STR(?dir), "entity/"), "=", ?dirLabel); separator="|") AS ?directors)
  (GROUP_CONCAT(DISTINCT CONCAT(STRAFTER(STR(?by), "entity/"), "=", ?score); separator="|") AS ?scores)
  ${svcProps.map((p) => `(SAMPLE(?${p}) AS ?${p})`).join(" ")}
WHERE {
  VALUES ?f { ${qids.map((q) => "wd:" + q).join(" ")} }
  ?f rdfs:label ?label. FILTER(LANG(?label) = "en")
  ?f wikibase:sitelinks ?sl.
  OPTIONAL { ?f wdt:P577 ?date }
  OPTIONAL { ?f p:P2047/psv:P2047 [ wikibase:quantityAmount ?dur; wikibase:quantityUnit wd:Q7727 ] }
  OPTIONAL { ?f wdt:P4947 ?tmdb } OPTIONAL { ?f wdt:P345 ?imdb }
  OPTIONAL { ?f wdt:P136 ?genre. ?genre rdfs:label ?genreLabel. FILTER(LANG(?genreLabel) = "en") }
  OPTIONAL { ?f wdt:P57 ?dir. ?dir rdfs:label ?dirLabel. FILTER(LANG(?dirLabel) = "en") }
  OPTIONAL { ?f p:P444 [ ps:P444 ?score; pq:P447 ?by ]. VALUES ?by { wd:Q105584 wd:Q150248 } }
  ${svcProps.map((p) => `OPTIONAL { ?f p:${p} ?s_${p}. ?s_${p} ps:${p} ?${p}. FILTER NOT EXISTS { ?s_${p} pq:P3831 wd:Q622550 } FILTER NOT EXISTS { ?s_${p} wikibase:rank wikibase:DeprecatedRank } }`).join("\n  ")}
} GROUP BY ?f ?label ?sl ?tmdb ?imdb`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const pool = await sparql(POOL);
  const qids = [...new Set(pool.rows.map((r) => r.f.value.split("/").pop()))].sort((a, b) => +a.slice(1) - +b.slice(1));
  console.log(`pool: ${qids.length} films`);
  const out = [];
  for (let i = 0; i < qids.length; i += 250) {
    const { rows } = await sparql(detail(qids.slice(i, i + 250)));
    // A film with two TMDB/IMDb ids yields two grouped rows: keep the first per QID.
    const seen = new Set(out.map((r) => r.f));
    for (const r of rows) { const f = r.f.value.split("/").pop(); if (seen.has(f)) continue; seen.add(f); out.push({ f, ...Object.fromEntries(Object.entries(r).filter(([k]) => k !== "f").map(([k, v]) => [k, v.value])) }); }
    process.stdout.write(`\r${Math.min(i + 250, qids.length)}/${qids.length}`);
  }
  out.sort((a, b) => +a.f.slice(1) - +b.f.slice(1));
  mkdirSync("data/raw", { recursive: true });
  writeFileSync("data/raw/wikidata.jsonl", out.map((r) => JSON.stringify(r)).join("\n") + "\n");
  writeFileSync("data/raw/SNAPSHOT.json", JSON.stringify({ source: ENDPOINT, fetched: new Date().toISOString().slice(0, 10), films: out.length, license: "CC0 1.0 (Wikidata)" }, null, 2) + "\n");
  console.log(`\nwrote data/raw/wikidata.jsonl (${out.length} rows)`);
}
