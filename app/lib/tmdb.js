// TMDB watch providers (JustWatch data) -> a film's offers. Pure; scripts/fetch-tmdb-providers.mjs fetches the
// rows, scripts/build-data.mjs applies them, the tests feed it fixtures.
//
// A raw row is `/movie/{id}/watch/providers` trimmed to the US: {tmdb, US: {link, flatrate?, free?, ads?, rent?,
// buy?} | null}, each list [{provider_id, provider_name}]. US null means TMDB knows the film and no US provider
// carries it.
import { SERVICES } from "./services.js";

// Strongest kind first: if a service both includes a film and rents it, it is included.
const ORDER = [["flatrate", "flatrate"], ["free", "free"], ["ads", "free"], ["rent", "rent"], ["buy", "rent"]];

// US block -> {serviceId: {href, kind}} for every service TMDB covers. The href is the Wikidata deep link when the
// film has one for that service, else TMDB's watch page for the film (which credits JustWatch).
export function offersFromTmdb(us, wikidataOn = {}) {
  const on = {};
  if (!us) return on;
  for (const s of SERVICES) {
    if (s.tmdb == null) continue;
    const hit = ORDER.find(([list]) => (us[list] ?? []).some((p) => p.provider_id === s.tmdb));
    if (hit) on[s.id] = { href: wikidataOn[s.id]?.href ?? us.link, kind: hit[1] };
  }
  return on;
}

// The film's offers once TMDB has spoken: TMDB decides the services it covers; services it does not cover (Plex)
// keep whatever the catalogue said.
export function mergeOffers(wikidataOn, row) {
  if (!row) return wikidataOn;
  const keep = Object.fromEntries(Object.entries(wikidataOn).filter(([id]) => SERVICES.find((s) => s.id === id)?.tmdb == null));
  return { ...keep, ...offersFromTmdb(row.US, wikidataOn) };
}

// A raw API response -> the row we store: US only, and only the fields the build reads.
export function trimResponse(tmdb, res) {
  const us = res?.results?.US;
  if (!us) return { tmdb: String(tmdb), US: null };
  const out = { link: us.link ?? `https://www.themoviedb.org/movie/${tmdb}/watch?locale=US` };
  for (const [list] of ORDER) if (us[list]?.length) out[list] = us[list].map((p) => ({ provider_id: p.provider_id, provider_name: p.provider_name }));
  return { tmdb: String(tmdb), US: out };
}
