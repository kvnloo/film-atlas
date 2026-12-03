// Import a Letterboxd export (Settings -> Import & Export -> Export your data): diary.csv, ratings.csv and
// watchlist.csv. Films match the atlas by title + year. Pure; the page reads the files and saves the result.
import { isRating } from "./journal.js";

// RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. Returns objects keyed by the header row.
export function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false;
  const s = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x !== ""));
  return head ? body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()]))) : [];
}

const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
export const titleKey = (name, year) => `${norm(name)}|${year ?? ""}`;

// kind: "diary" | "ratings" | "watchlist" (from the file name). Returns {journal, matched, unmatched: [label]}.
export function importLetterboxd(journal, kind, text, films) {
  const index = new Map();
  for (const f of films) { index.set(titleKey(f.name, f.m?.year), f.id); if (!index.has(titleKey(f.name, ""))) index.set(titleKey(f.name, ""), f.id); }
  const find = (r) => index.get(titleKey(r.Name, r.Year)) ?? index.get(titleKey(r.Name, +r.Year - 1)) ?? index.get(titleKey(r.Name, +r.Year + 1));
  let j = { ...journal, log: [...journal.log], watchlist: [...journal.watchlist] };
  let matched = 0; const unmatched = [];
  const have = new Set(j.log.map((e) => `${e.film}|${e.date}`));
  for (const r of parseCSV(text)) {
    const id = find(r);
    if (!id) { unmatched.push(`${r.Name} (${r.Year})`); continue; }
    matched++;
    if (kind === "watchlist") { if (!j.watchlist.includes(id)) j.watchlist.push(id); continue; }
    const date = (kind === "diary" ? r["Watched Date"] || r.Date : r.Date) || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || have.has(`${id}|${date}`)) continue;
    // ratings.csv repeats films already in the diary under another date; only add films the log lacks.
    if (kind === "ratings" && j.log.some((e) => e.film === id)) continue;
    const rating = r.Rating === "" ? null : +r.Rating;
    j.log.push({ id: `${id}@lb-${date}-${j.log.length}`, film: id, date, rating: isRating(rating) ? rating : null, liked: false, review: "", at: `${date}T00:00:00.000Z` });
    have.add(`${id}|${date}`);
  }
  return { journal: j, matched, unmatched };
}

export const kindOf = (fileName) => (/watchlist/i.test(fileName) ? "watchlist" : /ratings/i.test(fileName) ? "ratings" : /diary/i.test(fileName) ? "diary" : null);
