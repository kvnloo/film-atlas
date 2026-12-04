#!/usr/bin/env node
// Headless proof on a live URL, with demo data only (a fresh browser, nothing of anyone's diary):
// at 390x844 and 1440x900, log one film, add one to the watchlist, open What to watch, switch Netflix off.
// Writes <out>/<viewport>-<step>.png and <out>/readback.json (HTTP statuses, picks before/after the toggle,
// 3 raw provider rows behind the picks: TMDB when the build has TMDB data, else Wikidata). Exits 1 when an acceptance check fails.
// Usage: node scripts/proof.mjs <url> <out-dir>
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const [url, out] = process.argv.slice(2);
if (!url || !out) { console.error("usage: node scripts/proof.mjs <url> <out-dir>"); process.exit(2); }
mkdirSync(out, { recursive: true });
const VIEWPORTS = [{ id: "phone", width: 390, height: 844, mobile: true }, { id: "desktop", width: 1440, height: 900, mobile: false }];
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); return ok; };
// What the deployed build was made from decides the bar: TMDB data must yield verified US streaming picks.
const data = await fetch(new URL("data/films.json", url)).then((r) => r.json());
const tmdbBuild = !!data.sources?.tmdb;
const films = new Map(data.items.map((t) => [t.id, t]));

const readPicks = (page) => page.$$eval(".fa-picks > li", (lis) => lis.map((li) => ({
  id: li.dataset.film, name: li.querySelector(".fa-open b")?.textContent, reason: li.querySelector(".why")?.textContent,
  services: li.dataset.services.split(" ").filter(Boolean),
  kinds: Object.fromEntries(li.dataset.kinds.split(" ").filter(Boolean).map((k) => k.split(":"))),
})));
const enabled = (page) => page.$$eval(".fa-svcs .chip.on", (bs) => bs.map((b) => b.dataset.svc));

