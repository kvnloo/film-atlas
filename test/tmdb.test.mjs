// TMDB watch providers (US, JustWatch data) decide what streams: flatrate and free count, rent/buy never do, and
// a film TMDB knows but no US service carries loses its catalogue listing. Fixture rows are the shape the API returns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { offersFromTmdb, mergeOffers, trimResponse } from "../app/lib/tmdb.js";
import { toItem } from "../scripts/build-data.mjs";

const P = (provider_id, provider_name) => ({ provider_id, provider_name, logo_path: "/x.jpg", display_priority: 1 });
// SYNTHETIC: shaped like GET /3/movie/{id}/watch/providers.
const RAW = {
  id: 603,
  results: {
    US: { link: "https://www.themoviedb.org/movie/603-the-matrix/watch?locale=US", flatrate: [P(8, "Netflix"), P(1899, "Max")], rent: [P(192, "YouTube"), P(2, "Apple TV")], buy: [P(9, "Amazon Video")] },
    GB: { link: "x", flatrate: [P(337, "Disney Plus")] },
  },
};

test("trimResponse keeps the US block and provider ids only", () => {
  const row = trimResponse(603, RAW);
  assert.equal(row.tmdb, "603");
  assert.deepEqual(Object.keys(row.US).sort(), ["buy", "flatrate", "link", "rent"]);
  assert.deepEqual(row.US.flatrate, [{ provider_id: 8, provider_name: "Netflix" }, { provider_id: 1899, provider_name: "Max" }]);
  assert.deepEqual(trimResponse(7, { id: 7, results: { GB: {} } }), { tmdb: "7", US: null });
});

test("flatrate is included, rent and buy are rentals, other regions are ignored", () => {
  const on = offersFromTmdb(trimResponse(603, RAW).US);
  assert.deepEqual(on.netflix.kind, "flatrate");
  assert.deepEqual(on.youtube.kind, "rent");
  assert.deepEqual(on.prime.kind, "rent"); // Amazon buy is not Prime Video included
  assert.equal(on.disney, undefined, "Disney+ is flatrate in GB only");
  assert.equal(on.netflix.href, RAW.results.US.link, "no deep link: TMDB's watch page");
});

test("free and ads count as free; flatrate beats rent on the same service", () => {
  const on = offersFromTmdb({ link: "l", ads: [P(192, "YouTube")], flatrate: [P(15, "Hulu")], rent: [P(15, "Hulu")] });
  assert.equal(on.youtube.kind, "free");
  assert.equal(on.hulu.kind, "flatrate");
});

test("TMDB overrides catalogue listings for the services it covers, keeping their deep links", () => {
  const listed = { netflix: { href: "https://www.netflix.com/title/80000001", kind: "listed" }, hulu: { href: "https://www.hulu.com/movie/x", kind: "listed" } };
  const on = mergeOffers(listed, trimResponse(603, RAW));
  assert.deepEqual(on.netflix, { href: "https://www.netflix.com/title/80000001", kind: "flatrate" });
  assert.equal(on.hulu, undefined, "TMDB says no US Hulu, so the listing goes");
  assert.deepEqual(mergeOffers(listed, null), listed, "no TMDB row: catalogue listing stands");
  assert.deepEqual(mergeOffers(listed, { tmdb: "1", US: null }), {}, "TMDB knows it, nobody in the US carries it");
});

test("build: a Wikidata row with a TMDB provider row becomes verified offers", () => {
  const r = { f: "Q83495", label: "The Matrix", released: "1999-03-31", tmdb: "603", P1874: "20557937", P1651: "abc" };
  const without = toItem(r);
  assert.equal(without.on.netflix, undefined, "DVD-era Netflix id does not count");
  assert.equal(without.on.youtube.kind, "rent", "a YouTube Movies id is a rental");
  const withRow = toItem(r, new Map([["603", trimResponse(603, RAW)]]));
  assert.equal(withRow.on.netflix.kind, "flatrate");
  assert.equal(withRow.on.youtube.kind, "rent");
  assert.equal(withRow.on.youtube.href, "https://www.youtube.com/watch?v=abc");
});
