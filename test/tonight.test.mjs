// What to watch tonight: only films on the services you switched on, ranked by your taste, each with its reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { neighbours } from "../vendor/atlas-engine/src/core/similar.js";
import * as J from "../app/lib/journal.js";
import { streamsOn, rentsOn, available, SERVICES } from "../app/lib/services.js";
import { tonight } from "../app/lib/taste.js";
import { FILMS, NOW } from "./fixtures.mjs";

const rank = (journal, liked = new Set()) => tonight({ films: FILMS, journal, liked, neighbours, k: 24 });
const pick = (journal, liked) => rank(journal, liked).picks;

test("provider filter: a film counts only on services that are switched on", () => {
  const f = FILMS.find((x) => x.id === "Q6");
  const on = J.empty().services;
  assert.deepEqual(streamsOn(f, on).map((s) => s.id), ["netflix", "disney"]);
  assert.deepEqual(streamsOn(f, { ...on, netflix: false }).map((s) => s.id), ["disney"]);
  assert.deepEqual(streamsOn(f, { ...on, netflix: false, disney: false }), []);
  assert.equal(streamsOn(f, on)[0].href, "https://www.netflix.com/title/6");
  assert.deepEqual(available(FILMS, { netflix: true }).map((x) => x.id), ["Q1", "Q3", "Q6"]);
});

test("Plex lists nothing until a server is connected", () => {
  const plex = SERVICES.find((s) => s.id === "plex");
  assert.equal(plex.connect, true);
  assert.deepEqual(available(FILMS, { plex: true }), []);
});

test("every pick streams on an enabled service and was not logged", () => {
  const j = J.logFilm(J.empty(), { film: "Q1", date: "2026-11-30", rating: 5 }, NOW);
  const picks = pick(j);
  assert.ok(picks.length > 0);
  for (const p of picks) {
    assert.notEqual(p.film.id, "Q1");
    assert.ok(p.streams.length > 0);
    assert.ok(p.streams.every((s) => j.services[s.id]));
  }
  assert.ok(!picks.some((p) => p.film.id === "Q5"), "Q5 streams nowhere");
});

test("taste ranks the same director and genre first and says why", () => {
  const j = J.logFilm(J.empty(), { film: "Q1", date: "2026-11-30", rating: 5 }, NOW);
  const [top] = pick(j);
  assert.equal(top.film.id, "Q2");
  assert.equal(top.seed, "Q1");
  assert.match(top.reason, /^Because you gave ★★★★★ to Night Harbor: /);
  assert.match(top.reason, /also directed by Ada Vale/);
});

test("a liked film with no rating seeds picks too, and the reason says liked", () => {
  const j = J.logFilm(J.empty(), { film: "Q3", date: "2026-11-30", liked: true }, NOW);
  const [top] = pick(j, new Set(["Q3"]));
  assert.equal(top.film.id, "Q4");
  assert.match(top.reason, /^Because you liked Glass Orbit/);
});

test("switching a service off removes its films from tonight", () => {
  const j = J.logFilm(J.empty(), { film: "Q1", date: "2026-11-30", rating: 5 }, NOW);
  const before = pick(j).map((p) => p.film.id);
  const after = pick(J.setService(j, "netflix", false));
  assert.ok(before.includes("Q3"));
  assert.ok(!after.some((p) => p.film.id === "Q3"), "Q3 is Netflix-only");
  assert.ok(after.some((p) => p.film.id === "Q6"), "Q6 is also on Disney+");
  assert.ok(after.every((p) => !p.streams.some((s) => s.id === "netflix")));
});

test("rent-or-buy films never enter the picks; they rank separately and say so", () => {
  const r = rank(J.empty());
  assert.ok(!r.picks.some((p) => p.film.id === "Q7"), "Q7 is YouTube rent only");
  assert.deepEqual(r.rentals.map((p) => p.film.id), ["Q7"]);
  assert.match(r.rentals[0].reason, / · rent or buy on YouTube$/);
  assert.deepEqual(rentsOn(FILMS.find((f) => f.id === "Q7"), J.empty().services).map((s) => s.kind), ["rent"]);
  assert.ok(r.picks.every((p) => p.streams.every((s) => s.kind !== "rent")));
});

test("a verified subscription pick outranks a catalogue listing, and a listing says it is not verified", () => {
  // Same director and genre as Q2 (verified Hulu) for Q1; Q1 is only listed on Netflix.
  const j = J.logFilm(J.empty(), { film: "Q6", date: "2026-11-30", rating: 5 }, NOW);
  const picks = pick(j);
  const q2 = picks.find((p) => p.film.id === "Q2"), q1 = picks.find((p) => p.film.id === "Q1");
  assert.doesNotMatch(q2.reason, /not verified/);
  assert.match(q1.reason, / · listed on Netflix, not verified streaming$/);
  assert.ok(q2.score - q1.score > 0.1, "verified bonus applied");
});

test("watchlist films get a nudge and the reason says so", () => {
  let j = J.logFilm(J.empty(), { film: "Q1", date: "2026-11-30", rating: 5 }, NOW);
  j = J.toggleWatchlist(j, "Q2");
  const p = pick(j).find((x) => x.film.id === "Q2");
  assert.match(p.reason, /on your watchlist$/);
});

test("with nothing logged, picks rank by critics and say so", () => {
  const picks = pick(J.empty());
  assert.equal(picks[0].film.id, "Q3"); // critic 91, the best streamable
  assert.match(picks[0].reason, /^No logs yet: critics score it 91\/100/);
});

test("low ratings do not seed picks", () => {
  const j = J.logFilm(J.empty(), { film: "Q1", date: "2026-11-30", rating: 1.5 }, NOW);
  assert.ok(pick(j).every((p) => p.seed === null));
});
