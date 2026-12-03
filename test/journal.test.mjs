// Logging, the diary, the watchlist, lists and the stored-journal parser: what a user sees after each action.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as J from "../app/lib/journal.js";
import { NOW } from "./fixtures.mjs";

test("logging a film adds a diary entry with date, half-star rating, like and review", () => {
  const j = J.logFilm(J.empty(), { film: "Q1", date: "2026-12-01", rating: 4.5, liked: true, review: "  Moody and tight.  " }, NOW);
  assert.equal(j.log.length, 1);
  const [e] = j.log;
  assert.deepEqual({ film: e.film, date: e.date, rating: e.rating, liked: e.liked, review: e.review }, { film: "Q1", date: "2026-12-01", rating: 4.5, liked: true, review: "Moody and tight." });
  assert.equal(J.ratingOf(j, "Q1"), 4.5);
  assert.equal(J.stars(4.5), "★★★★½");
});

test("logging rejects what the form must not save", () => {
  const e = J.empty();
  assert.throws(() => J.logFilm(e, { film: "Q1", date: "2026-12-01", rating: 4.25 }, NOW), /halves/);
  assert.throws(() => J.logFilm(e, { film: "Q1", date: "2026-12-01", rating: 0 }, NOW), /halves/);
  assert.throws(() => J.logFilm(e, { film: "Q1", date: "2026-12-01", rating: 5.5 }, NOW), /halves/);
  assert.throws(() => J.logFilm(e, { film: "Q1", date: "2026-12-09" }, NOW), /future/);
  assert.throws(() => J.logFilm(e, { film: "Q1", date: "yesterday" }, NOW), /date/);
  assert.throws(() => J.logFilm(e, { film: "", date: "2026-12-01" }, NOW), /film/);
  assert.throws(() => J.logFilm(e, { film: "Q1", date: "2026-12-01", review: "x".repeat(J.REVIEW_MAX + 1) }, NOW), /under/);
  // every half star from ½ to 5 is accepted, and no rating at all
  for (let r = 0.5; r <= 5; r += 0.5) assert.equal(J.logFilm(e, { film: "Q1", date: "2026-12-01", rating: r }, NOW).log[0].rating, r);
  assert.equal(J.logFilm(e, { film: "Q1", date: "2026-12-01" }, NOW).log[0].rating, null);
});

test("a rewatch re-rates: the latest rated viewing wins", () => {
  let j = J.logFilm(J.empty(), { film: "Q1", date: "2025-03-01", rating: 3 }, NOW);
  j = J.logFilm(j, { film: "Q1", date: "2026-11-20", rating: 5 }, NOW);
  j = J.logFilm(j, { film: "Q1", date: "2026-11-30" }, NOW); // unrated rewatch keeps the last rating
  assert.equal(J.ratingOf(j, "Q1"), 5);
  assert.equal(J.lastLogged(j, "Q1"), "2026-11-30");
});

test("the diary lists entries newest first, grouped by month", () => {
  let j = J.empty();
  j = J.logFilm(j, { film: "Q1", date: "2026-10-05" }, NOW);
  j = J.logFilm(j, { film: "Q2", date: "2026-11-20" }, NOW);
  j = J.logFilm(j, { film: "Q3", date: "2026-11-02" }, NOW);
  const months = J.diary(j);
  assert.deepEqual(months.map((m) => m.key), ["2026-11", "2026-10"]);
  assert.deepEqual(months[0].entries.map((e) => e.film), ["Q2", "Q3"]);
  const gone = J.removeEntry(j, months[0].entries[0].id);
  assert.deepEqual(J.diary(gone)[0].entries.map((e) => e.film), ["Q3"]);
});

test("the watchlist toggles, keeps newest first, and logging a film takes it off", () => {
  let j = J.toggleWatchlist(J.empty(), "Q1");
  j = J.toggleWatchlist(j, "Q2");
  assert.deepEqual(j.watchlist, ["Q2", "Q1"]);
  assert.deepEqual(J.toggleWatchlist(j, "Q2").watchlist, ["Q1"]);
  j = J.logFilm(j, { film: "Q1", date: "2026-12-01" }, NOW);
  assert.deepEqual(j.watchlist, ["Q2"]);
});

test("lists: create, add and remove films, refuse a duplicate name, delete", () => {
  let j = J.createList(J.empty(), "Rainy Sundays", NOW);
  const id = j.lists[0].id;
  assert.throws(() => J.createList(j, "rainy sundays", NOW), /already/);
  assert.throws(() => J.createList(j, "   ", NOW), /Name/);
  j = J.toggleInList(J.toggleInList(j, id, "Q1"), id, "Q3");
  assert.deepEqual(j.lists[0].films, ["Q1", "Q3"]);
  j = J.toggleInList(j, id, "Q1");
  assert.deepEqual(j.lists[0].films, ["Q3"]);
  assert.equal(J.deleteList(j, id).lists.length, 0);
});

test("services default to the TV's apps and persist through load()", () => {
  const e = J.empty();
  assert.deepEqual(Object.keys(e.services), ["netflix", "prime", "hulu", "disney", "youtube", "plex"]);
  assert.ok(Object.values(e.services).every(Boolean));
  const off = J.setService(e, "netflix", false);
  const back = J.load(JSON.parse(JSON.stringify(off)));
  assert.equal(back.services.netflix, false);
  assert.equal(back.services.hulu, true);
  assert.equal(J.setService(e, "not-a-service", false), e);
});

test("load() survives junk and drops invalid entries", () => {
  assert.deepEqual(J.load(null), J.empty());
  assert.deepEqual(J.load({ v: 2 }), J.empty());
  const j = J.load({ v: 1, log: [{ film: "Q1", date: "2026-01-02", rating: 7 }, { film: 3, date: "2026-01-02" }, { film: "Q2", date: "nope" }], watchlist: ["Q1", "Q1", 4], services: { netflix: false, evil: true } });
  assert.equal(j.log.length, 1);
  assert.equal(j.log[0].rating, null);
  assert.deepEqual(j.watchlist, ["Q1"]);
  assert.equal(j.services.netflix, false);
  assert.equal("evil" in j.services, false);
});
