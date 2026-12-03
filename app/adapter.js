// Film Atlas on atlas-engine: films filed genre family -> decade -> director. One meaning per channel: hue is the
// genre family (ring 1), the "Your rating" lens is a ramp of your stars, and motion is a film you logged lately.
// `live` gives the adapter the journal as it changes (lenses, pins and the card read it on every render).
import { RAMPS, ramp } from "./engine/src/core/color.js";
import { FAMILIES } from "./lib/families.js";
import { SERVICES, streamsOn } from "./lib/services.js";
import { SCORERS } from "./lib/taste.js";
import { ratingOf, lastLogged, stars } from "./lib/journal.js";

const RATING_BANDS = [["r5", "5★", 1], ["r4", "4–4½★", 0.75], ["r3", "3–3½★", 0.5], ["r2", "2–2½★", 0.25], ["r1", "½–1½★", 0]];
const ratingBand = (r) => (r == null ? null : r >= 5 ? "r5" : r >= 4 ? "r4" : r >= 3 ? "r3" : r >= 2 ? "r2" : "r1");
const DECADES = Array.from({ length: 14 }, (_, i) => 1900 + i * 10);
const DAY = 86400000;

export function makeAdapter(live) {
  const J = () => live.journal();
  return {
    id: "film-atlas", title: "Film Atlas", noun: ["film", "films"], caps: false, media: false, pretty: "film",
    data: live.data ?? "data/films.json",
    searchPlaceholder: "Search a film, director, genre…",
    motionLabel: "Films you logged lately pulse",
    levels: ["Genre", "Decade", "Director", "Film"],
    groups: FAMILIES.map(({ re, ...G }) => G),
    radius: (t) => t.m.year,
    lenses: [
      { id: "path", name: "Genre", legend: "genre family · decade · director" },
      { id: "mine", name: "Your rating", legend: "your stars, low ↔ high", none: "Not rated yet",
        groups: RATING_BANDS.map(([id, name, x]) => { const c = ramp(RAMPS.coolWarm, x); return { id, name, color: c, night: c, ask: name }; }),
        of: (t) => ratingBand(ratingOf(J(), t.id)) },
      { id: "critic", name: "Critics", legend: "Metacritic, else Rotten Tomatoes", key: "critic", bands: ["Panned", "Mixed", "Good", "Great", "Acclaimed"], stops: RAMPS.coolWarm, color: true, none: "No critic score" },
      { id: "runtime", name: "Runtime", legend: "short ↔ long", key: "runtime", bands: ["Short", "Brisk", "Standard", "Long", "Epic"], stops: RAMPS.darkLight, color: true, none: "Runtime unknown" },
      { id: "decade", name: "Decade", legend: "when it came out",
        groups: DECADES.map((d, i) => { const c = ramp(RAMPS.darkLight, i / (DECADES.length - 1)); return { id: `d${d}`, name: `${d}s`, color: c, night: c, ask: `${d}s` }; }),
        of: (t) => t.path[1][0] },
      { id: "tonight", name: "Available tonight", legend: "on your services", none: "Not on your services",
        groups: SERVICES.map((s, i) => ({ id: s.id, name: s.name, color: `hsl(${(i * 61 + 190) % 360},55%,48%)`, night: `hsl(${(i * 61 + 190) % 360},65%,64%)`, ask: s.name })),
        of: (t) => streamsOn(t, J().services)[0]?.id ?? null },
    ],
    meters: [
      { key: "year", label: "Year", lo: "older", hi: "newer", stops: RAMPS.darkLight, fmt: (t) => String(t.m.year) },
      { key: "runtime", label: "Runtime", lo: "shorter", hi: "longer", stops: RAMPS.darkLight, fmt: (t) => (t.m.runtime ? `${t.m.runtime} min` : "unknown") },
      { key: "critic", label: "Critics", lo: "panned", hi: "acclaimed", stops: RAMPS.coolWarm, fmt: (t) => (t.m.critic != null ? `${t.m.critic}/100` : "no score") },
    ],
    scorers: SCORERS,
    hay: (t) => ({ title: t.name, author: t.directors.map((d) => d.name).join(" "), meta: `${t.genres.join(" ")} ${t.path[1][1]} ${t.m.year}`, desc: t.text }),
    browse: [
      { id: "director", name: "Directors", key: (t) => t.directors[0]?.name ?? "Unknown" },
      { id: "decade", name: "Decades", key: (t) => t.path[1][1] },
      { id: "genre", name: "Genres", key: (t) => t.genres[0] ?? "uncategorised" },
    ],
    pins: [
      { id: "tonight", label: "▶ Tonight", test: (t) => streamsOn(t, J().services).length > 0 },
      { id: "watchlist", label: "Watchlist", test: (t) => J().watchlist.includes(t.id) },
      { id: "logged", label: "Logged", test: (t) => J().log.some((e) => e.film === t.id) },
    ],
    picks: { label: "♥ Liked", title: "Only films you liked", add: "♥ Like", on: "♥ Liked" },
    activity: (t) => { const d = lastLogged(J(), t.id); if (!d) return 0; const age = (Date.now() - Date.parse(d)) / DAY; return age < 14 ? 1 - age / 14 : 0; },
    tabs: ["track", "similar", "library"], views: { track: "Film", similar: "Similar", library: "Browse" },
    card: (t, { esc }) => live.card(t, esc),
    rowSub: (t) => { const r = ratingOf(J(), t.id); return `${t.sub}${r != null ? ` · ${stars(r)}` : ""}`; },
    playerSub: (t) => t.sub,
    playerMeta: (t) => [t.path[0][1], t.path[1][1]],
    sources: { wikidata: "Wikidata" },
  };
}
