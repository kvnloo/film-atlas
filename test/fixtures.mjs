// SYNTHETIC films for the unit tests: the shape build-data.mjs emits, small enough to reason about by hand.
const film = (id, name, year, fam, genres, dir, on = {}, m = {}) => ({
  id, name, sub: `${year} · ${dir[1]}`,
  path: [[fam, fam], [`d${Math.floor(year / 10) * 10}`, `${Math.floor(year / 10) * 10}s`], dir],
  m: { year, runtime: 110, critic: null, pop: 50, ...m }, t: `${year}-01-01`, genres, directors: [{ id: dir[0], name: dir[1] }], on, links: [], actions: [],
});
const offer = (kind, href) => ({ href, kind });

export const FILMS = [
  film("Q1", "Night Harbor", 1994, "crime", ["crime", "thriller"], ["D1", "Ada Vale"], { netflix: offer("listed", "https://www.netflix.com/title/1") }, { critic: 88 }),
  film("Q2", "Harbor Lights", 1998, "crime", ["crime", "neo-noir"], ["D1", "Ada Vale"], { hulu: offer("flatrate", "https://www.hulu.com/movie/2") }, { critic: 74 }),
  film("Q3", "Glass Orbit", 2014, "scifi", ["science fiction"], ["D2", "Bo Renn"], { netflix: offer("flatrate", "https://www.netflix.com/title/3") }, { critic: 91 }),
  film("Q4", "Orbit Two", 2019, "scifi", ["science fiction", "action"], ["D2", "Bo Renn"], { prime: offer("listed", "https://www.amazon.com/gp/video/detail/4") }, { critic: 60 }),
  film("Q5", "Quiet Field", 1962, "drama", ["drama"], ["D3", "Cy Moss"], {}, { critic: 95 }),
  film("Q6", "Cold Case Files", 1996, "crime", ["crime", "mystery"], ["D4", "Di Park"], { netflix: offer("listed", "https://www.netflix.com/title/6"), disney: offer("listed", "https://www.disneyplus.com/movies/wd/6") }, { critic: 70 }),
  film("Q7", "Laugh Track", 2005, "comedy", ["comedy"], ["D5", "Ed Fox"], { youtube: offer("rent", "https://www.youtube.com/watch?v=7") }, { critic: 55 }),
];

export const NOW = new Date("2026-12-03T18:00:00Z");
