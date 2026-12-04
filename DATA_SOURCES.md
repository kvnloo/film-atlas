# Data sources

## Films: Wikidata (CC0 1.0)

- Upstream: https://query.wikidata.org/sparql, fetched by `scripts/fetch-wikidata.mjs`.
- Snapshot date and row count: `data/raw/SNAPSHOT.json`. Raw rows: `data/raw/wikidata.jsonl`, one per film.
- Pool: films (P31 = Q11424) with a TMDB id and 30+ Wikipedia sitelinks, plus films with 12+ sitelinks that a
  streaming service lists, plus Netflix-listed films with 22+ sitelinks.
- Fields: English label, sitelinks (popularity), earliest release date (P577), runtime in minutes (P2047),
  genres (P136), directors (P57), Metacritic and Rotten Tomatoes scores (P444 by P447), TMDB id (P4947),
  IMDb id (P345), and the streaming catalogue ids below.
- `scripts/build-data.mjs` turns the raw rows into `app/data/films.json` deterministically. CI rebuilds it and
  fails when the output differs. Never hand-edit either file.

## Where a film streams

| service | Wikidata property | link |
|---|---|---|
| Netflix | P1874 Netflix ID | https://www.netflix.com/title/$1 |
| Prime Video | P8055 Amazon Prime Video ID, P14440 Prime Video ID | https://www.amazon.com/gp/video/detail/$1, https://www.primevideo.com/detail/$1 |
| Hulu | P6466 Hulu movie ID | https://www.hulu.com/movie/$1 |
| Disney+ | P7595 Disney+ movie ID | https://www.disneyplus.com/movies/wd/$1 |
| YouTube | P1651 YouTube video ID | https://www.youtube.com/watch?v=$1 |
| Plex | none: your own server | not connected in this build |

A statement counts only when it is not deprecated and not marked as a trailer (P3831 = Q622550).

Netflix: only streaming-era ids count (8 digits starting with 8, assigned since about 2014). Lower ids come from
Netflix's DVD catalogue. In the 2026-12-03 snapshot, 5,651 of 6,458 films had a Netflix id and 759 of them were
streaming-era. YouTube ids mostly point at YouTube Movies pages to rent or buy, so a Wikidata YouTube id is a
`rent` offer.

Counts per service in that snapshot: Netflix 759, Prime Video 352, Hulu 704, Disney+ 690 (all `listed`),
YouTube 1,430 (`rent`), Plex 0.

Limits: a catalogue id says the service lists or listed the title somewhere. It is not regional availability, it
can be stale, and it does not separate subscription from rental. So without TMDB data every such offer is
`listed`, and the app says "listed on <service>, not verified streaming".

## Where a film streams in the US: TMDB watch providers (JustWatch data)

- Upstream: `GET https://api.themoviedb.org/3/movie/{id}/watch/providers`, fetched by
  `scripts/fetch-tmdb-providers.mjs` for every film with a TMDB id. Needs `TMDB_API_KEY` in the environment (a v3
  key or a v4 read token). The key is never written to the repo, the bundle or the proof.
- Raw rows: `data/raw/tmdb-providers.jsonl`, US block only, trimmed to provider ids and names
  (`app/lib/tmdb.js` `trimResponse`). Snapshot date and counts: `data/raw/TMDB_SNAPSHOT.json`.
- `scripts/build-data.mjs` applies a row when it exists. TMDB then decides every service it covers (Netflix 8,
  Prime Video 9, Hulu 15, Disney+ 337, YouTube 192): `flatrate` = included, `free`/`ads` = free, `rent`/`buy` =
  rent. A catalogue listing TMDB does not confirm is dropped. Wikidata still supplies deep links; otherwise the link
  is TMDB's watch page for the film.
- Attribution, per TMDB's terms: Settings > Sources credits JustWatch and TMDB and says "This product uses the
  TMDB API but is not endorsed or certified by TMDB."

## What counts for "What to watch tonight"

| offer kind | source | in the picks? | label |
|---|---|---|---|
| `flatrate` | TMDB | yes, +0.12 ranking bonus as verified | (none) |
| `free` | TMDB free / ads | yes, +0.12 as verified | free |
| `listed` | Wikidata catalogue id | yes, no bonus | "listed on X, not verified streaming" |
| `rent` | TMDB rent/buy, Wikidata YouTube id | no: shown under "Rent elsewhere" | rent |

## Your data

Your diary, ratings, likes, watchlist, lists and services live in your browser's localStorage only. A Letterboxd
export you import is read in the browser and never uploaded. The proof screenshots in `proof/` use demo entries
made by `scripts/proof.mjs` in a fresh browser.
