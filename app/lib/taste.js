// Taste: how two films resemble each other (scorers for the engine's similar.js), and "what to watch tonight":
// films on your enabled services, ranked by how close they sit to the films you rated well or liked, each with
// the reason. Pure; the caller passes the engine's neighbours() so the browser and the tests share one copy.
import { streamsOn } from "./services.js";
import { ratingOf, stars } from "./journal.js";

const decade = (f) => (f.m?.year ? Math.floor(f.m.year / 10) * 10 : null);
const jaccard = (a, b) => { if (!a?.length || !b?.length) return null; const B = new Set(b); const n = a.filter((x) => B.has(x)).length; return n / (a.length + b.length - n); };

// Scorers for core/similar.js neighbours(): {id, w, score(a, b) -> 0..1 | null, why?}.
export const SCORERS = [
  { id: "director", w: 0.35,
    score: (a, b) => (a.directors?.length && b.directors?.length ? (a.directors.some((d) => b.directors.some((e) => e.id === d.id)) ? 1 : 0) : null),
    why: (a, b) => { const d = a.directors.find((x) => b.directors.some((y) => y.id === x.id)); return d ? `also directed by ${d.name}` : null; } },
  { id: "genre", w: 0.35,
    score: (a, b) => { const j = jaccard(a.genres, b.genres); return j == null ? (a.path[0][0] === b.path[0][0] ? 0.4 : null) : Math.max(j, a.path[0][0] === b.path[0][0] ? 0.4 : 0); },
    why: (a, b) => { const g = (a.genres ?? []).filter((x) => (b.genres ?? []).includes(x)).slice(0, 2); return g.length ? `shares ${g.join(" + ")}` : `also ${a.path[0][1].toLowerCase()}`; } },
  { id: "era", w: 0.15,
    score: (a, b) => (a.m?.year && b.m?.year ? Math.max(0, 1 - Math.abs(a.m.year - b.m.year) / 25) : null),
    why: (a, b) => (decade(a) === decade(b) ? `also from the ${decade(a)}s` : null) },
  { id: "runtime", w: 0.05, score: (a, b) => (a.m?.runtime && b.m?.runtime ? Math.max(0, 1 - Math.abs(a.m.runtime - b.m.runtime) / 60) : null) },
  { id: "critics", w: 0.1, score: (a, b) => (a.m?.critic != null && b.m?.critic != null ? 1 - Math.abs(a.m.critic - b.m.critic) / 100 : null) },
];

// A film's standing before taste: its critic score, else how widely known it is (Wikipedia sitelinks).
export const prior = (f) => (f.m?.critic != null ? f.m.critic / 100 : 0.5 * Math.min(1, (f.m?.pop ?? 0) / 150));

// Seeds: what you liked or rated 3.5+, newest first, at most `max`. weight 0.4..1 (a like counts as 4 stars).
export function seedsOf(journal, liked, byId, max = 12) {
  const seen = new Map();
  for (const e of [...journal.log].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))) {
    if (seen.has(e.film) || !byId.has(e.film)) continue;
    const r = ratingOf(journal, e.film), like = liked.has(e.film) || e.liked;
    if ((r ?? 0) >= 3.5 || like) seen.set(e.film, { film: byId.get(e.film), rating: r, liked: like, w: Math.max(r ?? 0, like ? 4 : 0) / 5 });
  }
  for (const id of liked) if (!seen.has(id) && byId.has(id)) seen.set(id, { film: byId.get(id), rating: ratingOf(journal, id), liked: true, w: 0.8 });
  return [...seen.values()].slice(0, max);
}

// Tonight's picks: [{film, score, reason, seed, streams}] best first. Candidates stream on an enabled service and
// you have not logged them. A film included in a subscription outranks one you would rent. With no seeds the list
// ranks by prior() and says so.
export function tonight({ films, journal, liked = new Set(), neighbours, k = 24 }) {
  const byId = new Map(films.map((f) => [f.id, f]));
  const logged = new Set(journal.log.map((e) => e.film));
  const watch = new Set(journal.watchlist);
  const pool = films.filter((f) => !logged.has(f.id) && streamsOn(f, journal.services).length);
  const seeds = seedsOf(journal, liked, byId);
  const best = new Map(); // film id -> {s, seed, why, sum}
  for (const sd of seeds) {
    for (const n of neighbours(sd.film, pool, SCORERS, { k: 80, fallback: null })) {
      const s = sd.w * n.score, cur = best.get(n.t.id);
      if (!cur) best.set(n.t.id, { s, seed: sd, why: n.why, sum: s });
      else { cur.sum += s; if (s > cur.s) Object.assign(cur, { s, seed: sd, why: n.why }); }
    }
  }
  const rows = (seeds.length ? pool.filter((f) => best.has(f.id)) : pool).map((f) => {
    const b = best.get(f.id), taste = b ? b.s + 0.1 * (b.sum - b.s) : 0;
    const streams = streamsOn(f, journal.services), rentOnly = streams.every((s) => s.rent);
    const score = taste + 0.15 * prior(f) + (watch.has(f.id) ? 0.1 : 0) + (rentOnly ? 0 : 0.12);
    const because = b
      ? `Because you ${b.seed.liked && !(b.seed.rating >= 4) ? "liked" : `gave ${stars(b.seed.rating)} to`} ${b.seed.film.name}${b.why ? `: ${b.why}` : ""}`
      : f.m?.critic != null ? `No logs yet: critics score it ${f.m.critic}/100` : "No logs yet: one of the best-known films you can stream";
    return { film: f, score, seed: b?.seed.film.id ?? null, reason: because + (watch.has(f.id) ? " · on your watchlist" : "") + (rentOnly ? " · rent or buy" : ""), streams };
  });
  rows.sort((a, b) => b.score - a.score || (b.film.m?.pop ?? 0) - (a.film.m?.pop ?? 0) || a.film.id.localeCompare(b.film.id));
  return rows.slice(0, k);
}
