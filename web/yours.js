// Try it on your shelf: the release IDs from a visitor's Discogs export, sent as a parameter to the same kind of queries
(() => {
  const D = window.YOURS;
  const { fmt, pct, cleanName, fill, queries, onDraw, onLive, genreDots, bestFit } = window.VIZ;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Tested on Cloud up to 1,000 IDs, about 10 KB of URL
  const MAX = 1000;

  const A1 = window.ACT1;
  fill({ releases: `${(A1.summary.rows[0].releases / 1e6).toFixed(1)} million`, "dump-date": A1.dates.dump || "latest", "genre-since": "pressed since 2015" });
  queries(D);

  // Discogs sends the export as a zip with one CSV in it. The browser can inflate it, so read the zip's directory by hand.
  async function csvFromZip(buf) {
    const v = new DataView(buf);
    let eocd = buf.byteLength - 22;
    while (eocd >= 0 && v.getUint32(eocd, true) !== 0x06054b50) eocd--;
    if (eocd < 0) throw new Error("That zip looks broken.");
    let p = v.getUint32(eocd + 16, true);
    for (let i = 0; i < v.getUint16(eocd + 10, true); i++) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen));
      p += 46 + nameLen + extraLen + commentLen;
      if (!/\.csv$/i.test(name)) continue;
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const bytes = new Uint8Array(buf, start, size);
      if (method === 0) return new TextDecoder().decode(bytes);
      if (method !== 8 || !("DecompressionStream" in window)) throw new Error("This browser can't unzip that. Unzip it first and drop the CSV.");
      return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    throw new Error("There's no CSV in that zip.");
  }

  // Only the release_id column is kept. Quoted fields can hold commas and newlines, so walk the text rather than split it.
  function releaseIds(csv) {
    const rows = [];
    let row = [], f = "", q = false;
    for (let i = 0; i < csv.length; i++) {
      const c = csv[i];
      if (q) { if (c === '"') { if (csv[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && csv[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    const col = (rows[0] || []).indexOf("release_id");
    if (col === -1) throw new Error("That file has no release_id column. It needs to be the collection export from Discogs.");
    return [...new Set(rows.slice(1).map(r => Number(r[col])).filter(n => Number.isInteger(n) && n > 0))];
  }

  // Y1
  onLive("summary", rows => {
    const s = rows[0];
    if (!s) return "no rows came back";
    fill({
      records: fmt(s.records), found: s.found === s.records ? `all ${fmt(s.found)}` : fmt(s.found),
      "first-year": s.first_year || "n.d.", "last-year": s.last_year || "n.d.", people: fmt(s.people), versions: fmt(s.versions_of_these_albums),
      "shared-count": fmt(s.people_we_share),
      "shared-albums": s.albums_we_share === 0 ? "not one of them is on my shelf"
        : s.albums_we_share === 1 ? "one of them is on my shelf too" : `${fmt(s.albums_we_share)} of them are on my shelf too`,
    });
    return true;
  });

  // Y2: the genre you have most of next to all vinyl, among those with at least two of your records
  let genres = [], records = 0;
  onLive("genres", rows => {
    genres = rows.filter(g => g.discogs_share >= 0.01 || g.shelf_share > 0);
    const standout = genres.filter(g => g.shelf_share * records >= 2 && g.discogs_share > 0)
      .sort((a, b) => b.shelf_share / b.discogs_share - a.shelf_share / a.discogs_share)[0] || genres[0];
    if (standout) fill({ "standout-genre": standout.genre, "standout-shelf": pct(standout.shelf_share), "standout-discogs": pct(standout.discogs_share) });
    genreDots(document.getElementById("chart-genres"), genres, "Your shelf");
    return true;
  });
  onDraw(() => { if (genres.length) genreDots(document.getElementById("chart-genres"), genres, "Your shelf"); });

  // Y3: one card per person, with the records they're on, since there are no covers to show here
  const roleList = g => [...new Set(g.roles.filter(Boolean).map(r => r.replace(/ \(.*\)$/, "")))].slice(0, 3).join(", ");
  const albumList = (names, n = 4) => names.slice(0, n).map(s => esc(cleanName(s))).join("; ") + (names.length > n ? `; and ${names.length - n} more` : "");
  onLive("glue", rows => {
    document.getElementById("glue").innerHTML = rows.length ? rows.map(g =>
      `<li class="pair"><div class="pair-who"><ul class="pair-people"><li>` +
      `<a class="glue-name" href="https://www.discogs.com/artist/${g.artist_id}">${esc(cleanName(g.person))}</a>` +
      `<span class="glue-meta">${esc(roleList(g))} · on ${fmt(g.works_overall)} records in all</span></li></ul>` +
      `<span class="glue-on">${albumList(g.record_names)}</span></div></li>`).join("")
      : `<li class="pair">Nobody turns up across two different artists on your shelf, so far.</li>`;
    return true;
  });

  // Y4
  onLive("shared", rows => {
    document.getElementById("shared").innerHTML = rows.length ? rows.map(p =>
      `<li><a class="next-title" href="https://www.discogs.com/artist/${p.artist_id}">${esc(cleanName(p.person))}</a>` +
      `<span class="glue-meta">on ${p.on_yours} of yours and ${p.on_mine} of mine</span>` +
      `<span class="glue-on">Yours: ${albumList(p.your_albums, 3)}</span>` +
      `<span class="glue-on">Mine: ${albumList(p.my_albums, 3)}</span></li>`).join("")
      : `<li>Nobody, which is impressive in its own way.</li>`;
    return true;
  });

  // H1: how long your shelf takes to play, and what fits the time you've got
  const whose = name => (name.endsWith("s") ? `${name}'` : `${name}'s`);
  const mins = sec => `${Math.round(sec / 60)} minutes`;
  const tidy = t => String(t).replace(/[\u200e\u200f]/g, "").trim();
  let timed = [];
  onLive("runtime", rows => {
    timed = rows.filter(r => Number(r.seconds) > 0);
    if (!timed.length) { fill({ hours: "Unknown", untimed: "None of your records has track timings on Discogs." }); fit(); return true; }
    const total = timed.reduce((a, r) => a + Number(r.seconds), 0);
    const sides = rows.reduce((a, r) => a + 2 * Number(r.discs || 1), 0);
    const done = new Date(new Date(2026, 10, 20, 19, 0, 0).getTime() + total * 1000);
    const longest = timed.reduce((m, r) => (Number(r.seconds) > Number(m.seconds) ? r : m), timed[0]);
    const shortest = timed.reduce((m, r) => (Number(r.seconds) < Number(m.seconds) ? r : m), timed[0]);
    const hours = total / 3600, missed = rows.length - timed.length;
    fill({
      hours: hours >= 1.5 ? `${fmt(Math.round(hours))} hours` : `${Math.round(total / 60)} minutes`,
      sides: fmt(sides), flips: fmt(Math.max(0, sides - 1)),
      // More than a week and the weekday alone would be wrong, so say the date too
      "done-at": `${done.toLocaleDateString("en-GB", hours > 24 * 6 ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "long" })} at ${done.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })}`,
      longest: `${whose(cleanName(longest.artist))} ${longest.title} at ${mins(longest.seconds)}`,
      shortest: `${whose(cleanName(shortest.artist))} ${shortest.title} at ${mins(shortest.seconds)}`,
      untimed: missed ? `${fmt(missed)} of your records ${missed === 1 ? "has" : "have"} no track timings on Discogs, in any pressing, so ${missed === 1 ? "it isn't" : "they aren't"} counted.` : "",
    });
    fit();
    return true;
  });
  const fitIn = document.getElementById("fit-minutes");
  const fitOut = document.getElementById("fit-out");
  function fit() {
    const cap = Math.max(1, Math.min(6000, Math.round(Number(fitIn.value) || 0)));
    const best = bestFit(timed.map(r => ({ title: r.title, artist: r.artist, m: Math.max(1, Math.round(Number(r.seconds) / 60)) })), cap);
    if (!best) { fitOut.innerHTML = `<p>Nothing on your shelf is that short. Put the kettle on instead.</p>`; return; }
    const order = best.titles.map((t, i) => i).sort((a, b) => best.record_minutes[b] - best.record_minutes[a]);
    const n = best.titles.length;
    fitOut.innerHTML = `<p class="fit-sum">${n === 1 ? "One record" : `${n} records`}, ${best.total} minutes${best.spare ? `, with ${best.spare} to spare` : ", exactly"}.</p>` +
      `<ol class="fit-list">${order.map(i => `<li><span class="fit-title"><i>${esc(tidy(best.titles[i]))}</i></span> ` +
        `<span class="fit-by">${esc(cleanName(best.artists[i]))} · ${best.record_minutes[i]} min</span></li>`).join("")}</ol>`;
  }
  fitIn.addEventListener("input", fit);
  document.querySelectorAll("[data-fit]").forEach(b => b.addEventListener("click", () => { fitIn.value = b.dataset.fit; fit(); }));

  const status = document.getElementById("drop-status");
  const say = (msg, error = false) => { status.textContent = msg; status.classList.toggle("error", error); };
  let running = false;

  async function run(file) {
    if (running) return;
    running = true;
    try {
      say("Reading the file…");
      const buf = await file.arrayBuffer();
      const head = new Uint8Array(buf, 0, 2);
      const csv = head[0] === 0x50 && head[1] === 0x4b ? await csvFromZip(buf) : new TextDecoder().decode(buf);
      let ids = releaseIds(csv);
      if (!ids.length) throw new Error("There are no release IDs in that file.");
      const cut = ids.length > MAX;
      if (cut) ids = ids.slice(0, MAX);
      records = ids.length;
      const shelf = JSON.stringify(ids);
      Object.values(D).forEach(q => { if (q && q.params) q.params = { shelf }; });
      document.querySelectorAll("[data-results]").forEach(n => { n.hidden = false; });
      // Summary first: it wakes the service, so a cold glue query is less likely to hit the 20 second limit
      for (const name of ["summary", "genres", "glue", "shared", "runtime"]) {
        say(`${cut ? `That's more than ${fmt(MAX)} records, so this uses the first ${fmt(MAX)}. ` : ""}Running ${name} on ${fmt(ids.length)} records…`);
        const det = document.querySelector(`details.query[data-query="${name}"]`);
        let err = await det.run();
        // The first run after the service wakes up can be slow. Once is enough to warm it.
        if (err && /TIMEOUT_EXCEEDED|408/.test(err)) err = await det.run();
        if (err) throw new Error(`${name} didn't work: ${err.slice(0, 200)}`);
      }
      say(`Done: ${fmt(ids.length)} records${cut ? ` (the first ${fmt(MAX)})` : ""}. Edit any SQL panel below and press its Run live to try your own version.`);
      document.getElementById("y1").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      say(err.message, true);
    } finally {
      running = false;
    }
  }

  const drop = document.getElementById("drop");
  const input = document.getElementById("drop-file");
  input.addEventListener("change", () => { if (input.files[0]) run(input.files[0]); });
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, ev => { ev.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, () => drop.classList.remove("over")));
  drop.addEventListener("drop", ev => { ev.preventDefault(); if (ev.dataTransfer.files[0]) run(ev.dataTransfer.files[0]); });
})();
