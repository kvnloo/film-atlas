// Film Atlas page: the engine's atlas plus the journal panel (Tonight, Diary, Watchlist, Lists, Settings, Log).
// The journal lives in localStorage ("film-atlas-journal"); likes are the engine's picks ("film-atlas-picks").
// The panel's view is in the query string (?p=tonight, ?p=log&f=Q123) so the engine keeps the hash.
import { createAtlasApp } from "./engine/src/app/app.js";
import { neighbours } from "./engine/src/core/similar.js";
import { esc, toast } from "./engine/src/ui/dom.js";
import { makeAdapter } from "./adapter.js";
import * as J from "./lib/journal.js";
import { SERVICES, KINDS, offersOn, serviceCounts } from "./lib/services.js";
import { tonight } from "./lib/taste.js";
import { importLetterboxd, kindOf } from "./lib/letterboxd.js";

const KEY = "film-atlas-journal", PICKS_KEY = "film-atlas-picks";
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let journal = J.load(read(KEY)), api = null, films = [], byId = new Map(), meta = { built: "", sources: {} };
const liked = () => api?.state.picks ?? new Set(read(PICKS_KEY) ?? []);
const today = () => new Date().toISOString().slice(0, 10);
const VIEWS = { tonight: "What to watch tonight", diary: "Diary", watchlist: "Watchlist", lists: "Lists", settings: "Settings", log: "Log a film" };

function save(next) {
  journal = next;
  localStorage.setItem(KEY, JSON.stringify(journal));
  api?.run({ fly: false, scroll: false });
  render();
}

function setLike(id, on) {
  const P = liked(); if (P.has(id) === on) return;
  on ? P.add(id) : P.delete(id);
  localStorage.setItem(PICKS_KEY, JSON.stringify([...P]));
}

// ---- markup ----------------------------------------------------------------------------------------------------
const badge = (s) => `<a class="svc svc-${s.id} k-${s.kind}" href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.name)}${KINDS[s.kind].label ? ` · ${KINDS[s.kind].label}` : ""} ↗</a>`;
const pickRow = (p) => `<li data-film="${esc(p.film.id)}" data-services="${p.streams.map((s) => s.id).join(" ")}" data-kinds="${p.streams.map((s) => `${s.id}:${s.kind}`).join(" ")}">${title(p.film)}<p class="why">${esc(p.reason)}</p><p class="fa-on">${p.streams.map(badge).join("")}</p>${watchBtn(p.film.id)}</li>`;
const title = (f) => `<button class="fa-open" data-open="${esc(f.id)}"><b>${esc(f.name)}</b><small>${esc(f.sub)}</small></button>`;
const watchBtn = (id) => { const on = journal.watchlist.includes(id); return `<button class="fa-btn${on ? " on" : ""}" data-fa="watch" data-id="${esc(id)}" aria-pressed="${on}">${on ? "✓ Watchlist" : "+ Watchlist"}</button>`; };

function filmCard(t) {
  const r = J.ratingOf(journal, t.id), entries = journal.log.filter((e) => e.film === t.id).sort((a, b) => b.date.localeCompare(a.date));
  const streams = offersOn(t, journal.services);
  const elsewhere = SERVICES.filter((s) => t.on?.[s.id] && !journal.services[s.id]).map((s) => s.name);
  const facts = [t.m.year, t.m.runtime && `${t.m.runtime} min`, t.critics?.mc != null && `Metacritic ${t.critics.mc}`, t.critics?.rt != null && `Rotten Tomatoes ${t.critics.rt}%`].filter(Boolean);
  const inLists = journal.lists.filter((l) => l.films.includes(t.id));
  return `<div class="cbody fa-card" data-film="${esc(t.id)}">
    <p class="fa-facts">${facts.map(esc).join(" · ")}</p>
    ${t.directors.length ? `<p>Directed by ${t.directors.map((d) => esc(d.name)).join(", ")}</p>` : ""}
    ${t.genres.length ? `<p class="fa-genres">${t.genres.map((g) => `<span>${esc(g)}</span>`).join("")}</p>` : ""}
    <h4>Where to watch</h4>
    <p class="fa-on">${streams.length ? streams.map(badge).join("") : `<span class="fa-muted">Not on your services${elsewhere.length ? ` (listed on ${esc(elsewhere.join(", "))})` : ""}.</span>`}</p>
    <h4>Your log${r != null ? ` <small>${J.stars(r)}</small>` : ""}</h4>
    ${entries.length ? `<ul class="fa-entries">${entries.map((e) => `<li><time>${esc(e.date)}</time> ${e.rating != null ? `<span class="st">${J.stars(e.rating)}</span>` : ""}${e.liked ? " <span class=\"lk\">♥</span>" : ""}${e.review ? `<q>${esc(e.review)}</q>` : ""}</li>`).join("")}</ul>` : `<p class="fa-muted">Not logged yet.</p>`}
    <div class="acts fa-acts"><button class="fa-btn fa-primary" data-fa="log" data-id="${esc(t.id)}">${entries.length ? "Log again" : "Log"}</button>${watchBtn(t.id)}
      <select class="fa-btn" data-fa-list="${esc(t.id)}" aria-label="Add to a list"><option value="">${inLists.length ? `In ${inLists.length} list${inLists.length > 1 ? "s" : ""}` : "Add to list…"}</option>${journal.lists.map((l) => `<option value="${esc(l.id)}">${l.films.includes(t.id) ? "✓ " : ""}${esc(l.name)}</option>`).join("")}<option value="+">New list…</option></select></div>
  </div>`;
}

