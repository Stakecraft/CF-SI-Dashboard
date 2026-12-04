"use strict";
const DATA_FILE = "partners.json";
fetch(DATA_FILE, { cache: "no-cache" })
  .then(res => {
    if (!res.ok) throw new Error(`${DATA_FILE} could not be loaded (${res.status})`);
    const modified = res.headers.get("Last-Modified");
    return res.json().then(orgs => ({
      orgs,
      updated: modified ? new Date(modified).toISOString().slice(0, 10) : "",
    }));
  })
  .then(data => {
    try { startDirectory(data); } catch (e) { console.error("Directory:", e); }
    try { startAddForm(data); } catch (e) { console.error("Add organization form:", e); }
  }, err => {
    const msg = location.protocol === "file:"
      ? "Open this page through a local server (for example VS Code Live Server) or the deployed site. Browsers block loading partners.json from a file."
      : `Could not load the partner list. ${err.message}`;
    document.getElementById("results").innerHTML = `<div class="empty">${msg}</div>`;
  });
function startDirectory(DATA) {
  const CFG = window.SI_CONFIG;
  const $ = id => document.getElementById(id) || document.createElement("input");
  const on = (sel, ev, fn) => { const el = document.querySelector(sel); if (el) el.addEventListener(ev, fn); };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const gh = {
    file: () => `https://github.com/${CFG.repo}/blob/${CFG.branch}/${DATA_FILE}`,
    edit: () => `https://github.com/${CFG.repo}/edit/${CFG.branch}/${DATA_FILE}`,
    report: n => `https://github.com/${CFG.repo}/issues/new?title=${encodeURIComponent(n ? `Problem with ${n}` : "Problem with the partner directory")}&body=${encodeURIComponent((n ? `Organization: ${n}\n\n` : "") + "What is wrong or missing:\n\n\nCorrect information, with a source link if you have one:\n\n")}`,
  };
  const mailto = subject => `mailto:${CFG.contactEmail || "partners@canton.foundation"}?subject=${encodeURIComponent(subject)}`;
  $("contact").href = mailto("Help finding a partner to build on Canton");
  $("nav-edit").href = gh.edit(); $("foot-edit").href = gh.edit(); $("nav-report").href = gh.report(); $("foot-report").href = gh.report();

  if (!Array.isArray(DATA.orgs) || !DATA.orgs.length) {
    $("results").innerHTML = '<div class="empty">partners.json is empty.</div>';
    return;
  }
  const STAGES = ["Local / Designed", "Building", "Testnet", "Delivered demo / POC", "Live / Mainnet"];
  const STATIONS = [
    { label: "Building", stages: ["Local / Designed", "Building", "Testnet"] },
    { label: "Delivered", stages: ["Delivered demo / POC"] },
    { label: "Live", stages: ["Live / Mainnet"] },
  ];
  const STAGE_SHORT = { "Local / Designed": "Design", "Building": "Building", "Testnet": "TestNet", "Delivered demo / POC": "Delivered", "Live / Mainnet": "Live" };
  const SEGMENTS = ["Institutional", "DeFi & retail", "Infrastructure & nodes", "Developer education"];
  const SEG_CLASS = { "Institutional": "Institutional", "DeFi & retail": "DeFi", "Infrastructure & nodes": "Infra", "Developer education": "Edu" };
  const PROOF = ["In production", "Delivered", "In progress", "No tracked work"];
  const REGIONS = ["APAC", "Americas", "Europe", "MENA", "Global", "Not recorded"];
  const KINDS = ["SI", "Dev studio"];
  const CERT = [{ id: "certified", label: "Daml Certified" }];
  const CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.5l4.5-5"/></svg>';

  DATA.orgs.forEach(o => { o.projects = (o.projects || []).filter(p => STAGES.includes(p.stage)); });
  const proofOf = o => {
    const s = new Set(o.projects.map(p => p.stage));
    if (s.has("Live / Mainnet")) return "In production";
    if (s.has("Delivered demo / POC")) return "Delivered";
    if (["Testnet", "Building", "Local / Designed"].some(x => s.has(x))) return "In progress";
    return "No tracked work";
  };
  const orgs = DATA.orgs.map(o => {
    const counts = STATIONS.map(st => o.projects.filter(p => st.stages.includes(p.stage)).length);
    let reach = -1; counts.forEach((n, i) => { if (n) reach = i; });
    const proof = proofOf(o);
    const demos = Array.isArray(o.demos) ? o.demos : [];
    o.segments = Array.isArray(o.segments) ? o.segments : [];
    o.sources = Array.isArray(o.sources) ? o.sources : [];
    return Object.assign({}, o, {
      counts, reach, proof, demos, shipped: counts[1] + counts[2],
      institutionReady: o.segments.includes("Institutional") && (proof === "In production" || proof === "Delivered"),
      certified: o.damlCertified === true,
      desc: o.strengths || o.segmentBasis || o.typeDetail || "",
      haystack: [o.name, o.kind, o.typeDetail, o.region, o.regionDetail, o.roles, o.strengths, o.credibility, o.segmentBasis, o.segments.join(" "),
        ...demos, ...o.projects.map(p => `${p.name} ${p.description}`)].join(" ").toLowerCase(),
    });
  });

  const VIEWS = [
    { id: "all", label: "All partners", test: () => true },
    { id: "ready", label: "Institution-ready", test: o => o.institutionReady },
    { id: "live", label: "Live on MainNet", test: o => o.counts[2] > 0 },
    { id: "demos", label: "Can demo", test: o => o.demos.length > 0 },
  ];

  const SETS = ["kind", "segment", "proof", "cert"];
  const state = { view: "all", q: "", sort: "proof", region: "", kind: new Set(), segment: new Set(), proof: new Set(), cert: new Set(),
                  mode: "ai", ai: null /* { names: [...], reasons: {name: reason} } when an AI shortlist is applied */ };
  let currentOrg = null, lastFocus = null;

  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    state.view = "all";
    state.q = h.get("q") || "";
    state.sort = h.get("sort") === "name" ? "name" : "proof";
    state.region = REGIONS.includes(h.get("region")) ? h.get("region") : "";
    SETS.forEach(k => { state[k] = new Set((h.get(k) || "").split("|").filter(Boolean)); });
    return h.get("org");
  }
  function writeHash() {
    const h = new URLSearchParams();
    if (state.view !== "all") h.set("view", state.view);
    if (state.q) h.set("q", state.q);
    if (state.sort !== "proof") h.set("sort", state.sort);
    if (state.region) h.set("region", state.region);
    SETS.forEach(k => { if (state[k].size) h.set(k, [...state[k]].join("|")); });
    if (currentOrg) h.set("org", currentOrg);
    const s = h.toString();
    history.replaceState(null, "", s ? "#" + s : location.pathname + location.search);
  }

  const STOP = new Set("a an and are as at be based but by can do for from have i i'm im in is it looking me my need of on only or our partner partners so some that the their them they this to want we who with work would you".split(" "));
  function searchTerms(q) {
    return String(q || "").toLowerCase().split(/[^a-z0-9&'-]+/)
      .map(t => t.replace(/(ization|isation|ized|ised|izing|ising|ize|ise)$/, "i").replace(/s$/, ""))
      .filter(t => t.length > 1 && !STOP.has(t));
  }
  const hitCount = (o, terms) => terms.filter(t => o.haystack.includes(t)).length;
  function matches(o, skip) {
    const view = VIEWS.find(v => v.id === state.view);
    const terms = searchTerms(state.q);
    // One or two words must all match. A longer search (a typed sentence) needs two matching words,
    // and results are ranked by how many match.
    const need = terms.length <= 2 ? terms.length : 2;
    return (skip === "view" || view.test(o)) &&
      (!terms.length || hitCount(o, terms) >= need) &&
      (!state.region || o.region === state.region) &&
      (skip === "kind" || !state.kind.size || state.kind.has(o.kind)) &&
      (skip === "segment" || !state.segment.size || o.segments.some(s => state.segment.has(s))) &&
      (skip === "proof" || !state.proof.size || state.proof.has(o.proof)) &&
      (!state.cert.size || o.certified) &&
      (!state.ai || state.ai.names.includes(o.name));
  }
  function filtered() {
    const byName = (a, b) => a.name.localeCompare(b.name);
    const byProof = (a, b) => PROOF.indexOf(a.proof) - PROOF.indexOf(b.proof) || b.shipped - a.shipped ||
      b.projects.length - a.projects.length || byName(a, b);
    const byAI = (a, b) => state.ai.names.indexOf(a.name) - state.ai.names.indexOf(b.name);
    const terms = searchTerms(state.q);
    const byHits = (a, b) => hitCount(b, terms) - hitCount(a, terms) || byProof(a, b);
    const order = state.ai ? byAI : terms.length > 2 ? byHits : state.sort === "name" ? byName : byProof;
    return orgs.filter(o => matches(o)).sort(order);
  }

  function renderStats() {
    $("updated").textContent = DATA.updated ? `Directory updated ${DATA.updated}` : "";
  }
  function tabGroup(id, key, allLabel, values) {
    const btn = (v, label, on) => `<button type="button" class="tab" data-key="${key}" data-value="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
    $(id).innerHTML = btn("", allLabel, !state[key].size) + values.map(v => {
      const val = typeof v === "string" ? v : v.id, label = typeof v === "string" ? v : v.label;
      return btn(val, label, state[key].has(val));
    }).join("");
  }
  function renderFilters() {
    tabGroup("f-kind", "kind", "All types", KINDS);
    tabGroup("f-segment", "segment", "All clients", SEGMENTS);
    tabGroup("f-cert", "cert", "All teams", CERT);
    $("f-region").innerHTML = `<option value="">All regions</option>` + REGIONS.map(r => `<option ${state.region === r ? "selected" : ""}>${esc(r)}</option>`).join("");
    $("f-sort").value = state.sort;
  }

  const whereOf = o => o.region === "Not recorded" ? "" : (o.regionDetail || o.region);
  const certHTML = o => o.certified ? `<span class="cert">${CHECK}Daml Certified</span>` : "";
  function railHTML(o) {
    return `<div class="rail" style="--reach:${Math.max(o.reach, 0)}" role="img" aria-label="${esc(STATIONS.map((s, i) => `${s.label} ${o.counts[i]}`).join(", "))}">` +
      STATIONS.map((s, i) => {
        const n = o.counts[i];
        const cls = n ? "st on" : "st";
        return `<span class="${cls}"><i></i><em>${n ? `<b>${n}</b>` : ""}${s.label}</em></span>`;
      }).join("") + `</div>`;
  }
  function tagsHTML(o) {
    const t = o.segments.map(s => `<span class="tag ${SEG_CLASS[s]}">${esc(s)}</span>`);
    return t.length ? `<div class="tags">${t.join("")}</div>` : "";
  }
  function renderList() {
    const list = filtered();
    $("ai-clear").hidden = !state.ai;
    if (state.ai) $("ai-clear").textContent = `AI shortlist (${list.length}) ×`;
    if (!list.length) {
      $("results").innerHTML = `<div class="empty">No partner matches these filters.<br><button type="button" class="btn btn-ghost" data-reset>Clear filters</button></div>`;
      return;
    }
    $("results").innerHTML = list.map(o => {
      const sub = [o.kind, whereOf(o)].filter(Boolean).join(" · ");
      return `<article class="card">
        ${tagsHTML(o)}
        <div class="card-top"><div>
          <h3 class="card-name"><a href="#org=${encodeURIComponent(o.name)}" data-org="${esc(o.name)}">${esc(o.name)}</a></h3>
          <div class="card-sub">${esc(sub)}</div></div></div>
        ${o.certified ? `<div>${certHTML(o)}</div>` : ""}
        ${state.ai && state.ai.reasons[o.name] ? `<p class="card-why"><b>Why it fits:</b> ${esc(state.ai.reasons[o.name])}</p>` : ""}
        ${o.desc ? `<p class="card-desc">${esc(o.desc)}</p>` : ""}
        ${o.projects.length ? railHTML(o) : ""}
        <div class="card-foot"><span class="go" aria-hidden="true">View profile →</span>
          <span class="meta">${o.projects.length ? plural(o.projects.length, "project", "projects") : "No tracked work yet"}</span></div>
      </article>`;
    }).join("");
  }
  function render() { renderFilters(); renderList(); writeHash(); }

  // Profile
  const sec = (t, b) => b ? `<section class="sec"><h3>${esc(t)}</h3>${b}</section>` : "";
  const txt = t => t ? `<p>${esc(t)}</p>` : "";
  function projectsHTML(o) {
    if (!o.projects.length) return `<p class="soft">No projects logged yet.</p>`;
    return `<ul class="projects">${[...o.projects].sort((a, b) => STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage)).map(p => {
      const more = [p.description, p.timeline && `Timeline: ${p.timeline}`].filter(Boolean).map(t => t.replace(/\.+$/, "")).join(". ");
      return `<li><span class="pill${p.stage === "Live / Mainnet" ? " live" : p.stage === "Delivered demo / POC" ? " delivered" : ""}">${esc(STAGE_SHORT[p.stage])}</span>
        <div><div class="pj-name">${esc(p.name)}</div>${more ? `<div class="pj-more">${esc(more)}</div>` : ""}</div></li>`;
    }).join("")}</ul>`;
  }
  function openOrg(name, opener) {
    const o = orgs.find(x => x.name === name);
    if (!o) return;
    currentOrg = o.name; lastFocus = opener || document.activeElement;
    const where = [o.typeDetail || o.kind, whereOf(o)].filter(Boolean).join(" · ");
    $("drawer-body").innerHTML = `
      <div class="p-top"><div class="loc">${esc(where)}</div><h2 class="p-name" id="p-name">${esc(o.name)}</h2></div>
      ${o.certified ? `<div class="creds">${certHTML(o)}</div>` : ""}
      <dl class="facts">
        <div><dt>Proof of work</dt><dd>${esc(o.proof)}</dd></div>
        <div><dt>Institution-ready</dt><dd class="${o.institutionReady ? "yes" : ""}">${o.institutionReady ? "Yes" : "Not yet"}</dd></div>
        <div><dt>Daml certified</dt><dd class="${o.certified ? "yes" : ""}">${o.certified ? "Yes" : "Not yet"}</dd></div>
      </dl>
      ${o.projects.length ? `<div class="p-rail">${railHTML(o)}</div>` : ""}
      ${o.demos.length ? sec("Can demo on Canton", `<ul class="demos">${o.demos.map(d => `<li>${esc(d)}</li>`).join("")}</ul>`) : ""}
      ${sec("Work on Canton", projectsHTML(o))}
      ${sec("Client category", `<p>${esc(o.segments.join(", ") || "Not classified yet")}</p>${o.segmentBasis ? `<p class="soft">${esc(o.segmentBasis)}</p>` : ""}`)}
      ${sec("Role in the Canton ecosystem", o.roles ? txt(o.roles) : `<p class="soft">Not recorded yet.</p>`)}
      ${sec("Strengths", txt(o.strengths))}
      ${sec("Credibility outside Canton", txt(o.credibility))}
      ${sec("Sources", o.sources.length ? `<ul class="sources">${o.sources.map(u =>
        `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a></li>`).join("")}</ul>` : `<p class="soft">No public sources yet.</p>`)}`;
    $("p-actions").innerHTML =
      `<a class="btn btn-yellow" href="${esc(mailto("Introduction request: " + o.name))}">Request an introduction</a>` +
      `<a class="btn btn-ghost" href="${esc(gh.edit())}" target="_blank" rel="noopener" title="Opens partners.json. Find ${esc(o.name)} with Ctrl+F or Cmd+F.">Edit this profile</a>` +
      `<a class="btn btn-ghost" href="${esc(gh.report(o.name))}" target="_blank" rel="noopener">Report a problem</a>`;
    $("drawer").hidden = false; $("scrim").hidden = false;
    document.body.style.overflow = "hidden";
    $("drawer-body").scrollTop = 0; $("close").focus();
    writeHash();
  }
  function closeOrg() {
    $("drawer").hidden = true; $("scrim").hidden = true;
    document.body.style.overflow = ""; currentOrg = null; writeHash();
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  function exportCSV() {
    const cols = [["Organization", o => o.name], ["Type", o => o.kind], ["Region", o => o.regionDetail || o.region],
      ["Client category", o => o.segments.join("; ")], ["Proof of work", o => o.proof], ["Institution-ready", o => o.institutionReady ? "Yes" : "No"],
      ["Daml Certified", o => o.certified ? "Yes" : "No"],
      ["Projects live or delivered", o => o.shipped], ["Projects logged", o => o.projects.length], ["Demos", o => o.demos.join("; ")],
      ["Canton ecosystem roles", o => o.roles], ["Strengths", o => o.strengths],
      ["Credibility", o => o.credibility], ["Sources", o => o.sources.join(" ")]];
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [cols.map(c => q(c[0])).join(",")].concat(filtered().map(o => cols.map(c => q(c[1](o))).join(",")));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `canton-partner-directory-${DATA.updated || "export"}.csv`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function resetAll() {
    Object.assign(state, { view: "all", q: "", sort: "proof", region: "", ai: null });
    SETS.forEach(k => state[k].clear()); $("q").value = ""; render();
  }
  on(".toolbar", "click", e => {
    const b = e.target.closest(".tab[data-key]");
    if (!b) return;
    const set = state[b.dataset.key], v = b.dataset.value;
    const was = set.has(v);
    set.clear();
    if (v && !was) set.add(v);
    render();
  });
  $("f-region").addEventListener("change", e => { state.region = e.target.value; render(); });
  $("f-sort").addEventListener("change", e => { state.sort = e.target.value; render(); });
  $("reset").addEventListener("click", resetAll);
  let t;
  $("q").addEventListener("input", e => {
    if (state.mode !== "search") return;
    clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; render(); }, 120);
  });
  const PLACEHOLDER = {
    ai: "Who can build tokenized deposits for a bank in Korea?",
    search: "Search by partner, client, capability or project, e.g. custody, tokenized deposits",
  };
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".mode .tab").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    $("q").placeholder = PLACEHOLDER[mode];
    $("ask-btn").textContent = mode === "ai" ? "Ask" : "Search";
    $("ai-examples").hidden = mode !== "ai";
    if (mode === "ai") { state.q = ""; } else { $("ai-out").hidden = true; state.q = $("q").value.trim(); }
    render();
    $("q").focus();
  }
  on(".mode", "click", e => {
    const b = e.target.closest("button[data-mode]");
    if (b && b.dataset.mode !== state.mode) setMode(b.dataset.mode);
  });
  $("ai-examples").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    $("q").value = b.textContent;
    askAI(b.textContent);
  });
  $("ask-form").addEventListener("submit", e => {
    e.preventDefault();
    if (state.mode === "ai") askAI($("q").value.trim());
    else $("results").scrollIntoView({ behavior: "smooth" });
  });
  $("ai-clear").addEventListener("click", () => { state.ai = null; render(); });

  let lastAnswer = null;
  async function askAI(question) {
    const out = $("ai-out");
    if (question.length < 3) { $("q").focus(); return; }
    out.hidden = false;
    if (location.protocol === "file:") {
      out.innerHTML = `<p class="ai-error">AI search runs on the deployed site (it needs the server function). Use Keyword search when opening this file locally.</p>`;
      return;
    }
    $("ask-btn").disabled = true;
    out.innerHTML = `<div class="ai-thinking"><span class="dots"><i></i><i></i><i></i></span>Finding the best-fit partners…</div>`;
    try {
      const res = await fetch("/api/partner-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) throw new Error(data.error || `Request failed (${res.status})`);
      lastAnswer = data;
      renderAnswer(data);
    } catch (err) {
      out.innerHTML = `<p class="ai-error">${esc(err.message || "Something went wrong. Try again.")}</p>`;
    } finally {
      $("ask-btn").disabled = false;
    }
  }
  function renderAnswer(data) {
    const out = $("ai-out");
    const found = (data.matches || []).filter(m => orgs.some(o => o.name === m.name));
    if (!found.length) {
      out.innerHTML = `<p class="ai-note">${esc(data.note || "No partner in the directory clearly fits that. Try different wording, or browse the directory below.")}</p>`;
      return;
    }
    out.innerHTML = `
      <div class="ai-label">Suggested partners</div>
      <ol class="ai-list">${found.map((m, i) => `
        <li><span class="rank">${String(i + 1).padStart(2, "0")}</span>
          <div><div class="who">${esc(m.name)}</div><div class="why">${esc(m.reason)}</div></div>
          <button type="button" class="open" data-org="${esc(m.name)}">View profile →</button></li>`).join("")}</ol>
      ${data.note ? `<p class="ai-note">${esc(data.note)}</p>` : ""}
      <div class="ai-actions">
        <button type="button" class="btn btn-yellow" id="ai-show">Show these in the directory</button>
        <span class="ai-disclaimer">AI suggestions can be wrong. Check the profile before making an introduction.</span>
      </div>`;
    out.querySelector("#ai-show").addEventListener("click", () => {
      state.ai = { names: found.map(m => m.name), reasons: Object.fromEntries(found.map(m => [m.name, m.reason])) };
      state.view = "all"; state.q = ""; state.region = "";
      SETS.forEach(k => state[k].clear());
      render();
      $("results").scrollIntoView({ behavior: "smooth" });
    });
  }
  $("ai-out").addEventListener("click", e => {
    const b = e.target.closest("[data-org]");
    if (b) openOrg(b.dataset.org, b);
  });
  $("results").addEventListener("click", e => {
    if (e.target.closest("[data-reset]")) return resetAll();
    const b = e.target.closest("[data-org]");
    if (b) { e.preventDefault(); openOrg(b.dataset.org, b); }
  });
  $("export").addEventListener("click", exportCSV);
  $("close").addEventListener("click", closeOrg);
  $("scrim").addEventListener("click", closeOrg);
  document.addEventListener("keydown", e => {
    if ($("drawer").hidden) return;
    if (e.key === "Escape") closeOrg();
    if (e.key === "Tab") {
      const f = $("drawer").querySelectorAll("button, a[href]");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  const openLegend = () => { const d = document.getElementById("legend"); if (d && d.showModal) d.showModal(); };
  $("open-legend").addEventListener("click", openLegend);
  $("foot-legend").addEventListener("click", openLegend);

  const orgFromHash = readHash();
  if (state.q) { state.mode = "search"; setTimeout(() => setMode("search"), 0); }
  $("q").value = state.q;
  renderStats(); render();
  if (orgFromHash) openOrg(orgFromHash);
}
function startAddForm(DATA) {
  const GITHUB_REPO = window.SI_CONFIG.repo, GITHUB_BRANCH = window.SI_CONFIG.branch;
  const STAGES = ["Local / Designed", "Building", "Testnet", "Delivered demo / POC", "Live / Mainnet"];
  const g = id => document.getElementById(id);
  const dlg = g("add"), form = g("add-form"), projects = g("add-projects"), errors = g("add-errors"),
        done = g("add-done"), fields = g("add-fields"), foot = g("add-foot");
  if (!dlg || !form || !projects || !g("open-add")) return;
  const existing = new Set((DATA.orgs || []).map(o => String(o.name).trim().toLowerCase()));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function addProject() {
    const div = document.createElement("div");
    div.className = "proj";
    div.innerHTML = `<div class="proj__top"><strong>Project ${projects.children.length + 1}</strong><button type="button" class="link" data-remove>Remove</button></div>
      <div class="grid2">
        <label class="f"><span>Project or client</span><input type="text" data-p="name"></label>
        <label class="f"><span>Stage</span><select data-p="stage"><option value="">Choose</option>${STAGES.map(s => `<option>${s}</option>`).join("")}</select></label>
        <label class="f"><span>Timeline <i>(optional)</i></span><input type="text" data-p="timeline" placeholder="Q1 2027"></label>
        <label class="f"><span>What it is <i>(optional)</i></span><input type="text" data-p="description"></label>
      </div>`;
    projects.appendChild(div);
  }
  projects.addEventListener("click", e => {
    if (!e.target.matches("[data-remove]")) return;
    e.target.closest(".proj").remove();
    [...projects.children].forEach((p, i) => { p.querySelector("strong").textContent = `Project ${i + 1}`; });
  });
  g("add-project").addEventListener("click", addProject);
  function reset() { form.reset(); projects.innerHTML = ""; addProject(); errors.hidden = true; done.hidden = true; fields.hidden = false; foot.hidden = false; }
  g("open-add").addEventListener("click", () => { reset(); dlg.showModal(); form.elements.name.focus(); });
  dlg.addEventListener("click", e => { if (e.target.closest("[data-close]")) dlg.close(); });
  function collect() {
    const f = form.elements, v = k => f[k].value.trim(), problems = [];
    const org = {
      name: v("name"), kind: v("kind"), typeDetail: v("typeDetail"), region: v("region"), regionDetail: v("regionDetail"),
      segments: [...form.querySelectorAll('input[name="segments"]:checked')].map(c => c.value),
      segmentBasis: v("segmentBasis"), damlCertified: f.damlCertified.checked,
      roles: v("roles"), strengths: v("strengths"), credibility: v("credibility"), demos: [],
      sources: v("sources").split(/\s+/).filter(Boolean),
    };
    org.projects = [...projects.children].map(p => {
      const get = k => p.querySelector(`[data-p="${k}"]`).value.trim();
      return { name: get("name"), stage: get("stage"), timeline: get("timeline"), description: get("description") };
    }).filter(p => p.name || p.stage);
    if (!org.name) problems.push("Add the organization's name.");
    else if (existing.has(org.name.toLowerCase())) problems.push(`${org.name} is already in the directory. To change it, use Edit information.`);
    if (!org.kind) problems.push("Choose a type.");
    if (!org.region) problems.push("Choose a region.");
    if (!org.sources.length) problems.push("Add at least one public source link.");
    if (org.segments.length && !org.segmentBasis) problems.push("Say why you chose that client category.");
    org.sources.filter(u => !u.startsWith("https://")).forEach(u => problems.push(`Source links must start with https:// (check "${u}").`));
    org.projects.forEach((p, i) => { if (!p.name) problems.push(`Project ${i + 1} needs a name.`); if (!p.stage) problems.push(`Project ${i + 1} needs a stage.`); });
    return { org, problems };
  }
  form.addEventListener("submit", e => {
    e.preventDefault();
    const { org, problems } = collect();
    if (problems.length) {
      errors.innerHTML = `Fix these first:<ul>${problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`;
      errors.hidden = false; errors.scrollIntoView({ block: "nearest" }); return;
    }
    const json = JSON.stringify(org, null, 2).split("\n").map(l => "  " + l).join("\n") + ",\n";
    const url = `https://github.com/${GITHUB_REPO}/edit/${GITHUB_BRANCH}/partners.json`;
    fields.hidden = true; foot.hidden = true;
    done.innerHTML = `<h3>${esc(org.name)} is ready to add</h3>
      <ol><li>Click <strong>Copy the entry</strong>.</li>
      <li>Click <strong>Open partners.json</strong>. Put your cursor at the end of line 1 (the <code>[</code>), press Enter and paste.</li>
      <li>Click <strong>Commit changes</strong> and open a pull request. A check confirms the file is valid; once it's merged, the directory updates within a minute or two.</li></ol>
      <div class="actions"><button type="button" class="btn btn-yellow" id="add-copy">Copy the entry</button>
      <a class="btn btn-ghost" href="${esc(url)}" target="_blank" rel="noopener">Open partners.json</a>
      <button type="button" class="link" id="add-back">Go back and edit</button></div>
      <p class="hint">The entry, as it will be pasted:</p>
      <pre>${esc(json)}</pre>`;
    done.hidden = false;
    done.querySelector("#add-copy").addEventListener("click", ev => { navigator.clipboard.writeText(json).then(() => { ev.target.textContent = "Copied"; }); });
    done.querySelector("#add-back").addEventListener("click", () => { done.hidden = true; fields.hidden = false; foot.hidden = false; });
  });
}
