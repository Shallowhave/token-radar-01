// Token Launch Radar dashboard.
//
// Renders the board main.ts wrote into data.js. The implied values are
// recomputed here with the same radar-2 formula as lib/model.ts, so the
// detail view shows every multiplier that produced each row's value.

var DATA = window.TOKEN_RADAR_DATA;
var AS_OF_MS = Date.UTC(2026, 10, 14); // 14 Nov 2026, the snapshot date

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function fmtUsd(v) {
  if (v >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
  if (v >= 1e6) return "$" + (v / 1e6).toFixed(1) + "M";
  if (v >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
  return "$" + Math.round(v);
}

function fmtInt(v) { return v.toLocaleString("en-US"); }

function listedMs(listedAt) {
  if (listedAt === null || listedAt === undefined) return null;
  if (typeof listedAt === "number") return listedAt > 1e12 ? listedAt : listedAt * 1000;
  var parts = listedAt.split("-");
  return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function ageDays(row) {
  var listed = listedMs(row.listed_at);
  if (listed === null) return 0;
  return Math.max(0, Math.floor((AS_OF_MS - listed) / 86400000));
}

// radar-2, exactly as in lib/model.ts.
function impliedOf(row) {
  var change = row.change_7d === null ? 0 : row.change_7d;
  var clamped = Math.max(-80, Math.min(150, change));
  var growth = 1 + (clamped / 100) * 0.8;
  var age = ageDays(row);
  var maturity = 0.55 + (Math.min(age, 1460) / 1460) * 0.45;
  var breadth = 1 + 0.03 * Math.min(Math.max(row.chains.length - 1, 0), 5);
  var reporting = row.change_7d === null ? 0.97 : 1;
  return Math.round(row.tvl_usd * 0.3 * growth * maturity * breadth * reporting);
}

function breakdown(row) {
  var change = row.change_7d === null ? 0 : row.change_7d;
  var clamped = Math.max(-80, Math.min(150, change));
  var age = ageDays(row);
  return {
    tvl: row.tvl_usd,
    change: row.change_7d,
    clamped: clamped,
    growth: 1 + (clamped / 100) * 0.8,
    age: age,
    maturity: 0.55 + (Math.min(age, 1460) / 1460) * 0.45,
    chains: row.chains.length,
    breadth: 1 + 0.03 * Math.min(Math.max(row.chains.length - 1, 0), 5),
    reporting: row.change_7d === null ? 0.97 : 1,
    implied: impliedOf(row),
  };
}

function median(values) {
  var sorted = values.slice().sort(function (a, b) { return a - b; });
  var mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

// ---------------------------------------------------------------- facts

(function renderFacts() {
  var values = DATA.rows.map(function (r) { return r.implied_value_usd; });
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  document.getElementById("facts").innerHTML =
    fact("Protocols ranked", fmtInt(DATA.rows.length)) +
    fact("Total implied value", fmtUsd(total)) +
    fact("Median implied value", fmtUsd(median(values))) +
    fact("Watchlist covered", DATA.rows.filter(function (r) { return r.watchlisted; }).length + " / 40");
  function fact(k, v) {
    return '<div class="fact"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + "</div></div>";
  }
})();

// ------------------------------------------------------------ spotlight

(function renderSpotlight() {
  var top = DATA.rows.slice(0, 3);
  document.getElementById("spotlight").innerHTML = top.map(function (r, i) {
    return '<div class="spot"><div class="pos">#' + (i + 1) + " spotlight</div><h2>" + esc(r.name) +
      '</h2><div class="val">' + fmtUsd(r.implied_value_usd) + '</div><div class="meta">' +
      esc(r.category) + " · TVL " + fmtUsd(r.tvl_usd) + " · " + esc(r.chains.join(", ")) + "</div></div>";
  }).join("");
})();

// ------------------------------------------------------- worked example

(function renderWorked() {
  var r = DATA.rows[0];
  var b = breakdown(r);
  document.getElementById("worked").innerHTML =
    "<h2>Worked example — rank 1, " + esc(r.name) + "</h2>" +
    "<p><code>implied = TVL &times; 0.30 &times; growth &times; maturity &times; breadth &times; reporting</code></p>" +
    '<p class="nums">' + fmtUsd(b.tvl) + " &times; 0.30 = " + fmtUsd(Math.round(b.tvl * 0.3)) +
    "; growth " + b.growth.toFixed(4) + " (7d " + (b.change === null ? "unreported" : b.change.toFixed(2) + "%") +
    "); maturity " + b.maturity.toFixed(4) + " (" + b.age + " days); breadth " + b.breadth.toFixed(4) +
    " (" + b.chains + " chains); reporting " + b.reporting.toFixed(2) +
    " &rarr; <strong>" + fmtUsd(b.implied) + "</strong>. Stored value: " + fmtUsd(r.implied_value_usd) + ".</p>";
})();

// -------------------------------------------------------------- filters

var state = { q: "", category: "", chain: "", watchlist: false, sort: "rank", tab: "pre", selected: null };

function fillSelect(id, values) {
  var el = document.getElementById(id);
  values.forEach(function (v) {
    var opt = document.createElement("option");
    opt.value = v; opt.textContent = v; el.appendChild(opt);
  });
}

fillSelect("category", Array.from(new Set(DATA.rows.map(function (r) { return r.category; }))).sort());
fillSelect("chain", Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains; }))).sort());