function tonightView() {
  const { picks, rentals } = tonight({ films, journal, liked: liked(), neighbours, k: 24 });
  const svc = SERVICES.map((s) => `<button class="chip${journal.services[s.id] ? " on" : ""}" data-svc="${s.id}" aria-pressed="${!!journal.services[s.id]}">${esc(s.name)}</button>`).join("");
  return `<div class="fa-svcs" role="group" aria-label="Your services">${svc}</div>
    <p class="fa-note">${journal.log.length ? "Ranked by how close each film sits to the ones you rated well or liked." : "Log a few films and this list tunes itself to your taste."} ${meta.sources.tmdb ? "Only films included with the services you switched on (US, via JustWatch)." : "Only films listed on the services you switched on; not yet verified as streaming in the US."}</p>
    ${picks.length ? `<ol class="fa-list fa-picks">${picks.map(pickRow).join("")}</ol>` : `<p class="fa-empty">Nothing to watch on these services. Switch one on above.</p>`}
    ${rentals.length ? `<h3>Rent elsewhere</h3><p class="fa-note">Close to your taste, but only to rent or buy. Not counted above.</p><ol class="fa-list fa-rent">${rentals.map(pickRow).join("")}</ol>` : ""}`;
}

function diaryView() {
  const months = J.diary(journal);
  if (!months.length) return `<p class="fa-empty">Your diary is empty. Open any film and tap <b>Log</b>.</p>`;
  const fmt = (k) => new Date(k + "-01T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return months.map((m) => `<h3 class="fa-month">${esc(fmt(m.key))}</h3><ul class="fa-list fa-diary">${m.entries.map((e) => { const f = byId.get(e.film); return f ? `<li data-entry="${esc(e.id)}"><span class="day">${+e.date.slice(8)}</span>${title(f)}<span class="st">${e.rating != null ? J.stars(e.rating) : ""}${e.liked ? " <span class=\"lk\">♥</span>" : ""}</span>${e.review ? `<q>${esc(e.review)}</q>` : ""}<button class="fa-x2" data-fa="unlog" data-entry="${esc(e.id)}" aria-label="Delete this entry">×</button></li>` : ""; }).join("")}</ul>`).join("");
}

function watchlistView() {
  const rows = journal.watchlist.map((id) => byId.get(id)).filter(Boolean);
  if (!rows.length) return `<p class="fa-empty">Nothing on your watchlist. Tap <b>+ Watchlist</b> on any film.</p>`;
  return `<ul class="fa-list">${rows.map((f) => { const s = offersOn(f, journal.services); return `<li data-film="${esc(f.id)}">${title(f)}<p class="fa-on">${s.length ? s.map(badge).join("") : `<span class="fa-muted">Not on your services</span>`}</p>${watchBtn(f.id)}</li>`; }).join("")}</ul>`;
}

