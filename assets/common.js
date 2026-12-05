// Shared helpers for every page.
window.LF = {
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  CP: 'Common practice',
  // Paid plan flag. Payments are not live yet: this returns false for everyone until the
  // M-Pesa payment step sets a verified plan. Do not unlock features any other way.
  paid() { try { return localStorage.getItem('lfk-plan') === 'paid'; } catch (e) { return false; } },
  // Loads the indicator library from data/indicators.json (edit that file to change indicators).
  async lib() {
    if (this._lib) return this._lib;
    const r = await fetch('data/indicators.json');
    if (!r.ok) throw new Error('Could not load indicators');
    return (this._lib = await r.json());
  }
};

// Labels each cell of a .stack table with its column name, for the phone layout.
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0, p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, {childList: true, subtree: true});

// Lets people install the site as a desktop or phone app (works once hosted on https).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