function visibleRows() {
  var rows = DATA.rows.filter(function (r) {
    if (state.q && (r.name + " " + r.slug).toLowerCase().indexOf(state.q) < 0) return false;
    if (state.category && r.category !== state.category) return false;
    if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
    if (state.watchlist && !r.watchlisted) return false;
    return true;
  });
  var key = state.sort;
  rows.sort(function (a, b) {
    if (key === "implied" || key === "tvl") return b[key === "implied" ? "implied_value_usd" : "tvl_usd"] - a[key === "implied" ? "implied_value_usd" : "tvl_usd"];
    if (key === "name") return a.name < b.name ? -1 : 1;
    return a.rank - b.rank;
  });
  return rows;
}

function renderRows() {
  var tbody = document.getElementById("rows");
  var rows = visibleRows();
  document.getElementById("count").textContent =
    rows.length + " of " + DATA.rows.length + " protocols shown";
  tbody.innerHTML = rows.map(function (r) {
    return '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="selected"' : "") + ">" +
      "<td>" + r.rank + "</td>" +
      "<td>" + esc(r.name) + (r.watchlisted ? '<span class="badge">watchlist</span>' : "") + "</td>" +
      "<td>" + esc(r.category) + "</td>" +
      "<td>" + esc(r.chains.join(", ")) + "</td>" +
      '<td class="num">' + fmtUsd(r.tvl_usd) + "</td>" +
      '<td class="num">' + (r.change_7d === null ? "—" : r.change_7d.toFixed(1) + "%") + "</td>" +
      '<td class="num"><strong>' + fmtUsd(r.implied_value_usd) + "</strong></td>" +
      "<td>&rsaquo;</td></tr>";
  }).join("");
  tbody.querySelectorAll("tr").forEach(function (tr) {
    tr.addEventListener("click", function () { select(tr.getAttribute("data-slug")); });
  });
}

function select(slug) {
  var row = DATA.rows.find(function (r) { return r.slug === slug; });
  if (!row) return;
  state.selected = slug;
  var b = breakdown(row);
  var detail = document.getElementById("detail");
  detail.innerHTML =
    "<h2>" + esc(row.name) + "</h2>" +
    '<p class="cat">Rank #' + row.rank + " · " + esc(row.category) + " · " + esc(row.chains.join(", ")) +
    (row.watchlisted ? ' · <span class="badge">watchlist</span>' : "") + "</p>" +
    "<h3>Model breakdown (recomputed)</h3><table>" +
    kv("TVL", fmtUsd(b.tvl)) +
    kv("7-day change", b.change === null ? "unreported" : b.change.toFixed(2) + "% (clamped " + b.clamped.toFixed(2) + "%)") +
    kv("Growth multiplier", b.growth.toFixed(4)) +
    kv("Age", b.age + " days") +
    kv("Maturity multiplier", b.maturity.toFixed(4)) +
    kv("Chains", b.chains + " (breadth " + b.breadth.toFixed(4) + ")") +
    kv("Reporting multiplier", b.reporting.toFixed(2)) +
    kv("Implied value", "<strong>" + fmtUsd(b.implied) + "</strong>") +
    "</table>" +
    "<h3>Farm plan</h3><ol>" +
    row.farm_steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") +
    "</ol>";
  function kv(k, v) { return "<tr><td>" + esc(k) + "</td><td>" + v + "</td></tr>"; }
  renderRows();
}

function renderTabs() {
  var pre = state.tab === "pre";
  document.getElementById("tabPre").classList.toggle("active", pre);
  document.getElementById("tabLive").classList.toggle("active", !pre);
  document.getElementById("tabPre").setAttribute("aria-selected", String(pre));
  document.getElementById("tabLive").setAttribute("aria-selected", String(!pre));
  document.querySelector(".layout").style.display = pre ? "" : "none";
  document.querySelector(".controls").style.display = pre ? "" : "none";
  document.getElementById("count").style.display = pre ? "" : "none";
  var note = document.getElementById("liveNote");
  note.hidden = pre;
  if (!pre) {
    note.innerHTML = "<h2>Live token — not ranked</h2><p>This radar only ranks protocols that record no token. " +
      "Of the " + fmtInt(DATA.total_protocols) + " protocols in the snapshot, " +
      fmtInt(DATA.live_token_protocols) + " already have a live token and " +
      fmtInt(DATA.pre_token_protocols) + " record none. A live token means the launch already happened: " +
      "there is nothing left to farm before it, so those protocols sit outside this board.</p>";
  }
}

document.getElementById("search").addEventListener("input", function (e) {
  state.q = e.target.value.trim().toLowerCase(); renderRows();
});
document.getElementById("category").addEventListener("change", function (e) {
  state.category = e.target.value; renderRows();
});
document.getElementById("chain").addEventListener("change", function (e) {
  state.chain = e.target.value; renderRows();
});
document.getElementById("watchlistOnly").addEventListener("change", function (e) {
  state.watchlist = e.target.checked; renderRows();
});
document.getElementById("sort").addEventListener("change", function (e) {
  state.sort = e.target.value; renderRows();
});
document.getElementById("tabPre").addEventListener("click", function () { state.tab = "pre"; renderTabs(); });
document.getElementById("tabLive").addEventListener("click", function () { state.tab = "live"; renderTabs(); });

// Deep links for screenshots: #detail=<slug> opens a protocol,
// #category=<name> filters the board to one category.
(function applyHash() {
  var hash = new URLSearchParams(window.location.hash.slice(1));
  var cat = hash.get("category");
  if (cat) {
    state.category = cat;
    document.getElementById("category").value = cat;
  }
  var detail = hash.get("detail");
  renderRows();
  renderTabs();
  if (detail) select(detail);
})();