function listsView() {
  return `<form class="fa-form fa-inline" id="fa-newlist"><input name="name" maxlength="80" placeholder="Name a new list" aria-label="List name" required /><button class="fa-btn fa-primary">Create</button><p class="fa-err" role="alert"></p></form>
    ${journal.lists.length ? journal.lists.map((l) => `<section class="fa-lst" data-list="${esc(l.id)}"><h3>${esc(l.name)} <small>${l.films.length} film${l.films.length === 1 ? "" : "s"}</small><button class="fa-x2" data-fa="droplist" data-list="${esc(l.id)}" aria-label="Delete list">×</button></h3>
      ${l.films.length ? `<ul class="fa-list">${l.films.map((id) => byId.get(id)).filter(Boolean).map((f) => `<li>${title(f)}<button class="fa-x2" data-fa="unlist" data-list="${esc(l.id)}" data-id="${esc(f.id)}" aria-label="Remove from list">×</button></li>`).join("")}</ul>` : `<p class="fa-muted">Empty. Add films from their page with <b>Add to list…</b></p>`}</section>`).join("") : `<p class="fa-empty">No lists yet.</p>`}`;
}

function settingsView() {
  return `<h3>Your streaming services</h3>
    <p class="fa-note">Seeded from the apps on your TV. Switch off what you don't pay for; Tonight and the atlas follow.</p>
    <ul class="fa-list fa-switches">${SERVICES.map((s) => `<li><label class="sw"><input type="checkbox" data-svc="${s.id}" ${journal.services[s.id] ? "checked" : ""} /><i></i><b>${esc(s.name)}</b></label><small>${s.connect ? "Not connected: no Plex server is linked, so Plex adds no films yet." : esc(countLine(serviceCounts(films, s.id)))}</small></li>`).join("")}</ul>
    <h3>Import from Letterboxd</h3>
    <p class="fa-note">Export your data on Letterboxd, then pick diary.csv, ratings.csv and/or watchlist.csv. Films match by title and year. Everything stays in this browser.</p>
    <input type="file" id="fa-import" accept=".csv,text/csv" multiple aria-label="Letterboxd CSV files" />
    <p class="fa-out" id="fa-import-out" role="status"></p>
    <h3>Your data</h3>
    <p class="fa-note">${journal.log.length} diary entries, ${journal.watchlist.length} on the watchlist, ${journal.lists.length} lists, ${liked().size} liked. Stored only in this browser.</p>
    <div class="acts"><button class="fa-btn" data-fa="export">Download a backup</button><button class="fa-btn" data-fa="wipe">Clear everything</button></div>
    <h3>Sources</h3>
    <p class="fa-note">Films, directors, genres, runtimes, critic scores and streaming catalogue ids: <a href="https://www.wikidata.org/" target="_blank" rel="noopener">Wikidata</a> (CC0), snapshot ${esc(meta.built)}.</p>
    ${meta.sources.tmdb
      ? `<p class="fa-note">Where to watch in the US: <a href="https://www.justwatch.com/" target="_blank" rel="noopener">JustWatch</a>, via the <a href="https://www.themoviedb.org/" target="_blank" rel="noopener">TMDB</a> API (${esc(meta.sources.tmdb.replace(/^.*snapshot /, "snapshot "))}). This product uses the TMDB API but is not endorsed or certified by TMDB. Films TMDB does not know fall back to catalogue ids, marked "listed".</p>`
      : `<p class="fa-note">Where to watch: Wikidata catalogue ids only. A "listed" film has a page on that service; it is not verified US streaming, so it can be gone or rent-only. US subscription data from TMDB is not set up in this build.</p>`}
    <p class="fa-note">Not affiliated with Letterboxd, TMDB, JustWatch or any service shown.</p>`;
}

// "412 included · 30 free · 759 listed, not verified · 1,430 to rent", skipping zeros.
function countLine(n) {
  const parts = [[n.flatrate, "included"], [n.free, "free"], [n.listed, "listed, not verified"], [n.rent, "to rent or buy"]].filter(([x]) => x);
  return parts.length ? parts.map(([x, w]) => `${x.toLocaleString()} ${w}`).join(" · ") : "No films";
}

function logView(id) {
  const f = byId.get(id);
  if (!f) return `<p class="fa-empty">Open a film and tap <b>Log</b>.</p>`;
  return `<form class="fa-form" id="fa-log" data-id="${esc(f.id)}">
    <p class="fa-logfilm"><b>${esc(f.name)}</b> <small>${esc(f.sub)}</small></p>
    <label>Watched on <input type="date" name="date" value="${today()}" max="${today()}" required /></label>
    <label>Rating <span class="fa-stars"><input type="range" name="rating" min="0" max="5" step="0.5" value="0" aria-label="Rating in stars, 0 for none" /><output>No rating</output></span></label>
    <label class="fa-like"><input type="checkbox" name="liked" ${liked().has(f.id) ? "checked" : ""} /> ♥ Like</label>
    <label>Review <textarea name="review" rows="4" maxlength="${J.REVIEW_MAX}" placeholder="A few words (optional)"></textarea></label>
    <p class="fa-err" role="alert"></p>
    <button class="fa-btn fa-primary" type="submit">Save to diary</button>
  </form>`;
}

