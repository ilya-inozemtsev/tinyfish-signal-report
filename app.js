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
    if (!cta.confirmed && !a.classList.contains("btn-small") && !a.parentElement.classList.contains("cta-box")) {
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

    $("#hero-stat").textContent = `${noPrice}/${n}`;
    $("#hero-stat-text").textContent = "demo companies don’t publish a self-serve price.";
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

  // ---------- assessment ----------
  const QUESTIONS = [
    { id: "goal", q: "What are you trying to understand?", opts: [["landscape", "Market landscape"], ["competitors", "Competitor changes"], ["pricing", "Pricing"], ["other", "Something else"]] },
    { id: "how", q: "How do you collect this information today?", opts: [["manual", "Manually, tab by tab"], ["sheets", "Spreadsheets"], ["tools", "Existing tooling"], ["none", "Not yet"]] },
    { id: "freq", q: "How often does it change?", opts: [["weekly", "Weekly"], ["monthly", "Monthly"], ["occasionally", "Occasionally"], ["unsure", "Not sure"]] },
    { id: "hard", q: "What is hardest?", opts: [["finding", "Finding sources"], ["structuring", "Structuring the data"], ["changes", "Spotting changes"], ["sharing", "Sharing it internally"]] }
  ];
  const WORKFLOWS = {
    dataset: { feature: "Structured datasets", title: "Build a structured dataset", how: "List the companies and the fields you care about; get one row per company with a source link for every value.", cta: "workflows.dataset" },
    monitor: { feature: "Monitoring changes", title: "Set up a change monitor", how: "Point a monitor at the pages that matter (pricing, changelog, product pages) and get notified when they change.", cta: "workflows.monitor" },
    research: { feature: "Web search & research", title: "Start with a sourced research pass", how: "Search and read public pages to map who is out there before you decide which fields to track.", cta: "workflows.research" }
  };
  const LABEL = Object.fromEntries(QUESTIONS.flatMap((q) => q.opts.map(([v, l]) => [q.id + ":" + v, l])));

  function recommend(a) {
    const s = { dataset: 0, monitor: 0, research: 0 };
    const why = { dataset: [], monitor: [], research: [] };
    const add = (k, pts, reason) => { s[k] += pts; why[k].push(reason); };
    if (a.goal === "landscape") add("research", 2, "you’re mapping a market, which starts with finding who’s out there");
    if (a.goal === "competitors") add("monitor", 2, "you care about competitor changes, not just a snapshot");
    if (a.goal === "pricing") add("dataset", 2, "pricing compares best as one structured table");
    if (a.goal === "other") add("research", 1, "an open question is easiest to scope with a research pass first");
    if (a.how === "manual" || a.how === "sheets") add("dataset", 1, `you currently collect it ${a.how === "manual" ? "by hand" : "in spreadsheets"}, which a dataset replaces`);
    if (a.how === "none") add("research", 1, "you don’t have a process yet");
    if (a.freq === "weekly" || a.freq === "monthly") add("monitor", 2, `it changes ${a.freq}, so a one-off pull goes stale`);
    if (a.freq === "occasionally") add("dataset", 1, "it changes only occasionally, so a periodic snapshot is enough");
    if (a.hard === "finding") add("research", 2, "finding sources is your bottleneck");
    if (a.hard === "structuring") add("dataset", 2, "structuring the data is your bottleneck");
    if (a.hard === "changes") add("monitor", 2, "spotting changes is your bottleneck");
    if (a.hard === "sharing") add("dataset", 1, "a single sourced table is easier to share than notes");
    const top = Object.keys(s).sort((x, y) => s[y] - s[x])[0];
    return { key: top, reasons: why[top] };
  }

  let step = 0;
  const answers = {};
  let started = false;
  function renderStep() {
    const q = QUESTIONS[step];
    $("#quiz-steps").innerHTML = `
      <fieldset>
        <p class="step-count">Question ${step + 1} of ${QUESTIONS.length}</p>
        <legend>${esc(q.q)}</legend>
        <div class="options">${q.opts.map(([v, l]) => `
          <label class="opt"><input type="radio" name="${q.id}" value="${v}" ${answers[q.id] === v ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}
        </div>
      </fieldset>`;
    $("#quiz-bar").style.width = `${(step / QUESTIONS.length) * 100}%`;
    $("#quiz-back").hidden = step === 0;
    $("#quiz-next").textContent = step === QUESTIONS.length - 1 ? "See my workflow" : "Next";
    $("#quiz-next").disabled = !answers[q.id];
    $("#quiz-steps").querySelectorAll("input").forEach((i) => i.addEventListener("change", () => {
      answers[q.id] = i.value; $("#quiz-next").disabled = false;
      if (!started) { started = true; track("assessment_start"); }
    }));
  }
  $("#quiz").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!answers[QUESTIONS[step].id]) return;
    if (step < QUESTIONS.length - 1) { step++; renderStep(); $("#quiz-steps legend").focus?.(); $("#quiz-steps input")?.focus(); return; }
    showResult();
  });
  $("#quiz-back").addEventListener("click", () => { step = Math.max(0, step - 1); renderStep(); });

  function showResult() {
    const { key, reasons } = recommend(answers);
    const w = WORKFLOWS[key];
    $("#quiz-bar").style.width = "100%";
    const box = $("#quiz-result");
    box.innerHTML = `
      <span class="feature">${esc(w.feature)}</span>
      <h3>${esc(w.title)}</h3>
      <p>${esc(w.how)}</p>
      <p style="margin:14px 0 0"><strong>Why this fits your answers:</strong></p>
      <ul>${reasons.map((r) => `<li>${esc(r[0].toUpperCase() + r.slice(1))}.</li>`).join("")}</ul>
      <div class="actions">
        <a class="btn btn-primary" data-cta="${w.cta}" data-placement="assessment" href="#">Try this workflow in TinyFish</a>
        <button type="button" class="btn btn-ghost-light" id="quiz-restart">Start over</button>
      </div>
      <p class="fineprint">A suggestion for your research workflow, based only on your four answers. Not an assessment of your company.</p>`;
    box.hidden = false;
    box.querySelectorAll("[data-cta]").forEach(wireCta);
    $("#quiz-restart").addEventListener("click", () => {
      Object.keys(answers).forEach((k) => delete answers[k]); step = 0; started = false; box.hidden = true; renderStep(); $("#quiz-steps input").focus();
    });
    box.focus();
    track("assessment_complete", { recommendation: key }); // answers are not sent anywhere
  }
  renderStep();

  // ---------- share (no personal data in URLs) ----------
  const shareUrl = location.origin + location.pathname;
  $("#share-x").href = "https://x.com/intent/post?" + new URLSearchParams({ text: "The AI Startup Signal Report — explore what AI companies are building, charging and changing:", url: shareUrl });
  $("#share-x").addEventListener("click", () => track("share_click", { method: "x" }));
  $("#copy-link").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(shareUrl); $("#copy-status").textContent = "Link copied."; }
    catch { $("#copy-status").textContent = shareUrl; }
    track("share_click", { method: "copy" });
  });
})();
