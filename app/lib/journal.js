// The journal: everything you do with films (log, watchlist, lists, services). One plain object, changed only by
// the pure functions below, each returning a new journal. The page keeps it in localStorage; nothing leaves the
// browser. Likes are the engine's picks (the heart), so there is one "liked" everywhere.
//
// journal = {
//   v: 1,
//   log: [{ id, film, date: "YYYY-MM-DD", rating: 0.5..5 in halves | null, liked: bool, review: string, at: ISO }],
//   watchlist: [filmId],                    newest first
//   lists: [{ id, name, films: [filmId] }],
//   services: { serviceId: bool },
// }
import { DEFAULT_SERVICES, byService } from "./services.js";

export const REVIEW_MAX = 1000;
export const empty = () => ({ v: 1, log: [], watchlist: [], lists: [], services: { ...DEFAULT_SERVICES } });

// Parse whatever localStorage held. Bad or missing parts fall back to empty; unknown fields are dropped.
export function load(raw) {
  const e = empty();
  if (!raw || typeof raw !== "object" || raw.v !== 1) return e;
  const log = Array.isArray(raw.log) ? raw.log.filter((x) => x && typeof x.film === "string" && isDate(x.date)) : [];
  return {
    v: 1,
    log: log.map((x) => ({ id: String(x.id ?? `${x.film}@${x.at ?? x.date}`), film: x.film, date: x.date, rating: isRating(x.rating) ? x.rating : null, liked: !!x.liked, review: String(x.review ?? "").slice(0, REVIEW_MAX), at: String(x.at ?? x.date) })),
    watchlist: Array.isArray(raw.watchlist) ? [...new Set(raw.watchlist.filter((x) => typeof x === "string"))] : [],
    lists: Array.isArray(raw.lists) ? raw.lists.filter((l) => l && l.id && l.name).map((l) => ({ id: String(l.id), name: String(l.name), films: [...new Set((l.films ?? []).filter((x) => typeof x === "string"))] })) : [],
    services: { ...e.services, ...Object.fromEntries(Object.entries(raw.services ?? {}).filter(([k, v]) => byService[k] && typeof v === "boolean")) },
  };
}

const isDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
export const isRating = (r) => typeof r === "number" && r >= 0.5 && r <= 5 && Number.isInteger(r * 2);

// Log a viewing. Throws on an invalid entry (the form shows the message). Logging takes the film off the watchlist.
export function logFilm(j, { film, date, rating = null, liked = false, review = "" }, now = new Date()) {
  if (typeof film !== "string" || !film) throw new Error("Pick a film to log");
  if (!isDate(date)) throw new Error("Pick the date you watched it");
  if (date > now.toISOString().slice(0, 10)) throw new Error("That date is in the future");
  if (rating !== null && !isRating(rating)) throw new Error("Ratings go from ½ to 5 stars in halves");
  const text = String(review).trim();
  if (text.length > REVIEW_MAX) throw new Error(`Keep the review under ${REVIEW_MAX} characters`);
  const at = now.toISOString();
  const entry = { id: `${film}@${at}`, film, date, rating, liked: !!liked, review: text, at };
  return { ...j, log: [...j.log, entry], watchlist: j.watchlist.filter((x) => x !== film) };
}

export const removeEntry = (j, entryId) => ({ ...j, log: j.log.filter((x) => x.id !== entryId) });

export function toggleWatchlist(j, film) {
  return j.watchlist.includes(film) ? { ...j, watchlist: j.watchlist.filter((x) => x !== film) } : { ...j, watchlist: [film, ...j.watchlist] };
}

export function createList(j, name, now = new Date()) {
  const n = String(name ?? "").trim();
  if (!n) throw new Error("Name the list");
  if (j.lists.some((l) => l.name.toLowerCase() === n.toLowerCase())) throw new Error("You already have a list with that name");
  return { ...j, lists: [...j.lists, { id: "l" + now.getTime().toString(36), name: n, films: [] }] };
}

export function toggleInList(j, listId, film) {
  return { ...j, lists: j.lists.map((l) => (l.id !== listId ? l : { ...l, films: l.films.includes(film) ? l.films.filter((x) => x !== film) : [...l.films, film] })) };
}

export const deleteList = (j, listId) => ({ ...j, lists: j.lists.filter((l) => l.id !== listId) });

export const setService = (j, id, on) => (byService[id] ? { ...j, services: { ...j.services, [id]: !!on } } : j);

// The diary: entries newest first (by watch date, then by when logged), grouped by month.
export function diary(j) {
  const rows = [...j.log].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  const months = [];
  for (const e of rows) {
    const key = e.date.slice(0, 7);
    if (months.at(-1)?.key !== key) months.push({ key, entries: [] });
    months.at(-1).entries.push(e);
  }
  return months;
}

// Your rating of a film: the latest rated entry's rating (a rewatch re-rates), else null.
export function ratingOf(j, film) {
  let best = null;
  for (const e of j.log) if (e.film === film && e.rating != null && (!best || e.date > best.date || (e.date === best.date && e.at > best.at))) best = e;
  return best?.rating ?? null;
}

export const lastLogged = (j, film) => j.log.filter((e) => e.film === film).reduce((d, e) => (e.date > d ? e.date : d), "");

export const stars = (r) => (r == null ? "" : "★".repeat(Math.floor(r)) + (r % 1 ? "½" : ""));