async function run(browser, V) {
  const ctx = await browser.newContext({ viewport: { width: V.width, height: V.height }, deviceScaleFactor: V.mobile ? 2 : 1, isMobile: V.mobile, hasTouch: V.mobile });
  const page = await ctx.newPage();
  const errors = [], responses = {};
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", (r) => { const u = new URL(r.url()); if (u.origin === new URL(url).origin) responses[u.pathname] = r.status(); });
  const shot = (step) => page.screenshot({ path: `${out}/${V.id}-${step}.png` });
  const doc = await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__film?.byId?.size > 0, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await shot("1-atlas");
  const r = { viewport: `${V.width}x${V.height}`, http: { page: doc.status(), data: responses["/data/films.json"] ?? null }, films: await page.evaluate(() => window.__film.byId.size) };

  // Log one film: open Tonight, open the best-ranked pick that is on Netflix (so switching Netflix off later has
  // something to remove), tap Log, rate it 4½, like it, write a line, save.
  await page.click('.fa-nav [data-p="tonight"]');
  await page.waitForSelector(".fa-picks > li");
  const first = await page.$$eval(".fa-picks > li", (lis) => (lis.find((li) => li.dataset.services.split(" ").includes("netflix")) ?? lis[0]).dataset.film);
  await page.click(`.fa-picks > li[data-film="${first}"] .fa-open`);
  await page.waitForSelector(`.fa-card[data-film="${first}"] [data-fa="log"]`, { state: "visible" });
  await page.waitForTimeout(600);
  await shot("2-film-page");
  await page.click(`.fa-card[data-film="${first}"] [data-fa="log"]`);
  await page.waitForSelector("#fa-log");
  await page.$eval('#fa-log input[name="rating"]', (el) => { el.value = "4.5"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.check('#fa-log input[name="liked"]');
  await page.fill('#fa-log textarea[name="review"]', "Demo entry for the proof run.");
  await shot("3-log-form");
  await page.click('#fa-log button[type="submit"]');
  await page.waitForSelector(".fa-diary li");
  await shot("4-diary");
  r.logged = await page.evaluate(() => window.__film.journal.log.map((e) => ({ film: e.film, date: e.date, rating: e.rating, liked: e.liked, review: e.review })));
  check(r.logged.length === 1 && r.logged[0].film === first && r.logged[0].rating === 4.5 && r.logged[0].liked, `${V.id}: log entry`);

  // What to watch, now tuned by that log; add the second pick to the watchlist.
  await page.click('.fa-nav [data-p="tonight"]');
  await page.waitForSelector(".fa-picks > li");
  const second = await page.$eval(".fa-picks > li:nth-child(2)", (li) => li.dataset.film);
  await page.click(`.fa-picks > li[data-film="${second}"] [data-fa="watch"]`);
  await page.waitForSelector(`.fa-picks > li[data-film="${second}"] [data-fa="watch"].on`);
  r.watchlist = await page.evaluate(() => window.__film.journal.watchlist);
  check(r.watchlist.includes(second), `${V.id}: watchlist`);
  r.services_before = await enabled(page);
  r.picks_before = await readPicks(page);
  await shot("5-tonight");

  // Switch Netflix off.
  await page.click('.fa-svcs [data-svc="netflix"]');
  await page.waitForSelector('.fa-svcs [data-svc="netflix"]:not(.on)');
  r.services_after = await enabled(page);
  r.picks_after = await readPicks(page);
  await page.evaluate(() => document.getElementById("fa-body").scrollTo(0, 0));
  await shot("6-tonight-netflix-off");
  r.stored_services = await page.evaluate(() => JSON.parse(localStorage.getItem("film-atlas-journal")).services);

  // Settings (Kevin's toggle list) and the watchlist view.
  await page.click('.fa-nav [data-p="settings"]');
  await page.waitForSelector(".fa-switches");
  await shot("7-settings");
  await page.click('.fa-nav [data-p="watchlist"]');
  await page.waitForSelector(".fa-list li");
  await shot("8-watchlist");
  r.page_errors = errors;

  for (const [k, picks, svcs] of [["before", r.picks_before, r.services_before], ["after", r.picks_after, r.services_after]]) {
    check(picks.length >= 10, `${V.id}: ${picks.length} picks ${k}`);
    check(picks.every((p) => p.services.length && p.services.every((s) => svcs.includes(s))), `${V.id}: a pick ${k} is off the enabled services`);
    check(picks.every((p) => p.reason && p.reason.length > 10), `${V.id}: a pick ${k} has no reason`);
    check(picks.every((p) => Object.values(p.kinds).every((x) => x !== "rent")), `${V.id}: a rent-only offer among the picks ${k}`);
    // With TMDB data, the acceptance bar: every pick is US flatrate (or free) on an enabled service.
    if (tmdbBuild) check(picks.length >= 10 && picks.every((p) => Object.values(p.kinds).some((x) => x === "flatrate" || x === "free")), `${V.id}: a pick ${k} is not TMDB-verified US streaming`);
  }
  check(!r.services_after.includes("netflix") && r.stored_services.netflix === false, `${V.id}: netflix toggle persisted`);
  check(r.picks_after.every((p) => !p.services.includes("netflix")), `${V.id}: netflix still listed after toggle`);
  check(r.picks_before.some((p) => p.services.includes("netflix")), `${V.id}: no Netflix pick before the toggle`);
  check(JSON.stringify(r.picks_before.map((p) => p.id)) !== JSON.stringify(r.picks_after.map((p) => p.id)), `${V.id}: toggle did not change the picks`);
  check(r.http.page === 200 && r.http.data === 200, `${V.id}: HTTP ${JSON.stringify(r.http)}`);
  check(errors.length === 0, `${V.id}: page errors ${errors.join(" | ")}`);
  await ctx.close();
  return r;
}

// The raw rows behind three picks' offers, straight from the source API: TMDB when the build used it (needs
// TMDB_API_KEY in the environment; the key is never written out), else Wikidata.
async function tmdbRows(ids) {
  const KEY = process.env.TMDB_API_KEY, bearer = KEY?.startsWith("eyJ");
  if (!KEY) return { endpoint: "https://api.themoviedb.org/3/movie/{id}/watch/providers", status: null, rows: [], note: "TMDB_API_KEY not set" };
  const rows = []; let status = 200;
  for (const id of ids) {
    const tmdb = films.get(id)?.tmdb;
    const res = await fetch(`https://api.themoviedb.org/3/movie/${tmdb}/watch/providers${bearer ? "" : `?api_key=${encodeURIComponent(KEY)}`}`, { headers: bearer ? { authorization: `Bearer ${KEY}` } : {} });
    if (res.status !== 200) status = res.status;
    const body = await res.json();
    rows.push({ film: id, tmdb, US: body.results?.US ?? null });
  }
  return { endpoint: "https://api.themoviedb.org/3/movie/{id}/watch/providers", status, rows };
}

async function rawRows(ids) {
  const q = `SELECT ?f ?label ?netflix ?prime ?primeVideo ?hulu ?disney ?youtube WHERE { VALUES ?f { ${ids.map((i) => "wd:" + i).join(" ")} }
    ?f rdfs:label ?label FILTER(LANG(?label) = "en")
    OPTIONAL { ?f wdt:P1874 ?netflix } OPTIONAL { ?f wdt:P8055 ?prime } OPTIONAL { ?f wdt:P14440 ?primeVideo } OPTIONAL { ?f wdt:P6466 ?hulu }
    OPTIONAL { ?f wdt:P7595 ?disney } OPTIONAL { ?f wdt:P1651 ?youtube } }`;
  const res = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "user-agent": "film-atlas-proof/0.1 (https://github.com/kvnloo/film-atlas)", accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ query: q }) });
  return { endpoint: "https://query.wikidata.org/sparql", status: res.status, rows: (await res.json()).results.bindings };
}

const browser = await chromium.launch();
const runs = [];
for (const V of VIEWPORTS) runs.push(await run(browser, V));
await browser.close();
const ids = [...new Set(runs[0].picks_after.map((p) => p.id))].slice(0, 3);
const raw = tmdbBuild ? await tmdbRows(ids) : await rawRows(ids);
check(raw.status === 200 && raw.rows.length >= 3, `raw provider rows: ${raw.status} ${raw.rows.length}`);
const readback = {
  url, at: new Date().toISOString(), data_sources: data.sources,
  provider_source: tmdbBuild
    ? "TMDB watch providers, US (JustWatch data): flatrate and free count as streaming; rent and buy never enter the picks."
    : "Wikidata streaming catalogue ids only (no TMDB key yet): picks are 'listed, not verified streaming'; YouTube ids count as rentals and never enter the picks.",
  verified_picks: runs.map((r) => ({ viewport: r.viewport, before: r.picks_before.filter((p) => Object.values(p.kinds).some((x) => x === "flatrate" || x === "free")).length, after: r.picks_after.filter((p) => Object.values(p.kinds).some((x) => x === "flatrate" || x === "free")).length })),
  runs, raw_provider_rows: raw, failures, pass: failures.length === 0,
};
writeFileSync(`${out}/readback.json`, JSON.stringify(readback, null, 2) + "\n");
console.log(JSON.stringify({ pass: readback.pass, failures, picks: runs.map((r) => [r.viewport, r.picks_before.length, r.picks_after.length]) }));
process.exit(readback.pass ? 0 : 1);
