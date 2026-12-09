// Everything a reviewer might want to swap lives here — no redesign needed.
window.REPORT_CONFIG = {
  // Destinations are TBD with TinyFish. While `confirmed` is false the UI labels them as placeholders.
  ctas: {
    tryTinyFish: { url: "https://www.tinyfish.ai/", confirmed: false },
    fullDataset: { url: "https://www.tinyfish.ai/", confirmed: false },
    workflows: {
      dataset: { url: "https://www.tinyfish.ai/", confirmed: false },
      monitor: { url: "https://www.tinyfish.ai/", confirmed: false },
      research: { url: "https://www.tinyfish.ai/", confirmed: false }
    }
  },
  // Lead capture stays OFF until TinyFish confirms destination, owner, retention and consent copy.
  leadCapture: { enabled: false },
  // Analytics: events go to window.dataLayer (if present) and to the console when debug is on.
  analytics: { debug: true },
  dataUrl: "data/companies.json",
  previewRows: 10,

  // ---------------- Health check: DRAFT scoring model for client review ----------------
  // Score = sum of points for answered questions / (2 × answered) × 100, rounded.
  // Skipped questions never count against the user.
  healthCheck: {
    minAnswered: 3,
    // Illustrative editorial bands, not validated thresholds.
    zones: [
      { id: "green", label: "Green", min: 70, copy: "You have a solid view of your market. Keep your research current as you plan your next move.", workflow: "research" },
      { id: "yellow", label: "Yellow", min: 40, copy: "You have a starting point, but some signals could be clearer or more consistent.", workflow: "dataset" },
      { id: "red", label: "Red", min: 0, copy: "Several important signals are still unclear. Start by identifying the information that would help you decide what to do next.", workflow: "monitor" }
    ],
    questions: [
      { id: "demand", short: "Customer problem & demand", q: "How clear is the customer problem and demand?",
        opts: ["Regularly validated with customers", "Some evidence, needs more validation", "Still mostly an assumption"],
        action: { workflow: "research", title: "Research how customers describe the problem", how: "Search public forums, reviews and launch threads to see how buyers talk about the problem and the alternatives they use." } },
      { id: "competitors", short: "Competitors & alternatives", q: "How well do you understand competitors and alternatives?",
        opts: ["Sources reviewed regularly", "Occasional checks", "Little current information"],
        action: { workflow: "dataset", title: "Build a competitor dataset", how: "One row per competitor — category, positioning, pricing model, source link — so the landscape is in one table." } },
      { id: "pricing", short: "Positioning & pricing", q: "How clearly can you explain positioning and pricing?",
        opts: ["Documented and tested", "Defined, but not tested recently", "Still being worked out"],
        action: { workflow: "dataset", title: "Compare public pricing pages", how: "Pull plan names, price points and pricing models from competitors’ public pages into a structured table." } },
      { id: "tracking", short: "Tracking market changes", q: "How do you track important changes in your market?",
        opts: ["Defined sources, reviewed regularly", "Ad hoc manual checks", "No consistent process"],
        action: { workflow: "monitor", title: "Monitor the pages that matter", how: "Watch competitor pricing pages, changelogs and product pages and get notified when they change." } },
      { id: "milestone", short: "Next milestone readiness", q: "How prepared are you for your next business milestone?",
        opts: ["Clear goal and next steps", "Goal set, plan still developing", "Goal or next steps unclear"],
        action: { workflow: "research", title: "Run a sourced research pass for your next move", how: "Map the market, segment or region you’re planning for before committing to a plan." } }
    ],
    workflows: {
      dataset: { feature: "Structured datasets", title: "Build a structured dataset of relevant companies or pricing pages", cta: "workflows.dataset" },
      monitor: { feature: "Monitoring changes", title: "Set up monitoring for relevant public pages and market changes", cta: "workflows.monitor" },
      research: { feature: "Web research", title: "Use a research workflow to explore a new market or expansion opportunity", cta: "workflows.research" }
    }
  }
};