// ---- panel -----------------------------------------------------------------------------------------------------
const panel = document.createElement("aside");
panel.id = "fa"; panel.className = "fa"; panel.hidden = true;
panel.innerHTML = `<header><h2 id="fa-title"></h2><button class="fa-x" data-fa="close" aria-label="Close">×</button></header><div class="fa-body" id="fa-body"></div>`;

const route = () => { const q = new URLSearchParams(location.search); return { p: VIEWS[q.get("p")] ? q.get("p") : null, f: q.get("f") }; };
function go(p, f = null) {
  const q = new URLSearchParams(location.search); q.delete("p"); q.delete("f");
  if (p) { q.set("p", p); if (f) q.set("f", f); }
  const s = q.toString(); history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash);
  // On a phone the panel covers the atlas: lower the engine's sheet so its rail clears the header nav.
  if (p && matchMedia("(max-width: 899px)").matches) api?.sheetTo("peek");
  render(true);
}
function render(scroll = false) {
  const { p, f } = route();
  document.querySelectorAll(".fa-nav [data-p]").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
  panel.hidden = !p; document.documentElement.classList.toggle("fa-panel-open", !!p);
  if (!p || !api) return;
  const body = panel.querySelector("#fa-body"), top = body.scrollTop;
  panel.querySelector("#fa-title").textContent = VIEWS[p];
  body.innerHTML = p === "tonight" ? tonightView() : p === "diary" ? diaryView() : p === "watchlist" ? watchlistView() : p === "lists" ? listsView() : p === "settings" ? settingsView() : logView(f);
  body.scrollTop = scroll ? 0 : top;
}

