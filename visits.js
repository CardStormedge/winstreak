// Visitor counter (Vercel Web Analytics): no cookies, no names. Numbers show in Vercel > winstreak > Analytics.
// Open /?me=1 once on your own phone or computer to leave that browser out. /?me=0 counts it again.
(() => {
  const K = 'eb-me', q = new URLSearchParams(location.search), me = q.get('me');
  let off = false;
  try { if (me === '1') localStorage.setItem(K, '1'); if (me === '0') localStorage.removeItem(K); off = localStorage.getItem(K) === '1'; } catch (e) { off = me === '1'; }
  if (me === '1' || me === '0') {
    const b = document.createElement('div');
    b.setAttribute('role', 'status');
    b.textContent = off ? "Done. Your visits on this device won't be counted." : 'Visits on this device are being counted.';
    b.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;z-index:200;max-width:480px;margin:0 auto;padding:16px 18px;border-radius:12px;background:#0f3a33;color:#fff;font:600 17px/1.35 system-ui,sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.4)';
    document.addEventListener('DOMContentLoaded', () => { document.body.append(b); setTimeout(() => b.remove(), 6000); });
    q.delete('me');
    history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash);
  }
  // Automated browsers (tests, the daily launch log) and the owner's devices don't count.
  if (off || navigator.webdriver) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  // Send the page only. Anything after ? or # (like a ticket being moved to a phone) stays private.
  window.va('beforeSend', e => ({ ...e, url: e.url.split(/[?#]/)[0] }));
  const s = document.createElement('script');
  s.defer = true; s.src = '/_vercel/insights/script.js';
  document.head.append(s);
})();
