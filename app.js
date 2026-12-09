(function () {
  "use strict";
  const CFG = window.REPORT_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- analytics (configurable, no provider wired) ----------
  function track(event, props = {}) {
    const payload = { event, ...props };
    if (Array.isArray(window.dataLayer)) window.dataLayer.push(payload);
    if (CFG.analytics.debug) console.info("[track]", payload);
  }
  track("report_view");

  // ---------- CTAs ----------
  function wireCta(a) {
    const key = a.dataset.cta;
    const cta = key.includes(".") ? key.split(".").reduce((o, k) => o && o[k], CFG.ctas) : CFG.ctas[key];
    if (!cta) return;
    a.href = cta.url;
    a.target = "_blank";
    a.rel = "noopener";
    if (!cta.confirmed && a.dataset.placement !== "header" && !a.parentElement.classList.contains("cta-box")) {
      const box = document.createElement("div");
      box.className = "cta-box";
      a.replaceWith(box);
      const n = document.createElement("span");
      n.className = "placeholder-note";
      n.textContent = "Destination TBD — placeholder link";
      box.append(a, n);
    }
    a.addEventListener("click", () => track("tinyfish_cta_click", { cta: key, placement: a.dataset.placement || "unknown" }));
  }
  document.querySelectorAll("[data-cta]").forEach(wireCta);

  // ---------- data ----------
  let DATA = null;
  fetch(CFG.dataUrl)
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { DATA = d; init(); })
    .catch(() => {
      $("#findings-list").innerHTML = `<div class="empty">Couldn’t load the dataset. Please refresh the page.</div>`;
      $("#preview-label").textContent = "Dataset unavailable right now.";
    });

  const price = (r) => r.starting_price === null ? `<span class="nf">Not publicly found</span>` : r.starting_price === 0 ? "$0 (free plan)" : `$${r.starting_price}/mo`;
  const priceText = (r) => r.starting_price === null ? "Not publicly found" : r.starting_price === 0 ? "$0 (free plan listed)" : `$${r.starting_price} / month`;
  const countBy = (rows, f) => rows.reduce((m, r) => (m[f(r)] = (m[f(r)] || 0) + 1, m), {});

  function init() {
    const recs = DATA.records;
    const m = DATA.meta;
    $("#scope-category").textContent = m.category_scope;
    $("#scope-count").textContent = `${recs.length} (demo)`;
    $("#scope-sources").textContent = "Public pages (planned)";
    $("#scope-updated").textContent = "Not collected yet";

    renderFindings(recs);
    setupExplore(recs);
  }

  // ---------- findings ----------
  function renderFindings(recs) {
    const n = recs.length;
    const noPrice = recs.filter((r) => r.starting_price === null).length;
    const byModel = Object.entries(countBy(recs, (r) => r.pricing_model)).sort((a, b) => b[1] - a[1]);
    const changes = recs.filter((r) => r.change);
    const max = Math.max(...byModel.map((x) => x[1]));

    $("#share-insight").textContent = `${noPrice} of ${n} demo companies don’t publish a self-serve price.`;

    const meta = `Sample: ${n} fictional records · Source: demo data · Collected: n/a`;
    const cards = [
      {
        title: `${noPrice} of ${n} hide the price`,
        body: "Share of companies whose lowest paid plan was not found on a public page. Counted as “Not publicly found”, never as zero.",
        viz: bars([["Not publicly found", noPrice], ["Public price", n - noPrice]], n, true),
        filter: { pricing: "" , q: "" , noPrice: true },
        link: "See these records"
      },
      {
        title: `${byModel[0][0]} leads, but models are mixed`,
        body: "How companies describe what they charge for: seats, usage, outcomes, or a sales conversation.",
        viz: bars(byModel, max),
        filter: { pricing: byModel[0][0] },
        link: `Filter to ${byModel[0][0]}`
      },
      {
        title: `${changes.length} public changes spotted`,
        body: "Example of what a monitor would surface: plan renames, new tiers, removed pricing pages.",
        viz: `<ul class="changes">${changes.slice(0, 4).map((r) => `<li><span>${esc(r.name)}</span> — ${esc(r.change)}</li>`).join("")}</ul>`,
        filter: { changed: true },
        link: "See changed records"
      }
    ];
    $("#findings-list").innerHTML = cards.map((c, i) => `
      <article class="finding">
        <div class="finding-top"><span class="finding-num">Finding ${String(i + 1).padStart(2, "0")}</span><span class="tag tag-demo">Illustrative</span></div>
        <h3>${esc(c.title)}</h3>
        <p>${esc(c.body)}</p>
        ${c.viz}
        <div class="btn-row"><button class="linklike" type="button" data-finding="${i}">${esc(c.link)} →</button></div>
        <p class="meta">${esc(meta)}</p>
      </article>`).join("");
    document.querySelectorAll("[data-finding]").forEach((b) => b.addEventListener("click", () => {
      applyFilter(cards[+b.dataset.finding].filter);
      $("#explore").scrollIntoView();
      $("#q").focus({ preventScroll: true });
    }));
  }
  function bars(entries, max, alt) {
    return `<ul class="bars" role="list">${entries.map(([k, v], i) => `
      <li class="bar"><span>${esc(k)}</span>
        <span class="bar-track" role="img" aria-label="${esc(k)}: ${v}"><span class="bar-fill${alt && i ? " alt" : ""}" style="width:${(v / max) * 100}%"></span></span>
        <b>${v}</b></li>`).join("")}</ul>`;
  }

  // ---------- explore ----------
  const state = { q: "", category: "", pricing: "", noPrice: false, changed: false };
  let recsAll = [];
  function setupExplore(recs) {
    recsAll = recs;
    const fill = (sel, vals) => vals.sort().forEach((v) => sel.add(new Option(v, v)));
    fill($("#f-category"), [...new Set(recs.map((r) => r.category))]);
    fill($("#f-pricing"), [...new Set(recs.map((r) => r.pricing_model))]);

    let t;
    $("#q").addEventListener("input", (e) => {
      state.q = e.target.value.trim().toLowerCase(); clearSpecial(); render();
      clearTimeout(t); t = setTimeout(() => state.q && track("dataset_search"), 600);
    });
    $("#f-category").addEventListener("change", (e) => { state.category = e.target.value; clearSpecial(); render(); track("dataset_filter", { field: "category" }); });
    $("#f-pricing").addEventListener("change", (e) => { state.pricing = e.target.value; clearSpecial(); render(); track("dataset_filter", { field: "pricing_model" }); });

    $("#method-toggle").addEventListener("click", (e) => {
      const open = e.target.getAttribute("aria-expanded") === "true";
      e.target.setAttribute("aria-expanded", String(!open));
      $("#method").hidden = open;
    });
    render();
  }
  function clearSpecial() { state.noPrice = false; state.changed = false; }
  function applyFilter(f) {
    Object.assign(state, { q: "", category: "", pricing: "", noPrice: false, changed: false }, f);
    $("#q").value = state.q; $("#f-category").value = state.category; $("#f-pricing").value = state.pricing;
    render();
    track("dataset_filter", { field: "finding" });
  }
  function filtered() {
    return recsAll.filter((r) =>
      (!state.q || (r.name + " " + r.domain + " " + r.category + " " + r.description).toLowerCase().includes(state.q)) &&
      (!state.category || r.category === state.category) &&
      (!state.pricing || r.pricing_model === state.pricing) &&
      (!state.noPrice || r.starting_price === null) &&
      (!state.changed || !!r.change));
  }
  function render() {
    const rows = filtered();
    const shown = rows.slice(0, CFG.previewRows);
    $("#preview-label").innerHTML = `Preview of <strong>${shown.length}</strong> of ${recsAll.length} <strong>illustrative</strong> records. Real launch: verified records only, each linked to its source.`;
    const extra = state.noPrice ? " · showing: price not publicly found" : state.changed ? " · showing: records with a public change" : "";
    $("#result-count").textContent = `${rows.length} match${rows.length === 1 ? "" : "es"}${rows.length > shown.length ? ` — showing first ${shown.length}` : ""}${extra}`;
    $("#empty").hidden = rows.length > 0;
    $(".table-wrap").hidden = rows.length === 0;
    $("#data-table tbody").innerHTML = shown.map((r) => `
      <tr>
        <td><div class="co"><span class="co-mark" aria-hidden="true">${esc(r.name[0])}</span><div>${esc(r.name)}<small>${esc(r.domain)}</small></div></div></td>
        <td>${esc(r.category)}</td>
        <td>${esc(r.pricing_model)}</td>
        <td>${price(r)}</td>
        <td><button class="open-btn" type="button" data-open="${esc(r.domain)}" aria-label="Open record: ${esc(r.name)}">Open</button></td>
      </tr>`).join("");
    document.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openRecord(b.dataset.open)));
  }
  function openRecord(domain) {
    const r = recsAll.find((x) => x.domain === domain);
    if (!r) return;
    const F = DATA.fields;
    $("#record-body").innerHTML = `
      <div class="rec">
        <span class="tag tag-demo">Illustrative record</span>
        <h3 id="record-title" style="font-family:var(--serif);font-size:28px;margin:12px 0 4px">${esc(r.name)}</h3>
        <p class="muted" style="margin:0">${esc(r.description)}</p>
        <dl>
          <dt>${F.domain}</dt><dd><code>${esc(r.domain)}</code></dd>
          <dt>${F.category}</dt><dd>${esc(r.category)}</dd>
          <dt>${F.pricing_model}</dt><dd>${esc(r.pricing_model)}</dd>
          <dt>${F.starting_price}</dt><dd>${esc(priceText(r))}</dd>
          <dt>${F.free_tier}</dt><dd>${r.free_tier ? "Yes" : "Not found"}</dd>
          <dt>${F.change}</dt><dd>${r.change ? esc(r.change) : "None observed"}</dd>
          <dt>${F.source_url}</dt><dd>${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(r.source_url)}</a>` : "Demo record — no source (real records will link to the public page)"}</dd>
          <dt>${F.last_checked}</dt><dd>${r.last_checked === "demo" ? "Not checked — demo data" : esc(r.last_checked)}</dd>
        </dl>
      </div>`;
    const d = $("#record");
    d.showModal();
    track("company_record_open", { domain: r.domain });
  }
  $("#record").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  // ---------- health check (core) ----------
  const HC = CFG.healthCheck;
  const QS = HC.questions;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const POINTS = [2, 1, 0];

  // Pure scoring — exposed on window.__hc for testing against known answer combinations.
  function scoreAnswers(answers) {
    const answered = QS.filter((q) => typeof answers[q.id] === "number");
    if (answered.length < HC.minAnswered) return { enough: false, answered: answered.length };
    const sum = answered.reduce((s, q) => s + answers[q.id], 0);
    const score = Math.round((sum / (2 * answered.length)) * 100);
    const zone = HC.zones.find((z) => score >= z.min);
    return { enough: true, answered: answered.length, score, zone };
  }
  const zoneFor = (score) => HC.zones.find((z) => score >= z.min);
  window.__hc = { scoreAnswers };

  function dialSVG(score, zoneId) {
    const r = 52, c = 2 * Math.PI * r, frac = Math.max(0, Math.min(100, score)) / 100;
    return `<svg viewBox="0 0 128 128" class="dial-svg z-${zoneId}">
      <circle cx="64" cy="64" r="${r}" class="dial-track"/>
      <circle cx="64" cy="64" r="${r}" class="dial-fill" stroke-dasharray="${c * frac} ${c}" transform="rotate(-90 64 64)"/>
      <text x="64" y="66" class="dial-num">${score}</text><text x="64" y="86" class="dial-of">/ 100</text></svg>`;
  }
  document.querySelectorAll(".dial[data-score]").forEach((el) => {
    const s = +el.dataset.score; el.innerHTML = dialSVG(s, zoneFor(s).id);
  });
  const bandHTML = (score) => `<div class="band" aria-hidden="true">${[...HC.zones].reverse().map((z, i, arr) =>
    `<span class="b-${z.id}">${z.label} ${z.min}–${i < arr.length - 1 ? arr[i + 1].min - 1 : 100}</span>`).join("")}<i style="left:${score}%"></i></div>`;

  $("#how-list").innerHTML = [
    `Five questions, each worth 2, 1 or 0 points. You can skip any of them — <strong>skipped questions never count against you</strong>.`,
    `Score = points earned ÷ (2 × questions answered) × 100, rounded. You need at least ${HC.minAnswered} answers for a score.`,
    `Zones: ${HC.zones.map((z, i) => `${z.label} ${z.min}–${i ? HC.zones[i - 1].min - 1 : 100}`).join(", ")}. These bands are illustrative editorial choices, not validated thresholds.`,
    `It measures how clearly you see and respond to selected market signals. It is not a measure of solvency, financial health or investment quality, and it is not combined with funding, sentiment or any other external data.`,
    `Recommendations respond to your weakest answer and your zone.`
  ].map((t) => `<li>${t}</li>`).join("");

  const hc = { step: "company", company: { name: "", domain: "" }, match: null, matchOk: false, answers: {}, started: false };
  const body = $("#hc-body");
  const total = QS.length + 1;
  const setBar = (n) => { $("#hc-bar").style.width = `${(n / total) * 100}%`; };
  const start = () => { if (!hc.started) { hc.started = true; track("assessment_start"); } };
  const normDomain = (d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];

  function findMatch() {
    if (!DATA) return null;
    const d = normDomain(hc.company.domain), n = hc.company.name.trim().toLowerCase();
    return DATA.records.find((r) => (d && r.domain === d) || (n && r.name.toLowerCase() === n)) || null;
  }

  function renderCompany() {
    setBar(0);
    body.innerHTML = `
      <p class="step-count">Step 1 of ${total} · optional</p>
      <h3 class="q-title">Which company are you checking?</h3>
      <p class="muted small">Optional. Used only to label your result on this page. Nothing is looked up live in this prototype.</p>
      <div class="co-fields">
        <label class="field"><span>Company name</span><input id="hc-name" autocomplete="organization" value="${esc(hc.company.name)}" placeholder="e.g. Acme AI"></label>
        <label class="field"><span>Domain</span><input id="hc-domain" inputmode="url" autocomplete="url" value="${esc(hc.company.domain)}" placeholder="e.g. acme.ai"></label>
      </div>
      <div class="quiz-nav">
        <button type="button" class="linklike" id="hc-skipco">Continue without a company</button>
        <button type="button" class="btn btn-primary" id="hc-co-next">Start the check</button>
      </div>`;
    const go = (useCo) => {
      hc.company = useCo ? { name: $("#hc-name").value.trim(), domain: $("#hc-domain").value.trim() } : { name: "", domain: "" };
      start();
      hc.match = useCo ? findMatch() : null; hc.matchOk = false;
      if (hc.match) renderMatch(); else goQ(0);
    };
    $("#hc-co-next").addEventListener("click", () => go(true));
    $("#hc-skipco").addEventListener("click", () => go(false));
    body.querySelectorAll("input").forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") go(true); }));
  }

  function renderMatch() {
    const r = hc.match;
    body.innerHTML = `
      <p class="step-count">Step 1 of ${total} · confirm</p>
      <h3 class="q-title">Is this your company?</h3>
      <div class="match"><span class="co-mark" aria-hidden="true">${esc(r.name[0])}</span><div><b>${esc(r.name)}</b><small>${esc(r.domain)} · ${esc(r.category)}</small></div><span class="tag tag-demo">Demo record</span></div>
      <p class="muted small">Matched against the illustrative demo dataset. If you confirm, its demo fields appear next to your result, kept separate from your answers.</p>
      <div class="quiz-nav">
        <button type="button" class="btn btn-ghost" id="hc-no">No, continue without it</button>
        <button type="button" class="btn btn-primary" id="hc-yes">Yes, that’s us</button>
      </div>`;
    $("#hc-yes").addEventListener("click", () => { hc.matchOk = true; goQ(0); });
    $("#hc-no").addEventListener("click", () => { hc.matchOk = false; goQ(0); });
  }

  function goQ(i) { hc.step = i; renderQ(i); const f = body.querySelector("input:checked") || body.querySelector("input"); f && f.focus(); }
  function renderQ(i) {
    const q = QS[i];
    const cur = hc.answers[q.id];
    setBar(i + 1);
    body.innerHTML = `
      <fieldset>
        <p class="step-count">Question ${i + 1} of ${QS.length}</p>
        <legend class="q-title">${esc(q.q)}</legend>
        <div class="options">
          ${q.opts.map((l, k) => `<label class="opt"><input type="radio" name="hc-${q.id}" value="${POINTS[k]}" ${cur === POINTS[k] ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}
          <label class="opt opt-skip"><input type="radio" name="hc-${q.id}" value="skip" ${cur === null ? "checked" : ""}><span>Not sure / skip</span></label>
        </div>
      </fieldset>
      <div class="quiz-nav">
        <button type="button" class="btn btn-ghost" id="hc-back">Back</button>
        <button type="button" class="btn btn-primary" id="hc-next" ${cur === undefined ? "disabled" : ""}>${i === QS.length - 1 ? "See my result" : "Next"}</button>
      </div>`;
    body.querySelectorAll("input").forEach((inp) => inp.addEventListener("change", () => {
      hc.answers[q.id] = inp.value === "skip" ? null : +inp.value;
      $("#hc-next").disabled = false; start();
    }));
    $("#hc-back").addEventListener("click", () => i === 0 ? (hc.match ? renderMatch() : renderCompany()) : goQ(i - 1));
    $("#hc-next").addEventListener("click", () => i < QS.length - 1 ? goQ(i + 1) : finish());
  }

  function finish() {
    const res = scoreAnswers(hc.answers);
    setBar(total);
    if (!res.enough) {
      const firstSkipped = QS.findIndex((q) => typeof hc.answers[q.id] !== "number");
      body.innerHTML = `
        <h3 class="q-title">Not enough information for a score</h3>
        <p>You answered ${res.answered} of ${QS.length} questions. A score needs at least ${HC.minAnswered} answers — skipped questions are never counted against you, so we won’t guess.</p>
        <div class="quiz-nav">
          <a class="btn btn-ghost" href="#findings">Explore the report instead</a>
          <button type="button" class="btn btn-primary" id="hc-more">Answer more questions</button>
        </div>`;
      $("#hc-more").addEventListener("click", () => goQ(Math.max(0, firstSkipped)));
      $("#hc-more").focus();
      return;
    }
    body.innerHTML = `<div class="calc" role="status"><span class="spinner" aria-hidden="true"></span>Calculating from your answers…</div>`;
    setTimeout(() => showResult(res), reduceMotion ? 0 : 900);
  }

  function actionsFor(res) {
    const out = [];
    const answered = QS.filter((q) => typeof hc.answers[q.id] === "number");
    const weakest = answered.reduce((w, q) => (!w || hc.answers[q.id] < hc.answers[w.id] ? q : w), null);
    if (weakest && hc.answers[weakest.id] < 2) {
      const chosen = weakest.opts[POINTS.indexOf(hc.answers[weakest.id])];
      out.push({ ...weakest.action, why: `Your weakest signal is “${weakest.short}” — you answered “${chosen}”.` });
    }
    const zw = HC.workflows[res.zone.workflow];
    if (!out.some((a) => a.workflow === res.zone.workflow)) {
      out.push({ workflow: res.zone.workflow, title: zw.title, how: "", why: `Suggested for the ${res.zone.label} zone.` });
    }
    out.push({ workflow: null, title: "See how other AI companies price and position", how: "Browse the report and dataset below (demo data in this prototype).", why: "Useful context for any zone." });
    return out.slice(0, 3);
  }

  function showResult(res) {
    const box = $("#hc-result");
    const name = hc.company.name || (hc.matchOk ? hc.match.name : "");
    const rows = QS.map((q) => {
      const v = hc.answers[q.id];
      const ans = typeof v === "number" ? q.opts[POINTS.indexOf(v)] : null;
      return `<li class="bd-row"><span class="bd-q">${esc(q.short)}</span>
        ${ans ? `<span class="bd-a">${esc(ans)}</span><span class="bd-pts" aria-label="${v} of 2 points">${"●".repeat(v)}${"○".repeat(2 - v)}</span>` : `<span class="bd-a muted">Skipped — not counted</span><span class="bd-pts">—</span>`}</li>`;
    }).join("");
    const acts = actionsFor(res);
    const signals = hc.matchOk ? `
      <dl class="sig-list">
        <dt>Category</dt><dd>${esc(hc.match.category)}</dd>
        <dt>Pricing model</dt><dd>${esc(hc.match.pricing_model)}</dd>
        <dt>Lowest public paid plan</dt><dd>${esc(priceText(hc.match))}</dd>
        <dt>Recent public change</dt><dd>${hc.match.change ? esc(hc.match.change) : "None observed"}</dd>
      </dl>
      <p class="fineprint-dark">Demo record, not real evidence. At launch each field links to its public source with a date. These signals do not change your score.</p>`
      : `<p class="muted small">${hc.company.domain || hc.company.name ? "No matching record, and live lookup isn’t connected in this prototype." : "No company supplied."} A live TinyFish lookup will be shown here only once it’s connected and tested — with source links and dates, kept separate from your answers.</p>`;

    box.innerHTML = `
      <div class="res-card z-${res.zone.id}">
        <div class="res-top"><span class="tag tag-demo">Illustrative self-assessment</span>${name ? `<span class="hp-company">${esc(name)}</span>` : ""}</div>
        <div class="res-main">
          <div class="dial dial-lg">${dialSVG(res.score, res.zone.id)}</div>
          <div>
            <p class="hp-label">Your self-reported signal readiness</p>
            <p class="zone-pill zone-${res.zone.id}">${esc(res.zone.label)} zone</p>
            <p class="res-copy">${esc(res.zone.copy)}</p>
            <p class="muted small">Based on ${res.answered} of ${QS.length} questions answered. Computed only from your answers.</p>
          </div>
        </div>
        ${bandHTML(res.score)}
      </div>

      <div class="res-grid">
        <div class="res-panel">
          <h3>Your answers <span class="src-tag">Self-reported</span></h3>
          <ul class="breakdown">${rows}</ul>
        </div>
        <div class="res-panel">
          <h3>Public signals found <span class="src-tag src-pub">Public sources${hc.matchOk ? " · demo" : ""}</span></h3>
          ${signals}
        </div>
      </div>

      <h3 class="res-h">What to do next</h3>
      <div class="actions-list">
        ${acts.map((a) => {
          const w = a.workflow ? HC.workflows[a.workflow] : null;
          return `<article class="act">
            ${w ? `<span class="feature">${esc(w.feature)}</span>` : `<span class="feature feature-alt">Report</span>`}
            <h4>${esc(a.title)}</h4>
            ${a.how ? `<p>${esc(a.how)}</p>` : ""}
            <p class="why">${esc(a.why)}</p>
            ${w ? `<a class="btn btn-primary btn-small" data-cta="${w.cta}" data-placement="result" href="#">Try this workflow in TinyFish</a>` : `<a class="btn btn-ghost btn-small" href="#findings">Explore the report</a>`}
          </article>`;
        }).join("")}
      </div>

      <div class="lead-box">
        <h3>Get the research updates</h3>
        <p class="muted small">Coming soon. Email capture is disabled in this prototype until TinyFish confirms where leads go, who owns them and the consent copy. No email is needed to see your result.</p>
      </div>

      <div class="res-share">
        <h3>Share your result?</h3>
        <p class="muted small">Optional. The card shows only the title, score and zone${name ? " — and your company name if you tick the box" : ""}. Your answers are never included.</p>
        <button type="button" class="btn btn-ghost" id="hc-share-open">Preview share card</button>
        <div id="hc-share" hidden>
          ${name ? `<label class="check"><input type="checkbox" id="hc-incl"> Include “${esc(name)}” on the card</label>` : ""}
          <canvas id="hc-canvas" width="1200" height="630" role="img" aria-label="Share card preview"></canvas>
          <div class="share-actions">
            <a class="btn btn-primary" id="hc-x" target="_blank" rel="noopener noreferrer" href="#">Share on X</a>
            <button type="button" class="btn btn-ghost" id="hc-dl">Download card</button>
          </div>
        </div>
      </div>

      <button type="button" class="linklike" id="hc-restart">Start over</button>`;
    box.hidden = false;
    box.querySelectorAll("[data-cta]").forEach(wireCta);
    body.innerHTML = `<p class="muted">Done — your result is below.</p>`;
    box.focus({ preventScroll: true });
    box.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    track("assessment_complete", { zone: res.zone.id, answered: res.answered }); // no answers, no company

    const draw = () => { if ($("#hc-share").hidden) return; drawCard(res, $("#hc-incl")?.checked ? name : ""); };
    redraw = draw;
    $("#hc-share-open").addEventListener("click", (e) => { $("#hc-share").hidden = false; e.target.hidden = true; draw(); track("share_click", { method: "result_preview" }); });
    $("#hc-incl")?.addEventListener("change", draw);
    $("#hc-dl").addEventListener("click", () => {
      const a = document.createElement("a"); a.download = "ai-startup-health-check.png"; a.href = $("#hc-canvas").toDataURL("image/png"); a.click();
      track("share_click", { method: "download_card" });
    });
    $("#hc-x").addEventListener("click", () => track("share_click", { method: "x_result" }));
    $("#hc-restart").addEventListener("click", () => {
      Object.assign(hc, { company: { name: "", domain: "" }, match: null, matchOk: false, answers: {}, started: false });
      box.hidden = true; renderCompany(); $("#check").scrollIntoView(); $("#hc-name").focus();
    });
  }

  const fishImg = new Image(); fishImg.src = "assets/tf-icon.svg";
  const samImg = new Image(); samImg.src = "assets/unfair-icon.png";
  const ZC = { green: "#2fb36d", yellow: "#f2b01e", red: "#ef5b4c" };
  function drawCard(res, name) {
    const cv = $("#hc-canvas"), x = cv.getContext("2d");
    x.fillStyle = "#17130f"; x.fillRect(0, 0, 1200, 630);
    x.fillStyle = "#fecb8b"; x.font = "600 24px ui-monospace, Menlo, monospace"; x.fillText("SELF-ASSESSMENT · ILLUSTRATIVE PROTOTYPE", 70, 90);
    x.fillStyle = "#fff"; x.font = "600 64px Georgia, serif"; x.fillText("The AI Startup Health Check", 70, 175);
    if (name) { x.fillStyle = "#e8e0d6"; x.font = "500 38px -apple-system, Helvetica, Arial, sans-serif"; x.fillText(name.slice(0, 40), 70, 240); }
    // dial
    const cx = 230, cy = 420, r = 120;
    x.lineWidth = 26; x.strokeStyle = "#3a332c"; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = ZC[res.zone.id]; x.lineCap = "round"; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * res.score / 100); x.stroke();
    x.fillStyle = "#fff"; x.textAlign = "center"; x.font = "600 92px Georgia, serif"; x.fillText(String(res.score), cx, cy + 22);
    x.font = "500 26px -apple-system, Helvetica, Arial, sans-serif"; x.fillStyle = "#b9afa3"; x.fillText("/ 100", cx, cy + 62);
    x.textAlign = "left";
    x.fillStyle = ZC[res.zone.id]; x.font = "700 52px -apple-system, Helvetica, Arial, sans-serif"; x.fillText(`${res.zone.label} zone`, 420, 390);
    x.fillStyle = "#e8e0d6"; x.font = "500 30px -apple-system, Helvetica, Arial, sans-serif"; x.fillText("Self-reported signal readiness", 420, 440);
    x.fillStyle = "#b9afa3"; x.font = "500 24px -apple-system, Helvetica, Arial, sans-serif"; x.fillText("Not a financial or investment rating", 420, 480);
    try { x.drawImage(fishImg, 960, 520, 64, 60); x.imageSmoothingEnabled = false; x.drawImage(samImg, 1060, 506, 80, 80); x.imageSmoothingEnabled = true; } catch (e) { /* images not ready */ }
    x.fillStyle = "#fff"; x.font = "600 26px -apple-system, Helvetica, Arial, sans-serif"; x.textAlign = "right"; x.fillText("TinyFish × unfair", 940, 560); x.textAlign = "left";
    const text = `${name ? name + "’s" : "My AI startup’s"} self-reported signal readiness: ${res.score}/100 (${res.zone.label} zone). Take the AI Startup Health Check:`;
    $("#hc-x").href = "https://x.com/intent/post?" + new URLSearchParams({ text, url: location.origin + location.pathname });
  }
  let redraw = null;
  [fishImg, samImg].forEach((im) => im.addEventListener("load", () => redraw && redraw()));

  renderCompany();
  $("#hero-check").addEventListener("click", () => setTimeout(() => $("#hc-name")?.focus({ preventScroll: true }), 400));

  // ---------- share (no personal data in URLs) ----------
  const shareUrl = location.origin + location.pathname;
  $("#share-x").href = "https://x.com/intent/post?" + new URLSearchParams({ text: "The AI Startup Health Check — explore the signals, get your score, see what to do next:", url: shareUrl });
  $("#share-x").addEventListener("click", () => track("share_click", { method: "x" }));
  $("#copy-link").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(shareUrl); $("#copy-status").textContent = "Link copied."; }
    catch { $("#copy-status").textContent = shareUrl; }
    track("share_click", { method: "copy" });
  });
})();
