// The Letterboxd importer, the snapshot builder, and the shipped snapshot against the engine's adapter contract.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateAdapter, validateItems } from "../vendor/atlas-engine/src/core/adapter.js";
import { makeAdapter } from "../app/adapter.js";
import { parseCSV, importLetterboxd, kindOf } from "../app/lib/letterboxd.js";
import { buildItems, toItem } from "../scripts/build-data.mjs";
import * as J from "../app/lib/journal.js";
import { SERVICES, KINDS } from "../app/lib/services.js";
import { FILMS } from "./fixtures.mjs";

test("CSV parser handles quotes, commas and newlines inside fields", () => {
  const rows = parseCSV('\uFEFFDate,Name,Year,Review\r\n2026-01-02,"Night Harbor, Redux",1994,"said ""wow""\nthen left"\r\n');
  assert.deepEqual(rows, [{ Date: "2026-01-02", Name: "Night Harbor, Redux", Year: "1994", Review: 'said "wow"\nthen left' }]);
});

test("Letterboxd diary, ratings and watchlist import by title and year", () => {
  const diary = "Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-02-01,Night Harbor,1994,x,4.5,,,2026-01-30\n2026-02-02,Unknown Film,2001,x,3,,,2026-02-02\n";
  const ratings = "Date,Name,Year,Letterboxd URI,Rating\n2026-02-05,Night Harbor,1994,x,4\n2026-02-06,Glass Orbit,2015,x,3.5\n";
  const watch = "Date,Name,Year,Letterboxd URI\n2026-02-07,Quiet Field,1962,x\n";
  let r = importLetterboxd(J.empty(), kindOf("diary.csv"), diary, FILMS);
  assert.equal(r.matched, 1);
  assert.deepEqual(r.unmatched, ["Unknown Film (2001)"]);
  assert.deepEqual(r.journal.log.map((e) => [e.film, e.date, e.rating]), [["Q1", "2026-01-30", 4.5]]);
  r = importLetterboxd(r.journal, kindOf("ratings.csv"), ratings, FILMS);
  // Night Harbor is already in the diary; Glass Orbit matches a year off (release-year drift)
  assert.deepEqual(r.journal.log.map((e) => [e.film, e.rating]), [["Q1", 4.5], ["Q3", 3.5]]);
  r = importLetterboxd(r.journal, kindOf("watchlist.csv"), watch, FILMS);
  assert.deepEqual(r.journal.watchlist, ["Q5"]);
  // importing the same diary twice adds nothing
  assert.equal(importLetterboxd(r.journal, "diary", diary, FILMS).journal.log.length, 2);
  assert.equal(kindOf("reviews.csv"), null);
});

test("snapshot builder: genre family, decade, director rings and service links from catalogue ids", () => {
  const row = { f: "Q42", label: "Glass Orbit", sl: "80", released: "2014-05-01T00:00:00Z", minutes: "118", genres: "science fiction film|drama film", directors: "Q9=Bo Renn", scores: "Q150248=81/100", P1874: "80202020", tmdb: "123" };
  const t = toItem(row);
  assert.deepEqual(t.path, [["scifi", "Sci-fi & Fantasy"], ["d2010", "2010s"], ["Q9", "Bo Renn"]]);
  assert.deepEqual(t.m, { year: 2014, runtime: 118, critic: 81, pop: 80 });
  // without a TMDB row, a catalogue id is a listing, not verified streaming
  assert.deepEqual(t.on.netflix, { href: "https://www.netflix.com/title/80202020", kind: "listed" });
  // a DVD-era Netflix id does not mean it streams
  assert.equal(toItem({ ...row, P1874: "60031236" }).on.netflix, undefined);
  assert.deepEqual(t.genres, ["drama", "science fiction"]);
  // a director with one film in that family and decade folds into "Other directors"
  assert.deepEqual(buildItems([row])[0].path[2], ["other", "Other directors"]);
  assert.equal(toItem({ f: "Q1", label: "No date" }), null);
});

const snap = JSON.parse(readFileSync(new URL("../app/data/films.json", import.meta.url)));

test("the shipped snapshot fits the engine's adapter contract", () => {
  const A = makeAdapter({ journal: () => J.empty(), card: () => "" });
  assert.deepEqual(validateAdapter(A), []);
  assert.deepEqual(validateItems(snap.items, A), []);
  assert.ok(snap.items.length >= 3000, `${snap.items.length} films`);
});

test("the snapshot lists films on every catalogue service, with links and a known offer kind", () => {
  for (const s of SERVICES.filter((x) => !x.connect)) {
    const on = snap.items.filter((t) => t.on[s.id]);
    assert.ok(on.length >= 10, `${s.name}: ${on.length}`);
    assert.ok(on.every((t) => t.on[s.id].href.startsWith("https://") && t.on[s.id].kind in KINDS));
  }
});

test("without TMDB data, no film claims verified streaming", () => {
  if (snap.sources.tmdb) return; // with TMDB, verified offers are the point
  assert.ok(snap.items.every((t) => Object.values(t.on).every((o) => o.kind === "listed" || o.kind === "rent")));
});
