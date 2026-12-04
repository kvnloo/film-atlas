// Streaming services: the registry, the default set, and "which films can I stream tonight". Pure.
//
// Kevin's default set is the apps on his TV home screen (Netflix, Prime Video, Hulu, Disney+, YouTube, Plex). He
// edits it in Settings; the choice persists in this browser only.
//
// A film's `on` map says where it can be watched: {serviceId: {href, kind}}. `kind` is one of KINDS:
//   flatrate  TMDB (JustWatch data) says it is included in the US subscription today.
//   free      TMDB says it streams free or with ads in the US (YouTube's free films).
//   listed    a Wikidata catalogue id says the service has a page for it; not verified as US streaming.
//   rent      rent or buy only (TMDB rent/buy, or a YouTube Movies id from Wikidata).
// When a film has a TMDB provider row, TMDB decides every service it covers (`tmdb`: US provider id) and Wikidata
// only supplies deep links. Films without a row fall back to Wikidata (`wikidata`: property -> formatter URL).
// `ids` keeps only catalogue ids that mean "streams now": Netflix ids below 80,000,000 come from its DVD catalogue
// (measured 12-03: 4,892 of 5,651 films in the snapshot), so only streaming-era ids (8 digits, starting with 8)
// count.
export const KINDS = {
  flatrate: { stream: true, verified: true, label: "" },
  free: { stream: true, verified: true, label: "free" },
  listed: { stream: true, verified: false, label: "listed" },
  rent: { stream: false, verified: false, label: "rent" },
};

export const SERVICES = [
  { id: "netflix", name: "Netflix", wikidata: { P1874: "https://www.netflix.com/title/$1" }, ids: /^8\d{7}$/, tmdb: 8 },
  { id: "prime", name: "Prime Video", wikidata: { P8055: "https://www.amazon.com/gp/video/detail/$1", P14440: "https://www.primevideo.com/detail/$1" }, tmdb: 9 },
  { id: "hulu", name: "Hulu", wikidata: { P6466: "https://www.hulu.com/movie/$1" }, tmdb: 15 },
  { id: "disney", name: "Disney+", wikidata: { P7595: "https://www.disneyplus.com/movies/wd/$1" }, tmdb: 337 },
  // YouTube Movies ids are mostly rent or buy pages, so a Wikidata YouTube id never counts as streaming.
  { id: "youtube", name: "YouTube", wikidata: { P1651: "https://www.youtube.com/watch?v=$1" }, wikidataKind: "rent", tmdb: 192 },
  // Plex is Kevin's own library: films come from his server, not from a catalogue. With no server connected it
  // lists nothing, and Settings says so.
  { id: "plex", name: "Plex", wikidata: {}, tmdb: null, connect: true },
];
export const byService = Object.fromEntries(SERVICES.map((s) => [s.id, s]));

export const DEFAULT_SERVICES = Object.fromEntries(SERVICES.map((s) => [s.id, true]));

// The enabled service ids, in registry order. Unknown ids in a stored map are ignored.
export const enabledIds = (services) => SERVICES.filter((s) => services?.[s.id]).map((s) => s.id);

// Every offer for this film among the enabled services: [{id, name, href, kind}] in registry order.
export const offersOn = (film, services) =>
  enabledIds(services).filter((id) => film.on?.[id]).map((id) => ({ id, name: byService[id].name, ...film.on[id] }));

// What you can press play on with what you pay for: subscription, free, or listed (unverified) offers.
export const streamsOn = (film, services) => offersOn(film, services).filter((o) => KINDS[o.kind].stream);
// Rent or buy only, on an enabled service. Never a Tonight pick.
export const rentsOn = (film, services) => offersOn(film, services).filter((o) => !KINDS[o.kind].stream);

export const available = (films, services) => films.filter((f) => streamsOn(f, services).length > 0);

// Per service, how many films carry each kind of offer: {flatrate, free, listed, rent}.
export function serviceCounts(films, id) {
  const n = { flatrate: 0, free: 0, listed: 0, rent: 0 };
  for (const f of films) if (f.on?.[id]) n[f.on[id].kind]++;
  return n;
}
