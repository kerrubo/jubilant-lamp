// Shared helpers for every page.
window.LF = {
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  CP: 'Common practice',
  // Paid plan flag. Payments are not live yet: this returns false for everyone until the
  // M-Pesa payment step sets a verified plan. Do not unlock features any other way.
  paid() { try { return localStorage.getItem('lfk-plan') === 'paid'; } catch (e) { return false; } },
  // Loads a script once (used for the export libraries, which are only needed on download).
  load(src) {
    this._loads = this._loads || {};
    return this._loads[src] || (this._loads[src] = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = () => { delete this._loads[src]; no(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    }));
  },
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

// Warns people browsing inside WhatsApp, Facebook, Instagram, TikTok and similar apps,
// whose built-in browsers often block downloads and can lose saved work.
(() => {
  const ua = navigator.userAgent || '';
  const inApp = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|WhatsApp|Line\/|Snapchat|musical_ly|TikTok|BytedanceWebview|Twitter|LinkedInApp|GSA\/|; wv\)/i.test(ua);
  let dismissed = false; try { dismissed = sessionStorage.getItem('lfk-inapp') === '1'; } catch (e) {}
  if (!inApp || dismissed) return;
  const android = /Android/i.test(ua), url = location.href;
  const bar = document.createElement('div');
  bar.className = 'inapp'; bar.setAttribute('role', 'alert');
  const open = android
    ? `<a class="btn" href="intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end">Open in Chrome</a>`
    : '<span>Tap <b>···</b> or the share button, then <b>Open in Safari</b> (or your browser).</span>';
  bar.innerHTML = `<p><strong>You're browsing inside another app.</strong> Downloads may not work here, and work saved here may be lost. Open this page in your phone's browser.</p><div class="row">${open}<button type="button" data-a="copy">Copy link</button><button type="button" data-a="close" aria-label="Dismiss">Dismiss</button></div>`;
  bar.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'copy') { try { await navigator.clipboard.writeText(url); a.textContent = 'Link copied'; } catch (err) { a.textContent = url; } }
    if (a.dataset.a === 'close') { bar.remove(); try { sessionStorage.setItem('lfk-inapp', '1'); } catch (err) {} }
  });
  const add = () => document.body.prepend(bar);
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();

// Lets people install the site as a desktop or phone app (works once hosted on https).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
