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
  previewRows: 10
};
