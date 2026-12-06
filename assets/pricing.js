// Keeps the pricing section in line with the server: shows how many founder's-offer places are left,
// and switches to the regular prices automatically once the offer has ended (netlify/lib/launch.mjs).
// Without a connection the page keeps its built-in launch prices.
(async () => {
  const box = document.getElementById('pricing'); if (!box || !window.LFL) return;
  let c; try { c = await LFL.getConfig(); } catch (e) { return; }
  if (!c || !c.enabled || !c.launch || !c.prices) return;
  const money = (cur, n) => cur === 'KES' ? 'KSh ' + Number(n).toLocaleString('en-KE') : '$' + n;
  if (c.launch.active) {
    const left = box.querySelector('[data-launch-left]');
    if (left && c.launch.limit) left.textContent = ` · ${c.launch.remaining} of ${c.launch.limit} places left`;
    return;
  }
  box.querySelectorAll('[data-price]').forEach(el => { const p = c.prices[el.dataset.price]; if (p) el.textContent = money(el.dataset.cur, p[el.dataset.cur]); });
  box.querySelectorAll('[data-was],[data-launch-only]').forEach(el => el.remove());
  box.querySelectorAll('[data-launch-tag]').forEach(el => el.textContent = el.textContent.includes('popular') ? 'Most popular' : 'Pro');
  const b = box.querySelector('[data-launch]');
  if (b) { b.textContent = "The founder's launch offer has ended. Founders keep their launch price."; b.classList.add('ended'); }
})();