// From the journal panel, a film opens on its page. On a phone the engine's sheet opens full and scrolls to the
// film's journal block (where to watch, your log, Log / Watchlist), which the engine renders below its meters.
function openFilm(id) {
  const phone = matchMedia("(max-width: 899px)").matches;
  if (phone) go(null);
  api.select(id, { fly: true, view: "track", deep: true });
  if (!phone) return;
  api.sheetTo("full");
  requestAnimationFrame(() => document.querySelector(`.fa-card[data-film="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "start" }));
}

// One listener for the panel and the engine's card (both render [data-fa] buttons).
document.addEventListener("click", (e) => {
  const nav = e.target.closest(".fa-nav [data-p]"); if (nav) { const p = nav.dataset.p; return go(route().p === p ? null : p); }
  const open = e.target.closest("[data-open]"); if (open) return openFilm(open.dataset.open);
  const svc = e.target.closest("button[data-svc]"); if (svc) return save(J.setService(journal, svc.dataset.svc, !journal.services[svc.dataset.svc]));
  const b = e.target.closest("[data-fa]"); if (!b || b.tagName === "SELECT") return;
  const a = b.dataset.fa, id = b.dataset.id;
  if (a === "close") go(null);
  else if (a === "log") go("log", id);
  else if (a === "watch") { const on = !journal.watchlist.includes(id); save(J.toggleWatchlist(journal, id)); toast(on ? "Added to your watchlist" : "Off your watchlist"); }
  else if (a === "unlog") save(J.removeEntry(journal, b.dataset.entry));
  else if (a === "unlist") save(J.toggleInList(journal, b.dataset.list, id));
  else if (a === "droplist") save(J.deleteList(journal, b.dataset.list));
  else if (a === "export") { const u = URL.createObjectURL(new Blob([JSON.stringify({ ...journal, liked: [...liked()] }, null, 2)], { type: "application/json" })); const l = document.createElement("a"); l.href = u; l.download = `film-atlas-${today()}.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
  else if (a === "wipe") { if (b.dataset.armed) { liked().clear(); localStorage.removeItem(PICKS_KEY); save(J.empty()); toast("Cleared"); } else { b.dataset.armed = "1"; b.textContent = "Tap again to clear"; } }
});

document.addEventListener("change", (e) => {
  const sw = e.target.closest("input[data-svc]"); if (sw) return save(J.setService(journal, sw.dataset.svc, sw.checked));
  const sel = e.target.closest("select[data-fa-list]"); if (sel) {
    const film = sel.dataset.faList, v = sel.value; sel.value = "";
    if (v === "+") return go("lists");
    if (v) { const l = journal.lists.find((x) => x.id === v); const had = l.films.includes(film); save(J.toggleInList(journal, v, film)); toast(had ? `Removed from “${l.name}”` : `Added to “${l.name}”`); }
    return;
  }
  if (e.target.id === "fa-import") importFiles(e.target.files);
});

document.addEventListener("input", (e) => {
  if (e.target.name === "rating" && e.target.closest("#fa-log")) { const v = +e.target.value; e.target.nextElementSibling.textContent = v ? J.stars(v) : "No rating"; }
});

document.addEventListener("submit", (e) => {
  const f = e.target; if (!f.classList.contains("fa-form")) return; e.preventDefault();
  const err = f.querySelector(".fa-err");
  try {
    if (f.id === "fa-log") {
      const id = f.dataset.id, d = new FormData(f), rating = +d.get("rating") || null, like = d.get("liked") === "on";
      const next = J.logFilm(journal, { film: id, date: d.get("date"), rating, liked: like, review: d.get("review") ?? "" });
      setLike(id, like); save(next); toast(`Logged ${byId.get(id).name}`); go("diary");
    } else if (f.id === "fa-newlist") { save(J.createList(journal, new FormData(f).get("name"))); }
  } catch (x) { err.textContent = x.message; }
});

async function importFiles(list) {
  const lines = [];
  let j = journal;
  // diary before ratings, so a rated diary film is not added twice
  const files = [...list].sort((a, b) => ["diary", "ratings", "watchlist"].indexOf(kindOf(a.name)) - ["diary", "ratings", "watchlist"].indexOf(kindOf(b.name)));
  for (const file of files) {
    const kind = kindOf(file.name); if (!kind) { lines.push(`${file.name}: not a diary, ratings or watchlist file`); continue; }
    const r = importLetterboxd(j, kind, await file.text(), films); j = r.journal;
    lines.push(`${file.name}: ${r.matched} matched${r.unmatched.length ? `, ${r.unmatched.length} not in the atlas (${r.unmatched.slice(0, 3).join("; ")}${r.unmatched.length > 3 ? "…" : ""})` : ""}`);
  }
  save(j);
  document.getElementById("fa-import-out").textContent = lines.join("\n");
}

// ---- boot ------------------------------------------------------------------------------------------------------
const adapter = makeAdapter({ journal: () => journal, card: (t) => filmCard(t) });
api = await createAtlasApp({ root: document.body, adapter });
films = api.all.filter((t) => t.src !== "mine"); byId = new Map(films.map((t) => [t.id, t]));
meta = await fetch("data/films.json", { cache: "force-cache" }).then((r) => r.json()).then((c) => ({ built: c.built, sources: c.sources ?? {} })).catch(() => meta);
document.querySelector(".row1 .brand").insertAdjacentHTML("afterend", `<nav class="fa-nav" aria-label="Your films">${["tonight", "diary", "watchlist", "lists"].map((p) => `<button data-p="${p}">${{ tonight: "Tonight", diary: "Diary", watchlist: "Watchlist", lists: "Lists" }[p]}</button>`).join("")}<button data-p="settings" aria-label="Settings" title="Settings"><svg viewBox="0 0 20 20" width="16" height="16"><path d="M10 6.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm7 3.2-.1-1.2 1.6-1.3-1.6-2.8-2 .7a6 6 0 0 0-2-1.2L12.5 2h-3.2l-.4 2a6 6 0 0 0-2 1.2l-2-.7-1.6 2.8 1.6 1.3a6 6 0 0 0 0 2.4l-1.6 1.3 1.6 2.8 2-.7a6 6 0 0 0 2 1.2l.4 2h3.2l.4-2a6 6 0 0 0 2-1.2l2 .7 1.6-2.8-1.6-1.3.1-1.2z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button></nav>`);
document.body.append(panel);
render(true);
window.__film = { get journal() { return journal; }, tonight: (k = 24) => tonight({ films, journal, liked: liked(), neighbours, k }), byId };
