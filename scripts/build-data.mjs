#!/usr/bin/env node
// data/raw/wikidata.jsonl (fetch-wikidata.mjs) -> app/data/films.json, the atlas items. Deterministic: same raw
// file, same output. Usage: node scripts/build-data.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { SERVICES } from "../app/lib/services.js";
import { FAMILIES, familyOf, genreName } from "../app/lib/families.js";

export function toItem(r) {
  const year = r.released ? +r.released.slice(0, 4) : null;
  if (!year || !r.label) return null;
  const genres = [...new Set((r.genres ? r.genres.split("|") : []).map(genreName).filter(Boolean))].sort();
  const directors = (r.directors ? r.directors.split("|") : []).map((s) => { const [id, ...n] = s.split("="); return { id, name: n.join("=") }; }).filter((d) => d.name).sort((a, b) => +a.id.slice(1) - +b.id.slice(1));
  const scores = Object.fromEntries((r.scores ? r.scores.split("|") : []).map((s) => s.split("=")));
  const pct = (v) => { if (!v) return null; const m = /^(\d+(?:\.\d+)?)\s*(%|\/\s*(\d+))?$/.exec(v.trim()); if (!m) return null; const x = +m[1], of = m[3] ? +m[3] : 100; return of ? Math.round((100 * x) / of) : null; };
  const mc = pct(scores.Q150248), rt = pct(scores.Q105584);
  const on = {};
  for (const s of SERVICES) for (const [p, fmt] of Object.entries(s.wikidata)) if (r[p] && !on[s.id] && (!s.ids || s.ids.test(r[p]))) on[s.id] = fmt.replace("$1", encodeURIComponent(r[p]));
  const fam = familyOf(genres);
  const decade = Math.floor(year / 10) * 10;
  return {
    id: r.f, name: r.label, sub: [year, directors.map((d) => d.name).slice(0, 2).join(", ")].filter(Boolean).join(" · "),
    path: [[fam.id, fam.name], [`d${decade}`, `${decade}s`], directors[0] ? [directors[0].id, directors[0].name] : ["unknown", "Director unknown"]],
    m: { year, runtime: r.minutes ? Math.round(+r.minutes) : null, critic: mc ?? rt, pop: +r.sl },
    t: r.released.slice(0, 10), genres, directors, critics: { mc, rt }, on,
    tmdb: r.tmdb ?? null, imdb: r.imdb ?? null,
    links: [{ label: "Wikidata", url: `https://www.wikidata.org/wiki/${r.f}` }, ...(r.tmdb ? [{ label: "TMDB", url: `https://www.themoviedb.org/movie/${r.tmdb}` }] : []), ...(r.imdb ? [{ label: "IMDb", url: `https://www.imdb.com/title/${r.imdb}/` }] : [])],
    actions: [], src: "wikidata", text: genres.join(", "),
  };
}

// Ring 3 is the director, but only where they have 2+ films in that family and decade; the rest share one wedge,
// so the outer ring stays readable.
export function buildItems(rows) {
  const items = rows.map(toItem).filter(Boolean);
  const n = new Map();
  for (const t of items) { const k = `${t.path[0][0]}|${t.path[1][0]}|${t.path[2][0]}`; n.set(k, (n.get(k) ?? 0) + 1); }
  for (const t of items) if (n.get(`${t.path[0][0]}|${t.path[1][0]}|${t.path[2][0]}`) < 2) t.path[2] = ["other", "Other directors"];
  const fam = Object.fromEntries(FAMILIES.map((f, i) => [f.id, i]));
  items.sort((a, b) => fam[a.path[0][0]] - fam[b.path[0][0]] || a.m.year - b.m.year || +a.id.slice(1) - +b.id.slice(1));
  return items;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = readFileSync("data/raw/wikidata.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const snap = JSON.parse(readFileSync("data/raw/SNAPSHOT.json", "utf8"));
  const items = buildItems(rows);
  mkdirSync("app/data", { recursive: true });
  writeFileSync("app/data/films.json", JSON.stringify({ version: 1, built: snap.fetched, sources: { wikidata: `Wikidata (CC0), snapshot ${snap.fetched}` }, items }));
  const by = Object.fromEntries(SERVICES.map((s) => [s.id, items.filter((t) => t.on[s.id]).length]));
  console.log(`app/data/films.json: ${items.length} films; listed on ${JSON.stringify(by)}`);
}
