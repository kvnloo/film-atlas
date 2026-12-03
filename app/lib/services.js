// Streaming services: the registry, the default set, and "which films can I stream tonight". Pure.
//
// Kevin's default set is the apps on his TV home screen (Netflix, Prime Video, Hulu, Disney+, YouTube, Plex). He
// edits it in Settings; the choice persists in this browser only.
//
// A film's `on` map says where it streams: {serviceId: link to the title}. The bundled snapshot fills it from
// Wikidata's catalogue-id properties (`wikidata`: property -> its formatter URL), which record that a service lists
// the title, not that it streams in the US today. The TMDB path (`tmdb`: US watch-provider id, flatrate) replaces
// it when a TMDB key is configured.
//
// `ids` keeps only catalogue ids that mean "streams now": Netflix ids below 80,000,000 come from its DVD catalogue
// (measured 12-03: 4,892 of 5,651 films in the snapshot), so only streaming-era ids (8 digits, starting with 8)
// count. `note` is what Settings says about the service.
export const SERVICES = [
  { id: "netflix", name: "Netflix", wikidata: { P1874: "https://www.netflix.com/title/$1" }, ids: /^8\d{7}$/, tmdb: 8, note: "Films with a streaming-era Netflix id" },
  { id: "prime", name: "Prime Video", wikidata: { P8055: "https://www.amazon.com/gp/video/detail/$1", P14440: "https://www.primevideo.com/detail/$1" }, tmdb: 9, note: "Films with a Prime Video page; some are rent or buy" },
  { id: "hulu", name: "Hulu", wikidata: { P6466: "https://www.hulu.com/movie/$1" }, tmdb: 15, note: "Films with a Hulu page" },
  { id: "disney", name: "Disney+", wikidata: { P7595: "https://www.disneyplus.com/movies/wd/$1" }, tmdb: 337, note: "Films with a Disney+ page" },
  { id: "youtube", name: "YouTube", wikidata: { P1651: "https://www.youtube.com/watch?v=$1" }, tmdb: 192, rent: true, note: "Films on YouTube: most are rent or buy, a few are free" },
  // Plex is Kevin's own library: films come from his server, not from a catalogue. With no server connected it
  // lists nothing, and Settings says so.
  { id: "plex", name: "Plex", wikidata: {}, tmdb: null, connect: true },
];
export const byService = Object.fromEntries(SERVICES.map((s) => [s.id, s]));

export const DEFAULT_SERVICES = Object.fromEntries(SERVICES.map((s) => [s.id, true]));

// The enabled service ids, in registry order. Unknown ids in a stored map are ignored.
export const enabledIds = (services) => SERVICES.filter((s) => services?.[s.id]).map((s) => s.id);

// Where this film streams among the enabled services: [{id, name, href, rent}] in registry order. `rent`: the
// service mostly rents or sells films rather than including them in a subscription.
export function streamsOn(film, services) {
  return enabledIds(services).filter((id) => film.on?.[id]).map((id) => ({ id, name: byService[id].name, href: film.on[id], rent: !!byService[id].rent }));
}

export const available = (films, services) => films.filter((f) => streamsOn(f, services).length > 0);
