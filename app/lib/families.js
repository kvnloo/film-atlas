// Genre families: ring 1 of the atlas and the only thing hue means. A film joins the first family (in this order)
// that any of its genres maps to, so a horror comedy is horror and an animated musical is animation.
export const FAMILIES = [
  { id: "horror", name: "Horror", color: "#b23a48", night: "#ff6b7d", ask: "slasher, supernatural, monster", re: /horror|slasher|zombie|vampire|monster|splatter|supernatural/ },
  { id: "animation", name: "Animation & Family", color: "#d08b1a", night: "#ffc04d", ask: "animated, family, children's", re: /anim|family|children|fairy tale|christmas/ },
  { id: "documentary", name: "Documentary & Music", color: "#7a8a2e", night: "#c8e05f", ask: "documentary, musical, concert", re: /documentar|musical|music|concert|dance/ },
  { id: "scifi", name: "Sci-fi & Fantasy", color: "#3a5fd0", night: "#7fa2ff", ask: "science fiction, fantasy, superhero", re: /science fiction|sci-fi|fantasy|superhero|dystopi|cyberpunk|space|time travel|post-apocalyptic|kaiju/ },
  { id: "warwestern", name: "War & Western", color: "#8a5a3a", night: "#d9a27a", ask: "war, western, epic", re: /\bwar\b|western|epic|samurai|swashbuckler/ },
  { id: "action", name: "Action & Adventure", color: "#c2551e", night: "#ff8f52", ask: "action, adventure, martial arts", re: /action|adventure|martial arts|disaster|chase|buddy cop|wuxia/ },
  { id: "crime", name: "Crime & Thriller", color: "#2b8a93", night: "#5fd3dc", ask: "crime, thriller, mystery, noir", re: /crime|thriller|mystery|noir|heist|gangster|spy|detective|neo-noir|suspense|legal/ },
  { id: "romance", name: "Romance", color: "#c2457a", night: "#ff86b8", ask: "romance, romantic drama", re: /roman/ },
  { id: "comedy", name: "Comedy", color: "#b8a21a", night: "#f2dd4f", ask: "comedy, satire, parody", re: /comedy|satire|parody|farce|mockumentary/ },
  { id: "drama", name: "Drama", color: "#6a55b8", night: "#a690ff", ask: "drama, biographical, coming of age", re: /./ },
];

// "science fiction film" -> "science fiction"; drops labels that are not genres of the story.
export function genreName(label) {
  const g = String(label).toLowerCase().replace(/\s+(film|movie|cinema)$/, "").replace(/ film$/, "").trim();
  if (!g || /^(film|feature|short|silent|black-and-white|independent|lgbt.*|3d|imax|anthology|remake|sequel)$/.test(g)) return null;
  return g;
}

export function familyOf(genres) {
  for (const F of FAMILIES.slice(0, -1)) if (genres.some((g) => F.re.test(g))) return F;
  return FAMILIES.at(-1);
}
