# Film Atlas

Log the films you watch, keep a diary and a watchlist, and find what to watch tonight on the streaming services you
pay for. Every film sits on an explorable atlas built with [atlas-engine](https://github.com/kvnloo/atlas-engine).

Live: https://film-atlas-snowy.vercel.app (Settings: https://film-atlas-snowy.vercel.app/?p=settings)

Proof of the live site at each release: `proof/<sha>/` (screenshots at 390x844 and 1440x900 plus `readback.json`).

## What it does

- **Log a film** with the date you watched it, ½ to 5 stars in halves, a like (♥) and a short review. A rewatch
  re-rates the film.
- **Diary**: your logs, newest first, by month. **Watchlist**: films to see; logging one takes it off.
  **Lists**: named lists you add films to from their page.
- **Film pages**: year, runtime, directors, genres, critic scores, where it streams on your services, and your logs.
  The engine's Similar tab shows neighbours with the reason each one is close.
- **What to watch tonight**: films that stream on the services you switched on, ranked by how close they sit to
  the films you rated 3½+ or liked. Each pick states its reason ("Because you gave ★★★★½ to Heat: also directed by
  Michael Mann · shares crime + thriller").
- **Settings**: your services (Netflix, Prime Video, Hulu, Disney+, YouTube, Plex) as switches, a Letterboxd CSV
  import (diary.csv, ratings.csv, watchlist.csv), a JSON backup and a wipe.

Your journal stays in your browser's localStorage. Nothing is sent anywhere.

## The atlas

One meaning per channel:

| channel | meaning |
|---|---|
| ring 1 and hue | genre family (Horror, Sci-fi & Fantasy, Crime & Thriller, …) |
| ring 2 | decade |
| ring 3 | director (directors with one film in that family and decade share an "Other directors" wedge) |
| ramp (Your rating lens) | your stars, low to high |
| motion | a film you logged in the last 14 days pulses |

Lenses re-sort the atlas by your rating, critics, runtime, decade, and "Available tonight" (grouped by service).

Hue is ring 1 because the engine ties hue to ring 1. Decade-first browsing is the Decade lens.

## Data

A bundled snapshot of about 7,000 films from [Wikidata](https://www.wikidata.org/) (CC0). See
[DATA_SOURCES.md](DATA_SOURCES.md) for the query, the fields and the limits. The services a film streams on come
from Wikidata's streaming catalogue ids. They say a service has a page for the title. They do not prove it streams
in the US today. Netflix counts only streaming-era ids, and YouTube films are marked as rentals. The TMDB watch-provider path (US flatrate, JustWatch data) is wired in `app/lib/services.js` by
provider id but needs an API key, which this build does not have.

Plex is your own library. With no Plex server connected, the Plex switch says "not connected" and adds no films.

## Develop

```sh
npm test                 # unit tests: logging, diary, watchlist, lists, provider filter, ranking reasons, data contract
npm run data             # refetch the Wikidata snapshot (network, ~3 min) and rebuild app/data/films.json
npm run build            # rebuild films.json and bundle the static site into dist/
npm run serve            # serve dist/ on http://127.0.0.1:8810
npm run proof -- <url> proof/<sha>   # headless proof on a live URL (needs `npm i` for Playwright)
```

`vendor/atlas-engine` is a copy of the engine at the commit in `vendor/atlas-engine/VENDOR.json`, made by
`npm run vendor`. Change the engine upstream, then re-vendor. `app/engine` links to it so the page and the tests
import the same files the bundle ships.

## License

GPL-3.0-only. Not affiliated with Letterboxd, TMDB, JustWatch or any streaming service.
