(() => {
  const D = window.ACT1;
  const { fmt, pct, el, text, rightRounded, clip, cleanName, showTip, hideTip, key, fill, queries, onDraw, onLive, missing, sleeve, genreDots } = window.VIZ;

  const records = D.records.rows;
  const summary = D.summary.rows[0];
  let genres = D.genres.rows.filter(g => g.discogs_share >= 0.01 || g.shelf_share > 0);
  const years = records.map(r => r.first_out).filter(Boolean).sort((a, b) => a - b);
  // The genre my shelf over-indexes on most, among those with at least two of my records, and which records they are
  const n = records.length;
  function genreCopy() {
    const standout = genres.filter(g => g.shelf_share * n >= 2 && g.discogs_share > 0)
      .sort((a, b) => b.shelf_share / b.discogs_share - a.shelf_share / a.discogs_share)[0] || genres[0];
    const standoutRecords = records.filter(r => (r.genres || []).includes(standout.genre)).map(r => r.title.replace(/ \(.*\)$/, ""));
    const named = standoutRecords.slice(0, 3).join(", ") + (standoutRecords.length > 3 ? `, and ${standoutRecords.length - 3} more` : "");
    fill({ "standout-genre": standout.genre, "standout-shelf": pct(standout.shelf_share), "standout-discogs": pct(standout.discogs_share), "standout-records": named });
  }
  genreCopy();

  fill({
    records: records.length, "first-year": years[0], "last-year": years[years.length - 1],
    people: fmt(summary.people), versions: fmt(summary.versions_of_these_albums),
    releases: `${(summary.releases / 1e6).toFixed(1)} million`,
    updated: D.dates.built, "dump-date": D.dates.dump || "latest", "shelf-date": D.dates.shelf || D.dates.built,
    "stat-releases": `${(summary.releases / 1e6).toFixed(1)}M`, "stat-credits": `${Math.round(summary.credits / 1e6)}M`,
  });

  // Cover wall: every record on the shelf as a sleeve, with the cover from Discogs on hover
  const wall = document.getElementById("cover-wall");
  records.forEach(r => wall.appendChild(sleeve(r)));

  queries(D);
  onDraw(() => genreDots(document.getElementById("chart-genres"), genres));
  // Live: try changing year >= 2015 to year >= 2023
  // The sentence says which vinyl the shelf is compared with, so read the year range back out of the edited SQL
  const sinceWords = sql => {
    const between = sql.match(/year\s+BETWEEN\s+(\d{4})\s+AND\s+(\d{4})/i);
    if (between) return `pressed between ${between[1]} and ${between[2]}`;
    const since = sql.match(/year\s*>=\s*(\d{4})/i);
    return since ? `pressed since ${since[1]}` : "on Discogs";
  };
  fill({ "genre-since": "pressed since 2015" });
  onLive("genres", (rows, sql) => {
    const why = missing(rows, ["genre", "shelf_share", "discogs_share"]);
    if (why) return why;
    fill({ "genre-since": sinceWords(sql) });
    genres = rows.filter(g => g.discogs_share >= 0.01 || g.shelf_share > 0);
    genreCopy();
    genreDots(document.getElementById("chart-genres"), genres);
    return true;
  });
})();
