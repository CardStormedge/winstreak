// WinStreak game simulator: the screen you watch. index.html loads this the first time VS is tapped.
// The math lives in lib/sim.js. This file only draws it.
import { LEAGUE, rng, aim, extras, teamSplits, slotOf, simulate, playGame, footballPlays, typicalSeed, betProb, fairProb, marginBins, sharpProb, slipPicks, verdict } from './lib/sim.js';
import { explainMove, timeline } from './lib/moves.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const pct = p => Math.round(p * 100) + '%';
const p1 = p => (Math.round(p * 1000) / 10).toFixed(1) + '%';
const sgn = x => (x > 0 ? '+' : x < 0 ? '−' : '') + (Math.round(Math.abs(x) * 10) / 10);
const ordinal = n => ['1st', '2nd', '3rd', '4th'][n - 1] || n + 'th';
const GAMES = 10000;

const CSS = `
#sim{position:fixed;inset:0;z-index:60;background:#070a1c;color:#eef1fb;display:none;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;font:16px/1.45 Barlow,system-ui,sans-serif;color-scheme:dark}
#sim.on{display:block}html.simo,html.simo body{overflow:hidden}
#sim *{box-sizing:border-box}#sim .in{max-width:920px;margin:0 auto;padding-bottom:calc(36px + env(safe-area-inset-bottom))}
#sim h2,#sim h3{font-family:"Barlow Condensed",sans-serif;font-weight:700;line-height:1.1;margin:0;font-style:normal;color:#fff}
#sim .top{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 14px 8px;position:sticky;top:0;z-index:3;background:#070a1c}
#sim .top h2{font-size:22px;flex:1;min-width:0}#sim .top h2 small{display:block;font:500 13px/1.3 Barlow,sans-serif;color:#a3acc9}
#sim button{font:600 16px/1 Barlow,sans-serif;color:#fff;background:#1a2146;border:1px solid #36407a;border-radius:10px;min-height:44px;padding:0 14px;cursor:pointer;white-space:nowrap}
#sim button:focus-visible{outline:3px solid #ffc531;outline-offset:2px}#sim button[aria-pressed=true]{background:#eef1fb;color:#0b1033;border-color:#eef1fb}
#sim .go{background:#ff5a1f;border-color:#ff5a1f;color:#1a0b05}#sim .x{min-width:44px;padding:0;font-size:20px}
#sim .sb{display:grid;grid-template-columns:1fr auto 1fr;align-items:stretch;background:#0e1433}
#sim .tm{display:flex;flex-direction:row;line-height:1.1;align-items:center;gap:10px;padding:8px 14px;min-width:0}#sim .tm.h{flex-direction:row-reverse;text-align:right}
#sim .tm i{width:6px;align-self:stretch;border-radius:3px;flex:none}#sim .tm span{font:700 26px/1.05 "Barlow Condensed",sans-serif;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
#sim .tm span small{display:block;font:500 12px/1.3 Barlow,sans-serif;color:#a3acc9}#sim .tm b{font:700 44px/1 "Barlow Condensed",sans-serif;font-variant-numeric:tabular-nums}
#sim .ck{display:grid;place-content:center;text-align:center;padding:6px 8px;min-width:88px;background:#161e49;font:700 20px/1.15 "Barlow Condensed",sans-serif;font-variant-numeric:tabular-nums}#sim .ck small{display:block;font:600 11px/1.3 Barlow,sans-serif;color:#ffc531}
#sim .stage{position:relative;background:#05070f}#sim canvas{display:block;width:100%}
#sim .ov{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;text-align:center;padding:16px;background:rgba(5,8,24,.62)}
#sim .ov[hidden]{display:none}#sim .ov .go{min-height:58px;font-size:20px;padding:0 26px;border-radius:14px}#sim .ov p{margin:0;max-width:34ch;font-size:15px;color:#dfe4f7}
#sim .ov .fs{font:700 clamp(30px,8vw,46px)/1.05 "Barlow Condensed",sans-serif}
#sim .cap{min-height:62px;padding:10px 14px;display:flex;align-items:center;font:600 18px/1.3 Barlow,sans-serif;background:#0e1433}
#sim .flow{display:block;width:100%;height:54px;background:#0a0f28}
#sim .ctl{display:flex;gap:8px;padding:10px 14px;flex-wrap:wrap}#sim .ctl[hidden]{display:none}#sim .ctl .sp{display:flex;gap:4px}#sim .ctl .sp button{padding:0 11px}
#sim section{padding:22px 14px 0}#sim section h3{font-size:26px;margin-bottom:10px}#sim section p{margin:8px 0 0;color:#b9c1dc;font-size:15px}
#sim .wb{display:flex;height:46px;border-radius:10px;overflow:hidden;font:700 20px/46px "Barlow Condensed",sans-serif}#sim .wb div{padding:0 12px;white-space:nowrap;min-width:64px}#sim .wb div:last-child{text-align:right}
#sim .kv{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}#sim .kv div{background:#111842;border-radius:10px;padding:10px}#sim .kv b{display:block;font:700 20px/1.15 "Barlow Condensed",sans-serif}#sim .kv span{font-size:13px;color:#a3acc9;display:block;line-height:1.3;margin-top:3px}
#sim .hist{display:block;width:100%;max-width:560px;margin-top:14px}
#sim .br{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;padding:12px;border-radius:12px;background:#111842;margin-top:8px;align-items:center}#sim .br.go1{background:#0f3a33}
#sim .br b{font:700 22px/1.1 "Barlow Condensed",sans-serif}#sim .br span{font-size:14px;color:#c3cae3}#sim .br .m{grid-column:1/-1;height:8px;border-radius:4px;background:#2a3266;position:relative}#sim .br .m i{position:absolute;inset:0 auto 0 0;border-radius:4px;background:#8d9ad8}#sim .br.go1 .m i{background:#2dd4a7}#sim .br .m u{position:absolute;top:-4px;bottom:-4px;width:3px;margin-left:-1px;background:#fff;border-radius:2px}
#sim h4{font:700 19px/1.2 "Barlow Condensed",sans-serif;margin:18px 0 2px;color:#fff}#sim ul{list-style:none;margin:0;padding:0}#sim .fx li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:10px 0;border-top:1px solid #222a57;font-size:15px}#sim .fx li:first-child{border-top:0}#sim .fx b{font-weight:600}#sim .fx em{font:700 18px/1.2 "Barlow Condensed",sans-serif;text-align:right}#sim .fx span{grid-column:1/-1;color:#a3acc9;font-size:14px}
#sim table{width:100%;border-collapse:collapse;font-size:15px;font-variant-numeric:tabular-nums}#sim th,#sim td{padding:9px 4px;text-align:right;border-top:1px solid #222a57;font-weight:500}#sim th:first-child,#sim td:first-child{text-align:left;color:#b9c1dc}#sim thead th{border-top:0;font:700 17px/1.1 "Barlow Condensed",sans-serif;color:#fff}#sim td small{display:block;color:#a3acc9;font-size:13px}
#sim .mys{margin-top:14px;padding:14px;border-radius:12px;background:#161e49;display:grid;gap:10px}#sim .mys h4{margin:0;font-size:22px}#sim .mys p{margin:0}#sim .mys .ln{display:flex;justify-content:space-between;align-items:center;gap:10px;font-weight:600}#sim .mys .ln button{min-height:44px;min-width:44px;padding:0}#sim .mys label{display:flex;align-items:center;gap:8px;font-weight:600}#sim .mys input{width:92px;min-height:44px;border-radius:10px;border:1px solid #36407a;background:#0a0f28;color:#fff;font:600 16px Barlow,sans-serif;padding:0 10px}#sim .mys .go{min-height:54px;font-size:18px}#sim .mys .kv{margin:0}#sim .mys .kv div{background:#0e1433}
#sim .chk{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}#sim .chk span{background:#111842;border-radius:8px;padding:6px 10px;font-weight:600;font-size:14px}
@media(max-width:420px){#sim .tm{padding:8px;gap:6px}#sim .tm b{font-size:34px}#sim .tm span{font-size:22px}#sim .tm span small{font-size:11px;white-space:nowrap}#sim .ck{min-width:76px;padding:6px 4px;font-size:18px}#sim .ctl button{padding:0 11px;font-size:15px}}`;

// ---------------------------------------------------------------- colors
const rgb = h => { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return /^[0-9a-f]{6}$/i.test(h) ? [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) : null; };
const hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) > 85;
const onDark = c => { let t = 0, x = c; while (lum(x) < 0.16 && t < 0.8) { t += 0.08; x = mix(c, [255, 255, 255], t); } return x; };
const inkOn = c => lum(c) > 0.3 ? '#0b1033' : '#ffffff';
function palette(g) {
  const H = [rgb(g.hc), rgb(g.hc2), [255, 90, 31]].filter(Boolean), A = [rgb(g.ac), rgb(g.ac2), [120, 170, 255], [226, 232, 245]].filter(Boolean);
  const home = H.find(c => lum(c) < 0.75) || H[0], hv = [home, ...H].find(c => lum(c) >= 0.11) && lum(home) < 0.05 ? onDark(H.find(c => lum(c) >= 0.11)) : onDark(home);
  const trim = A.find(c => lum(c) < 0.5) || [40, 60, 120], av = onDark(A.find(c => far(onDark(c), hv)) || [226, 232, 245]);
  // Home wears its color, the road team wears white, like most real games. It keeps the two sides readable.
  return { jersey: ['#f4f6fb', hex(home)], num: [hex(trim), inkOn(home)], pants: ['#e3e8f2', hex(mix(home, [0, 0, 0], 0.35))], lid: [hex(trim), hex(home)], ui: [hex(av), hex(hv)], home: hex(home) };
}

// ---------------------------------------------------------------- camera
const SPORT = {
  bb: { L: 94, D: 50, back: 46, up: 46, view: 62, size: 8.4, lead: 0 },
  fb: { L: 120, D: 53.33, back: 34, up: 36, view: 38, size: 4.5, lead: 4 },
  hk: { L: 200, D: 85, back: 78, up: 78, view: 112, size: 12.5, lead: 0 },
};
function camera(k) {
  const S = SPORT[k], th = Math.atan2(S.up, S.back + S.D / 2), c = Math.cos(th), s = Math.sin(th);
  const cam = { x: S.L / 2, W: 1, H: 1, F: 1, resize(W, H) { cam.W = W; cam.H = H; cam.view = clamp(S.view * (W / H) / 1.28, S.view, S.L * 1.04); cam.F = W * ((S.back + S.D * 0.4) * c + S.up * s) / cam.view; },
    p(x, y, z = 0) { const f = (y + S.back) * c + (S.up - z) * s, u = (y + S.back) * s - (S.up - z) * c, q = cam.F / f; return [cam.W / 2 + (x - cam.x) * q, cam.H * 0.6 - u * q, q]; } };
  return cam;
}

// ---------------------------------------------------------------- the arena
function makeCrowd(k, pal, day) {
  const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 150; const x = cv.getContext('2d'), r = rng(77);
  x.fillStyle = k === 'fb' && day ? '#39425f' : '#10142c'; x.fillRect(0, 0, 1200, 150);
  const C = [pal.home, pal.home, pal.ui[1], '#d8dce8', '#8a90a8', pal.ui[0], '#5b617c'];
  for (let row = 0; row < 12; row++) for (let i = 0; i < 150; i++) {
    const px = i * 8 + (row % 2) * 4 + r() * 2, py = row * 12.5 + 6;
    x.globalAlpha = (k === 'fb' && day ? 0.85 : 0.35 + row * 0.04); x.fillStyle = C[Math.floor(r() * C.length)]; x.fillRect(px, py + 3, 6, 8);
    x.fillStyle = ['#e9c3a2', '#b98260', '#7a4e36'][Math.floor(r() * 3)]; x.beginPath(); x.arc(px + 3, py, 2.5, 0, 7); x.fill();
  }
  return cv;
}
function painter(ctx, cam, k, pal, g, fx) {
  const S = SPORT[k], poly = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => { const a = cam.p(x, y); i ? ctx.lineTo(a[0], a[1]) : ctx.moveTo(a[0], a[1]); }); };
  const rect = (x0, y0, x1, y1, fill) => { poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } };
  const line = (pts, w, col) => { poly(pts); ctx.lineWidth = Math.max(1, w * cam.F / 90); ctx.strokeStyle = col; ctx.stroke(); };
  const arc = (cx, cy, rad, a0, a1) => Array.from({ length: 33 }, (_, i) => { const a = lerp(a0, a1, i / 32); return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; });
  const text = (t, x, y, size, col, rot = 0, maxW = 0) => {
    const o = cam.p(x, y), u = cam.p(x + 1, y), v = cam.p(x, y - 1), K = 24;
    ctx.save(); ctx.transform(u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]); ctx.rotate(rot); ctx.scale(size / K, size / K);
    ctx.font = `700 ${K}px "Barlow Condensed",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col;
    if (maxW) { const w = ctx.measureText(t).width * size / K; if (w > maxW) ctx.scale(maxW / w, maxW / w); }
    ctx.fillText(t, 0, 0); ctx.restore();
  };
  const crowd = makeCrowd(k, pal, fx.day);
  const backdrop = edge => {
    const y = cam.p(0, S.D + edge)[1], h = Math.max(y * 0.94, 40);
    if (k === 'fb') { const sky = ctx.createLinearGradient(0, 0, 0, y); if (fx.day) { sky.addColorStop(0, fx.wet ? '#8593a8' : '#6db4ee'); sky.addColorStop(1, fx.wet ? '#aeb8c6' : '#cfe7fa'); } else { sky.addColorStop(0, '#060920'); sky.addColorStop(1, '#131a3e'); } ctx.fillStyle = sky; ctx.fillRect(0, 0, cam.W, y + 1); }
    else { ctx.fillStyle = '#090c1d'; ctx.fillRect(0, 0, cam.W, y + 1); }
    const w = h * 8, off = ((-cam.x * cam.F / 190) % w + w) % w;
    for (let x = off - w; x < cam.W; x += w) ctx.drawImage(crowd, x, y - h, w + 1, h);
    ctx.fillStyle = k === 'hk' ? '#f4f7fb' : '#131a3a'; ctx.fillRect(0, y - cam.H * 0.028, cam.W, cam.H * 0.03);
    if (!(k === 'fb' && fx.day)) { const gl = ctx.createLinearGradient(0, 0, 0, y); gl.addColorStop(0, 'rgba(0,0,0,.55)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 0, cam.W, y); }
  };

  const basketball = () => {
    ctx.fillStyle = '#1b2148'; ctx.fillRect(0, 0, cam.W, cam.H); backdrop(5);
    rect(-5, -5, 99, 55, pal.home); rect(0, 0, 94, 50, '#d9a565');
    for (let y = 0; y < 50; y += 2.5) { if ((y / 2.5) % 2) rect(0, y, 94, y + 2.5, 'rgba(120,70,20,.10)'); }
    const W = '#fffaf0';
    for (const s of [0, 1]) {
      const X = v => s ? 94 - v : v; rect(X(0), 17, X(19), 33, pal.home);
      line([[X(0), 17], [X(19), 17], [X(19), 33], [X(0), 33]], 0.22, W);
      line(arc(X(19), 25, 6, s ? Math.PI / 2 : -Math.PI / 2, s ? 1.5 * Math.PI : Math.PI / 2), 0.22, W);
      const q = 1.1864; // corner three meets the arc 14 feet out
      line([[X(0), 3], [X(14), 3], ...arc(0, 0, 23.75, -q, q).map(([x, y]) => [X(5.25 + x), 25 + y]), [X(14), 47], [X(0), 47]], 0.24, W);
    }
    line([[0, 0], [94, 0], [94, 50], [0, 50], [0, 0]], 0.3, W); line([[47, 0], [47, 50]], 0.24, W); line(arc(47, 25, 6, 0, 6.2832), 0.24, W);
    text(g.h, 47, 25, 7.5, pal.home, 0, 10.5);
  };
  const hoop = (side, lit) => {
    const X = side ? 88.75 : 5.25, d = side ? 1 : -1, a = cam.p(X, 25, 10), base = cam.p(X + d * 9, 25), top = cam.p(X + d * 9, 25, 11), q = a[2];
    ctx.strokeStyle = '#2b335f'; ctx.lineWidth = q * 0.9; ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); const bb = cam.p(X + d * 1.25, 25, 11.5); ctx.lineTo(bb[0], bb[1]); ctx.stroke();
    const c = [[22, 9.5], [28, 9.5], [28, 13], [22, 13]].map(([y, z]) => cam.p(X + d * 1.25, y, z));
    ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = 'rgba(235,244,255,.55)'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.2, q * 0.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(a[0] + i * q * 0.42, a[1]); ctx.lineTo(a[0] + i * q * 0.24, a[1] + q * (1.6 + lit * 0.5)); ctx.stroke(); }
    ctx.strokeStyle = '#ff4d1c'; ctx.lineWidth = Math.max(2, q * 0.28); ctx.beginPath(); ctx.ellipse(a[0], a[1], q * 0.95, q * 0.36, 0, 0, 7); ctx.stroke();
  };
  const football = sc => {
    ctx.fillStyle = fx.snow ? '#c9d6d4' : '#255d2c'; ctx.fillRect(0, 0, cam.W, cam.H); backdrop(5);
    const A = fx.snow ? '#dfe9e6' : fx.wet ? '#2c6b38' : '#2f7d3b', B = fx.snow ? '#d3dfdc' : fx.wet ? '#28633a' : '#2a7236';
    for (let x = 10; x < 110; x += 5) rect(x, 0, x + 5, S.D, (x / 5) % 2 ? A : B);
    rect(0, 0, 10, S.D, pal.lid[0]); rect(110, 0, 120, S.D, pal.home);
    const W = fx.snow ? '#5a6f78' : 'rgba(255,255,255,.88)';
    for (let x = 10; x <= 110; x += 5) line([[x, 0], [x, S.D]], x === 10 || x === 110 ? 0.28 : 0.12, W);
    for (let x = 11; x < 110; x++) if (x % 5) { line([[x, 23], [x, 23.7]], 0.09, W); line([[x, 29.6], [x, 30.3]], 0.09, W); }
    line([[0, 0], [120, 0], [120, S.D], [0, S.D], [0, 0]], 0.35, W);
    for (let x = 20; x <= 100; x += 10) { const n = String(x <= 60 ? x - 10 : 110 - x); text(n, x, 7.5, 4.2, W); text(n, x, 45, 4.2, W); }
    text(String(g.an || g.a).toUpperCase(), 5, S.D / 2, 8, inkOn(rgb(pal.lid[0])), -Math.PI / 2, 44); text(String(g.hn || g.h).toUpperCase(), 115, S.D / 2, 8, inkOn(rgb(pal.home)), Math.PI / 2, 44);
    if (sc?.los != null) { line([[sc.los, 0], [sc.los, S.D]], 0.35, '#3b82f6'); if (sc.first != null) line([[sc.first, 0], [sc.first, S.D]], 0.35, '#ffd21f'); }
  };
  const posts = side => { const X = side ? 120 : 0; ctx.strokeStyle = '#ffd21f'; ctx.lineCap = 'round'; const L = (a, b, w) => { const p = cam.p(...a), q = cam.p(...b); ctx.lineWidth = Math.max(1.5, w * p[2]); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }; const m = S.D / 2; L([X, m, 0], [X, m, 3.3], 0.28); L([X, m - 3.1, 3.3], [X, m + 3.1, 3.3], 0.2); L([X, m - 3.1, 3.3], [X, m - 3.1, 12], 0.17); L([X, m + 3.1, 3.3], [X, m + 3.1, 12], 0.17); };
  const hockey = () => {
    ctx.fillStyle = '#131a3a'; ctx.fillRect(0, 0, cam.W, cam.H); backdrop(1);
    const c = 26, oval = [...arc(c, c, c, Math.PI, 1.5 * Math.PI), ...arc(200 - c, c, c, 1.5 * Math.PI, 2 * Math.PI), ...arc(200 - c, 85 - c, c, 0, Math.PI / 2), ...arc(c, 85 - c, c, Math.PI / 2, Math.PI)];
    poly(oval); ctx.closePath(); ctx.fillStyle = '#eef5fb'; ctx.fill(); ctx.save(); ctx.clip();
    line([[100, 0], [100, 85]], 1, '#d0263b'); line([[75, 0], [75, 85]], 1, '#1f5fc4'); line([[125, 0], [125, 85]], 1, '#1f5fc4');
    for (const x of [11, 189]) line([[x, 0], [x, 85]], 0.3, '#d0263b');
    line(arc(100, 42.5, 15, 0, 6.2832), 0.3, '#1f5fc4'); for (const x of [31, 169]) for (const y of [20.5, 64.5]) line(arc(x, y, 15, 0, 6.2832), 0.3, '#d0263b');
    for (const s of [0, 1]) { const X = v => s ? 200 - v : v; poly(arc(X(11), 42.5, 6, s ? Math.PI / 2 : -Math.PI / 2, s ? 1.5 * Math.PI : Math.PI / 2)); ctx.closePath(); ctx.fillStyle = '#a9d3f2'; ctx.fill(); }
    text(g.h, 100, 42.5, 17, pal.home, 0, 25); ctx.restore(); poly(oval); ctx.closePath(); ctx.strokeStyle = '#ffcf33'; ctx.lineWidth = 2; ctx.stroke();
  };
  const net = (side, lit) => { const X = side ? 189 : 11, d = side ? 4 : -4, P = [[X, 39.5, 0], [X, 39.5, 4], [X, 45.5, 4], [X, 45.5, 0]].map(a => cam.p(...a)), Q = [[X + d, 39.5, 0], [X + d, 45.5, 0]].map(a => cam.p(...a));
    ctx.fillStyle = lit ? 'rgba(255,60,60,.5)' : 'rgba(255,255,255,.6)'; ctx.beginPath(); [P[1], P[2], Q[1], Q[0]].forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#d0263b'; ctx.lineWidth = Math.max(2, P[0][2] * 0.5); ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); };
  return { ground: k === 'bb' ? basketball : k === 'fb' ? football : hockey, hoop, posts, net };
}

const SKIN = ['#f0c8a8', '#c98e66', '#8a5a3c', '#5d3b28'];
function drawPlayer(ctx, cam, k, pal, o) {
  const a = cam.p(o.x, o.y, 0), q = a[2], h = SPORT[k].size * q, x = a[0], y = a[1] - (o.z || 0) * q, T = o.team, run = Math.sin(o.ph) * clamp(o.v, 0, 1);
  if (x < -h || x > cam.W + h) return;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(a[0], a[1], h * 0.22, h * 0.075, 0, 0, 7); ctx.fill();
  const hip = y - h * 0.42, sh = y - h * 0.76, wide = k === 'bb' ? 0.105 : 0.15, skin = SKIN[o.id % 4];
  ctx.lineCap = 'round';
  const limb = (x0, y0, x1, y1, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = Math.max(1, w * h); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  for (const s of [-1, 1]) { const kx = x + s * h * 0.05 + run * s * h * 0.13; limb(x + s * h * 0.05, hip, kx, y - h * 0.2, k === 'bb' ? 0.085 : 0.1, pal.pants[T]); limb(kx, y - h * 0.2, kx - (run * s > 0 ? 0 : 1) * Math.abs(run) * h * 0.06 * Math.sign(o.dx || 1), y, 0.062, k === 'bb' ? skin : pal.pants[T]); }
  const up = o.arms || 0;
  for (const s of [-1, 1]) { const sx = x + s * h * wide; limb(sx, sh + h * 0.03, sx + s * h * 0.05 - run * s * h * 0.06, lerp(sh + h * 0.26, sh - h * 0.26, up), k === 'bb' ? 0.05 : 0.07, k === 'bb' ? skin : pal.jersey[T]); }
  ctx.fillStyle = pal.jersey[T]; ctx.beginPath(); const bw = wide * h, r = h * 0.05; ctx.roundRect ? ctx.roundRect(x - bw, sh, bw * 2, hip - sh + h * 0.04, r) : ctx.rect(x - bw, sh, bw * 2, hip - sh + h * 0.04); ctx.fill();
  if (T === 0) { ctx.strokeStyle = pal.num[0]; ctx.lineWidth = Math.max(0.8, h * 0.018); ctx.stroke(); }
  ctx.fillStyle = pal.num[T]; ctx.fillRect(x - bw, hip - h * 0.04, bw * 2, h * 0.03);
  const hy = sh - h * 0.1;
  if (k === 'bb') { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, hy, h * 0.078, 0, 7); ctx.fill(); ctx.fillStyle = '#20140f'; ctx.beginPath(); ctx.arc(x, hy - h * 0.012, h * 0.08, Math.PI, 0); ctx.fill(); }
  else { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, hy + h * 0.02, h * 0.075, 0, 7); ctx.fill(); ctx.fillStyle = pal.lid[T]; ctx.beginPath(); ctx.arc(x, hy, h * 0.1, Math.PI * 0.95, Math.PI * 0.12); ctx.fill(); }
  if (k === 'hk') limb(x + h * 0.12 * (o.face || 1), sh + h * 0.25, x + h * 0.42 * (o.face || 1), y, 0.028, '#3a2a1c');
  if (o.tag) { ctx.font = `600 ${Math.max(12, Math.min(15, h * 0.24))}px Barlow,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(o.tag).width + 12, ty = hy - h * (0.24 + up * 0.14), tx = clamp(x, w / 2 + 4, cam.W - w / 2 - 4); ctx.fillStyle = 'rgba(7,10,28,.86)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(tx - w / 2, ty - 10, w, 20, 6) : ctx.rect(tx - w / 2, ty - 10, w, 20); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(o.tag, tx, ty + 1); }
}
function drawBall(ctx, cam, k, b) {
  const a = cam.p(b.x, b.y, b.z), s = cam.p(b.x, b.y, 0), q = a[2], r = k === 'bb' ? q * 0.72 : k === 'fb' ? q * 0.42 : q * 0.95;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(s[0], s[1], r * 0.9, r * 0.35, 0, 0, 7); ctx.fill();
  if (k === 'bb') { ctx.fillStyle = '#e8751a'; ctx.beginPath(); ctx.arc(a[0], a[1], r, 0, 7); ctx.fill(); ctx.strokeStyle = '#4a1e04'; ctx.lineWidth = Math.max(0.8, r * 0.14); ctx.stroke(); ctx.beginPath(); ctx.moveTo(a[0] - r, a[1]); ctx.lineTo(a[0] + r, a[1]); ctx.moveTo(a[0], a[1] - r); ctx.lineTo(a[0], a[1] + r); ctx.stroke(); }
  else if (k === 'fb') { ctx.save(); ctx.translate(a[0], a[1]); ctx.rotate(b.rot || 0); ctx.fillStyle = '#7c3f14'; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.5, r * 0.9, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, r * 0.2); ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.15); ctx.lineTo(r * 0.6, -r * 0.15); ctx.stroke(); ctx.restore(); }
  else { ctx.fillStyle = '#0b0d14'; ctx.beginPath(); ctx.ellipse(a[0], a[1], r, r * 0.55, 0, 0, 7); ctx.fill(); }
}

// ---------------------------------------------------------------- turning a game into scenes
// A scene = where every player goes (keyframes), who has the ball, the words, and the score after.
// Players start each scene where the last one left them, so the action flows.
const K = (...a) => a; // [time 0..1, x, y]
const names = (stars, role, r, fallback) => { const L = stars?.[role]; return L?.length ? L[Math.min(L.length - 1, Math.floor(r() * r() * L.length))].last : fallback; };

function bbScenes(ev, seed, S, g) {
  const r = rng(seed + 3e6), qs = LEAGUE[g.lg].qs, per = qs === 2 ? 16 : 8, out = [], T = [g.an || g.a, g.hn || g.h];
  const byQ = {}; ev.forEach((e, i) => (byQ[e.q] = byQ[e.q] || []).push(i));
  const show = new Set();
  Object.entries(byQ).forEach(([q, ids]) => {
    const want = +q >= qs ? 4 : per + (+q === qs - 1 ? 2 : 0);
    for (let k = 0; k < want; k++) { // one trip from each slice of the quarter, scores more often than misses
      const part = ids.slice(Math.floor(k * ids.length / want), Math.floor((k + 1) * ids.length / want)), hit = part.filter(i => ev[i].pts > 0);
      show.add((r() < 0.8 && hit.length ? hit : part)[Math.floor(r() * (r() < 0.8 && hit.length ? hit.length : part.length)) % part.length] ?? part[0]);
    }
  });
  show.add(ev.length - 1);
  [...show].sort((a, b) => a - b).forEach(i => {
    const e = ev[i], t = e.team, d = t ? 1 : -1, X = v => t ? v : 94 - v, j = n => (r() - 0.5) * n;
    const spots = [[64, 25], [71, 9], [71, 41], [86, 6], [80, 31]].map(([x, y]) => [X(x + j(5)), y + j(5)]);
    const who = Math.floor(r() * 5), dunk = e.type === 'two' && e.pts && r() < 0.38;
    const THREE = [[64, 25], [69, 8], [69, 42], [88, 2], [88, 48]], TWO = [[86, 25], [82, 19], [76, 33], [77, 15]];
    const sh = e.type === 'ft' ? [75, 25] : e.type === 'three' ? THREE[Math.floor(r() * 5)] : dunk ? [86.6, 25] : TWO[Math.floor(r() * 4)];
    const sp = [X(sh[0]), sh[1]], rim = [X(88.75), 25], pl = [], start = t * 5, dstart = (1 - t) * 5;
    for (let n = 0; n < 5; n++) {
      const s = spots[n], o = n === who ? [K(0.34, ...s), K(0.6, ...sp), K(1, sp[0] - d * 3, sp[1] + j(3))] : [K(0.34, ...s), K(0.62, s[0] + j(9), clamp(s[1] + j(9), 3, 47)), K(1, s[0] - d * 5, s[1])];
      pl[start + n] = { k: o };
      pl[dstart + n] = { k: o.map(([a, x, y], z) => K(a, lerp(x, rim[0], z === 1 && n === who ? 0.12 : 0.3) - (z === 1 && n === who ? d * -1.5 : 0), lerp(y, rim[1], 0.3) + (z === 1 && n === who ? 1.6 : 0))) };
    }
    const P = start + who, other = start + (who + 1 + Math.floor(r() * 4)) % 5, reb = dstart + Math.floor(r() * 5), nm = names(S[t]?.stars, 'any', r, ''), tag = nm, ball = [], N = nm || `The ${T[t]}`, pos = nm ? nm : T[t];
    let cap, swish = null;
    ball.push({ a: 0, b: 0.4, who: other, dribble: 1 }, { a: 0.4, b: 0.48, fly: 1, from: other, to: P, arc: 1 }, { a: 0.48, b: 0.62, who: P, dribble: e.type !== 'three' });
    if (e.type === 'tov') { ball.length = 1; ball.push({ a: 0.4, b: 0.55, fly: 1, from: other, to: reb, arc: 1 }, { a: 0.55, b: 1, who: reb, dribble: 1 }); pl[reb].k = [K(0.4, ...pl[other].k[0].slice(1)), K(0.56, lerp(pl[other].k[0][1], 47, 0.15), 25 + j(10)), K(1, X(40), 25 + j(8))]; cap = `${nm ? nm + ' turns' : `The ${T[t]} turn`} it over.`; }
    else if (e.type === 'ft') {
      const h = [e.pts >= 1, e.pts === 2]; ball.push({ a: 0.62, b: 0.74, fly: 1, from: P, rim, arc: 5, good: h[0] }, { a: 0.74, b: 0.8, who: P }, { a: 0.8, b: 0.92, fly: 1, from: P, rim, arc: 5, good: h[1] }, { a: 0.92, b: 1, drop: rim }); swish = e.pts ? 0.92 : null;
      pl[P].arms = [0.6, 0.95]; pl[P].k = [K(0.4, ...sp), K(1, ...sp)]; cap = e.pts === 2 ? `${pos} hit${nm ? 's' : ''} both free throws.` : e.pts ? `${pos} make${nm ? 's' : ''} one of two at the line.` : `${pos} miss${nm ? 'es' : ''} both free throws.`;
    } else {
      pl[P].arms = [0.58, 0.82]; pl[P].jump = [0.58, 0.76, dunk ? 4 : 2];
      ball.push(dunk ? { a: 0.62, b: 0.7, fly: 1, from: P, rim, arc: 0.5, good: 1 } : { a: 0.62, b: 0.82, fly: 1, from: P, rim, arc: e.type === 'three' ? 8 : 4, good: !!e.pts });
      ball.push(e.pts ? { a: dunk ? 0.7 : 0.82, b: 1, drop: rim } : { a: 0.82, b: 0.93, fly: 1, at: [...rim, 10], to: reb, arc: 2 });
      if (!e.pts) { ball.push({ a: 0.93, b: 1.01, who: reb }); pl[reb].k = [pl[reb].k[0], K(0.92, rim[0] - d * 4, 25 + j(12)), K(1, rim[0] - d * 6, 25 + j(12))]; }
      swish = e.pts ? (dunk ? 0.7 : 0.82) : null;
      cap = e.type === 'three' ? (e.pts ? `${N} ${nm ? 'drains' : 'drain'} a three.` : `${N} ${nm ? 'misses' : 'miss'} from three.`) : dunk ? `${N} ${nm ? 'throws' : 'throw'} it down!` : e.pts ? (sh[0] > 80 ? `${N} ${nm ? 'scores' : 'score'} at the rim.` : `${N} ${nm ? 'hits' : 'hit'} the jumper.`) : `${N} ${nm ? "can't" : "can't"} finish.`;
    }
    out.push({ i, dur: e.type === 'tov' ? 1.6 : e.type === 'ft' ? 2.5 : 2.15, pl, ball, cap, tag: tag ? { who: e.type === 'tov' ? other : P, t: tag, a: 0.36, b: 0.9 } : null, q: e.q, clock: e.clock, score: e.score, hitAt: swish ?? 0.9, pop: e.pts === 3 || dunk, side: t });
  });
  return out;
}

function hkScenes(ev, seed, S, g) {
  const r = rng(seed + 3e6), out = [], T = [g.an || g.a, g.hn || g.h], show = new Set();
  ev.forEach((e, i) => { if (e.pts) show.add(i); });
  for (let q = 0; q < 3; q++) { const ids = ev.map((e, i) => i).filter(i => ev[i].q === q && !ev[i].pts); for (let k = 0; k < 6; k++) show.add(ids[Math.floor((k + r()) * ids.length / 6)]); }
  [...show].filter(i => i != null).sort((a, b) => ev[a].q - ev[b].q || ev[b].clock - ev[a].clock).forEach(i => {
    const e = ev[i], t = e.team, d = t ? 1 : -1, X = v => t ? v : 200 - v, j = n => (r() - 0.5) * n, pl = [], st = t * 6, ds = (1 - t) * 6, who = Math.floor(r() * 3);
    const spots = [[165, 25], [168, 60], [150, 42], [138, 22], [138, 63]].map(([x, y]) => [X(x + j(12)), clamp(y + j(12), 8, 77)]), sp = [X(e.type === 'empty' ? 110 : 158 + r() * 20), 30 + r() * 25];
    for (let n = 0; n < 5; n++) { const s = spots[n], o = n === who ? [K(0.35, ...s), K(0.6, ...sp), K(1, sp[0] + d * 6, sp[1])] : [K(0.36, ...s), K(0.65, s[0] + j(14), clamp(s[1] + j(14), 6, 79)), K(1, s[0] + j(8), s[1])]; pl[st + n] = { k: o }; pl[ds + n] = { k: o.map(([a, x, y]) => K(a, lerp(x, X(189), 0.28), lerp(y, 42.5, 0.35))) }; }
    pl[st + 5] = { k: [K(0.4, X(13.5), 42.5), K(1, X(13.5), 42.5)] }; const gy = 42.5 + (e.pts ? -1 : 1) * 1.8;
    pl[ds + 5] = e.type === 'empty' ? { k: [K(0.4, X(150), 80), K(1, X(140), 82)] } : { k: [K(0.4, X(186.5), 42.5), K(0.7, X(186.5), gy), K(1, X(186.5), gy)] };
    const P = st + who, o = st + (who + 1 + Math.floor(r() * 4)) % 5, nm = names(S[t]?.stars, 'any', r, ''), N = nm || `The ${T[t]}`;
    const ball = [{ a: 0, b: 0.4, who: o, low: 1 }, { a: 0.4, b: 0.5, fly: 1, from: o, to: P, arc: 0, low: 1 }, { a: 0.5, b: 0.62, who: P, low: 1 }];
    if (e.pts) ball.push({ a: 0.62, b: 0.72, fly: 1, from: P, end: [X(191), 44 + j(2), 1.5], arc: 0.5, low: 1 }, { a: 0.72, b: 1.01, rest: [X(191), 44, 0] });
    else ball.push({ a: 0.62, b: 0.72, fly: 1, from: P, to: ds + 5, arc: 0.5, low: 1 }, { a: 0.72, b: 1.01, who: ds + 5, low: 1 });
    out.push({ i, dur: e.pts ? 2.7 : 1.6, pl, ball, cap: e.type === 'empty' ? `${N} ${nm ? 'seals' : 'seal'} it into the empty net.` : e.pts ? (e.ot ? `${N} ${nm ? 'wins' : 'win'} it in overtime!` : `GOAL! ${N} ${nm ? 'scores' : 'score'}.`) : `${nm ? nm + ' shoots' : `${T[t]} shot`}, stopped by the ${T[1 - t]} goalie.`, tag: nm ? { who: P, t: nm, a: 0.36, b: 0.95 } : null, q: e.q, clock: e.clock, score: e.score, hitAt: 0.72, pop: !!e.pts, side: t });
  });
  return out;
}

// No name on file? Say the position in words.
const plain = s => { const t = s.replace(/\bWR\b/g, 'a receiver').replace(/\bRB\b/g, 'the running back').replace(/\bQB\b/g, 'the quarterback'); return t.replace(/(^|[.!] )([a-z])/g, (m, a, b) => a + b.toUpperCase()); };

function fbScenes(drives, seed, S, g, fx) {
  const r = rng(seed + 3e6), out = [], T = [g.an || g.a, g.hn || g.h], plays = footballPlays(drives, seed, { wet: fx.wet, college: g.lg === 'ncaaf' });
  let prev = [0, 0];
  plays.forEach((D, di) => {
    const t = D.team, d = t ? 1 : -1, X = v => t ? 10 + v : 110 - v, MID = 26.67, j = n => (r() - 0.5) * n, last = D.plays.length - 1, qb = names(S[t]?.stars, 'qb', r, 'QB');
    const gain = p => p.y1 - p.y0, big = D.plays.reduce((b, p, i) => (i < last && (p.kind === 'run' || p.kind === 'pass') && gain(p) > (b < 0 ? 11 : gain(D.plays[b])) ? i : b), -1);
    const pick = D.res === 'END' ? (di === plays.length - 1 || D.half === 0 ? [last] : []) : D.res === 'TD' || D.res === 'FG' ? [big, last] : D.res === 'MISS' ? [last] : D.res === 'PUNT' ? (big >= 0 && gain(D.plays[big]) > 24 ? [big, last] : [last]) : [last];
    pick.filter(i => i >= 0).forEach(pi => {
      const p = D.plays[pi], end = pi === last, pl = [], o = t * 11, f = (1 - t) * 11, L = X(p.y0), wrs = [[0, 6], [0, 47], [-1, 14], [0, 33.5]], lane = MID + j(26), ds = (n, dx, y) => [L + d * dx, y];
      const off = (n, dx, y, ...k) => { pl[o + n] = { k: [K(0.27, L + d * dx, y), K(0.32, L + d * dx, y), ...k] }; }, def = (n, dx, y, ...k) => { pl[f + n] = { k: [K(0.27, L + d * dx, y), K(0.32, L + d * dx, y), ...k] }; };
      const E = X(p.y1), to = (n, dx = 0, dy = 0) => K(n, E + d * dx, clamp(lane + dy, 2, 51)), ball = [{ a: 0, b: 0.32, rest: [L, MID, 0.4] }];
      let cap, tag, hit = 0.88, dur = 2.5, carrier = null;
      const wr = names(S[t]?.stars, 'wr', r, 'WR'), rb = names(S[t]?.stars, 'rb', r, 'RB'), G = Math.round(gain(p)), yds = n => `${n} yard${n === 1 ? '' : 's'}`;
      for (let n = 0; n < 5; n++) off(n, -1, MID + (n - 2) * 1.7, K(0.6, L + d * (p.kind === 'run' ? 2 : -2.5), MID + (n - 2) * 2.2), K(1, L + d * (p.kind === 'run' ? Math.min(6, 3 + G * 0.4) : -1.5), MID + (n - 2) * 2.6));
      for (let n = 0; n < 4; n++) def(n, 1.2, MID + (n - 1.5) * 2.4, K(0.6, L + d * (p.kind === 'run' ? 1.5 : -2), MID + (n - 1.5) * 3), to(0.94, 1 - (n % 2) * 3, (n - 1.5) * 2.4));
      for (let n = 0; n < 3; n++) def(4 + n, 5, MID + (n - 1) * 8, K(0.6, L + d * (p.kind === 'run' ? 3 : 8), MID + (n - 1) * 9), to(0.9, 1.4, (n - 1) * 2.6));
      wrs.forEach(([dx, y], n) => { const deep = 8 + r() * 14, y2 = clamp(y + j(10), 3, 50); off(7 + n, dx - 0.6, y, K(0.66, L + d * deep, y2), K(1, L + d * (deep + 4), y2)); def(7 + n, n === 0 || n === 1 ? 6 : 13, n === 2 ? 18 : n === 3 ? 36 : y, K(0.68, L + d * (deep + 2.5), y2 + 1), to(0.93, 2 + n, (n - 1.5) * 3)); });
      off(5, -5, MID, K(0.46, L - d * 7, MID), K(1, L - d * 6.5, MID)); off(6, -5.5, MID + 3, K(0.5, L - d * 4, MID + 4), K(1, L - d * 3, MID + 6));
      ball.push({ a: 0.32, b: 0.36, fly: 1, at: [L, MID, 0.4], to: o + 5, arc: 0.3 });
      const td = end && D.res === 'TD';
      if (p.kind === 'run') {
        ball.push({ a: 0.36, b: 0.43, who: o + 5 }, { a: 0.43, b: 1.01, who: o + 6 }); carrier = o + 6; pl[carrier].k = [K(0.27, L - d * 5.5, MID + 3), K(0.32, L - d * 5.5, MID + 3), K(0.43, L - d * 5, MID + 1), K(0.56, L, lerp(MID, lane, 0.5)), to(td ? 0.82 : 0.88), to(1, td ? 4 : 0.3)];
        tag = rb; cap = G < 0 ? `${rb} is dropped for a loss of ${-G}.` : G === 0 ? `${rb} is stuffed at the line.` : G > 14 ? `${rb} breaks loose for ${yds(G)}.` : `${rb} runs for ${yds(G)}.`;
      } else if (p.kind === 'sack') { ball.push({ a: 0.36, b: 1.01, who: o + 5 }); pl[o + 5].k = [K(0.27, L - d * 5, MID), K(0.32, L - d * 5, MID), K(0.7, E, MID + 2), K(1, E, MID + 2)]; for (const n of [0, 1, 3]) pl[f + n].k = [...pl[f + n].k.slice(0, 2), K(0.72, E + d * (n - 1), MID + 1 + n), K(1, E, MID + 1 + n)]; tag = qb; cap = `${qb} is sacked for a loss of ${-G}.`; }
      else if (p.kind === 'pass' || p.kind === 'inc' || p.kind === 'int') {
        const w = o + 7 + Math.floor(r() * 4), fly = p.kind === 'pass' ? Math.max(1, G * (0.55 + r() * 0.35)) : p.kind === 'int' ? p.at - p.y0 : 8 + r() * 16, cx = X(Math.min(p.y0 + fly, 108)), cy = clamp(lane, 4, 49);
        const s = pl[w].k; pl[w].k = [s[0], s[1], K(0.7, cx, cy), ...(p.kind === 'pass' ? [to(td ? 0.84 : 0.9), to(1, td ? 4 : 0.3)] : [K(1, cx + d * 2, cy)])];
        ball.push({ a: 0.36, b: 0.53, who: o + 5 }); pl[o + 5].arms = [0.5, 0.6];
        if (p.kind === 'pass') { ball.push({ a: 0.53, b: 0.7, fly: 1, from: o + 5, to: w, arc: 2 + fly * 0.12 }, { a: 0.7, b: 1.01, who: w }); carrier = w; tag = wr; cap = G > 24 ? `${qb} goes deep to ${wr} for ${yds(G)}.` : G <= 0 ? `${qb} finds ${wr} for no gain.` : `${qb} hits ${wr} for ${yds(G)}.`; }
        else if (p.kind === 'inc') { ball.push({ a: 0.53, b: 0.73, fly: 1, from: o + 5, end: [cx + d * 2, cy + 2, 0.3], arc: 2.5 }, { a: 0.73, b: 1.01, rest: [cx + d * 3, cy + 2, 0.2] }); tag = null; cap = p.d === 4 ? `Fourth down, and ${qb === 'QB' ? 'the pass' : qb + "'s pass"} falls incomplete.` : `${qb === 'QB' ? 'Pass' : qb + "'s pass"} falls incomplete.`; }
        else { const c = f + 8; pl[c].k = [...pl[c].k.slice(0, 2), K(0.69, cx, cy), K(D.def ? 0.96 : 0.92, X(p.back), clamp(cy + j(12), 3, 50)), K(1, X(D.def ? -3 : p.back), 25)]; ball.push({ a: 0.53, b: 0.7, fly: 1, from: o + 5, to: c, arc: 3 }, { a: 0.7, b: 1.01, who: c }); for (let n = 0; n < 5; n++) { const q = pl[o + n].k; q[q.length - 1] = K(1, X(p.back) + d * -2, 20 + n * 3); } tag = null; hit = D.def ? 0.95 : 0.7; cap = D.def ? `Picked off and taken all the way back! Touchdown ${T[1 - t]}.` : `Intercepted! ${T[1 - t]} ball.`; if (D.def) dur = 3.1; }
      } else if (p.kind === 'fg') {
        dur = 2.3; hit = 0.84; ball.length = 1; ball.push({ a: 0.32, b: 0.4, fly: 1, at: [L, MID, 0.4], end: [L - d * 7, MID, 0.2], arc: 0.6 }, { a: 0.4, b: 0.46, rest: [L - d * 7, MID, 0.2] }, { a: 0.46, b: 0.86, fly: 1, at: [L - d * 7, MID, 0.2], end: [X(110.5), MID + (p.good ? j(3) : (r() < 0.5 ? -1 : 1) * 5.4), 6], arc: 9 }, { a: 0.86, b: 1.01, fly: 1, at: [X(110.5), MID + (p.good ? 0 : 5.4), 6], end: [X(113), MID, 1], arc: 0 });
        pl[o + 5].k = [K(0.27, L - d * 7, MID + 0.8), K(1, L - d * 7, MID + 0.8)]; pl[o + 6].k = [K(0.27, L - d * 10, MID + 3), K(0.4, L - d * 10, MID + 3), K(0.47, L - d * 7, MID + 0.4), K(1, L - d * 5, MID)];
        for (let n = 0; n < 4; n++) pl[o + 7 + n].k = [K(0.27, L - d, MID + (n < 2 ? -5 - n * 1.7 : 5 + (n - 2) * 1.7)), K(1, L, MID + (n < 2 ? -5 - n * 1.7 : 5 + (n - 2) * 1.7))]; for (let n = 0; n < 11; n++) pl[f + n].k = [K(0.27, L + d * (n < 8 ? 1.2 : 5), MID + (n - 4) * 1.8), K(0.5, L - d * 1.5, MID + (n - 4) * 1.6), K(1, L - d, MID + (n - 4) * 1.6)];
        cap = p.good ? `Field goal is good from ${p.dist} yards.` : `${p.dist}-yard field goal try is no good.`;
      } else if (p.kind === 'punt') {
        dur = 1.9; const land = [X(p.y1), MID + j(18)], rt = f + 10; ball.length = 1; ball.push({ a: 0.3, b: 0.38, fly: 1, at: [L, MID, 0.4], to: o + 5, arc: 0.8 }, { a: 0.38, b: 0.44, who: o + 5 }, { a: 0.44, b: 0.86, fly: 1, from: o + 5, to: rt, arc: 15 }, { a: 0.86, b: 1.01, who: rt }); pl[o + 5].k = [K(0.27, L - d * 13, MID), K(1, L - d * 11, MID)]; pl[rt].k = [K(0.3, land[0] + d * 3, land[1]), K(0.85, ...land), K(1, ...land)];
        for (let n = 6; n < 11; n++) pl[o + n].k = [pl[o + n].k[0], K(0.95, land[0] - d * (3 + n), land[1] + (n - 8) * 4)]; cap = `${D.n} play${D.n === 1 ? '' : 's'}, ${yds(Math.max(0, D.yards))}. ${T[t]} punt.`;
      }
      if (p.fum) { const c = f + 5, at = [E, clamp(lane, 3, 50)]; ball.pop(); ball.push({ a: 0.43, b: 0.78, who: carrier ?? o + 5 }, { a: 0.78, b: 0.86, fly: 1, from: carrier ?? o + 5, to: c, arc: 1 }, { a: 0.86, b: 1.01, who: c }); if (p.kind === 'pass') ball.splice(-3, 1, { a: 0.7, b: 0.78, who: carrier }); pl[c].k = [...pl[c].k.slice(0, 2), K(0.85, at[0] + d, at[1]), K(1, at[0] - d * 4, at[1])]; cap = `Fumble! ${T[1 - t]} recover.`; hit = 0.8; }
      if (td) { const x = p.kind === 'run' ? `${rb} runs it in from ${yds(G)} out` : `${qb} to ${wr}, ${yds(G)}`; cap = `Touchdown ${T[t]}! ${x}.${D.pts === 8 ? ' Two-point try is good.' : D.pts === 6 ? ' Extra point is missed.' : ''}`; dur = 3.1; hit = 0.84; if (carrier != null) pl[carrier].party = 0.86; }
      if (end && D.res === 'DOWNS') cap = cap.replace(/\.$/, '') + `. ${T[1 - t]} take over.`;
      if (end && D.res === 'END') { cap = di === plays.length - 1 ? 'The clock runs out.' : 'That ends the half.'; tag = null; }
      const down = p.kind !== 'fg' && p.kind !== 'punt' && p.t ? `${ordinal(p.d)} & ${p.y0 + p.t >= 99.5 ? 'goal' : Math.max(1, Math.round(p.t))}` : '';
      const sec = p.clock, q = D.ot ? 4 : D.half * 2 + (sec <= 900 ? 1 : 0);
      out.push({ i: di, off: t, dur, pl, ball, cap: plain(cap), down, tag: tag && carrier != null ? { who: carrier, t: tag, a: 0.45, b: 1 } : null, q, clock: D.ot ? sec : sec > 900 ? sec - 900 : sec, score: end ? D.score : prev, hitAt: hit, pop: end && (D.pts >= 6 || D.def > 0), side: D.def ? 1 - t : t, los: L, first: p.t && p.kind !== 'fg' && p.kind !== 'punt' && p.y0 + p.t < 99.5 ? X(p.y0 + p.t) : null });
    });
    prev = D.score;
  });
  return out;
}

// ---------------------------------------------------------------- the player
function makeStage(root, g, pal, fx, S) {
  const k = LEAGUE[g.lg].kind, cv = $('canvas.ct', root), ctx = cv.getContext('2d'), cam = camera(k), art = painter(ctx, cam, k, pal, g, fx), per = k === 'bb' ? 5 : k === 'fb' ? 11 : 6, N = per * 2;
  const r0 = rng(5), P = Array.from({ length: N }, (_, i) => { const t = i < per ? 0 : 1, n = i % per, D = SPORT[k].D, L = SPORT[k].L;
    const y = k === 'bb' ? [25, 10, 40, 17, 33][n] : k === 'hk' ? [42.5, 24, 61, 30, 55, 42.5][n] : 4 + n * 4.5, x = L / 2 + (t ? -1 : 1) * (k === 'bb' ? [2, 9, 9, 14, 14][n] : k === 'hk' ? [3, 8, 8, 24, 24, 86][n] : [1.5, 1.5, 1.5, 1.5, 1.5, 6, 6, 2, 2, 10, 10][n]);
    return { id: Math.floor(r0() * 40) * 2 + i, team: t, x: x * 1, y: Math.min(y, D - 2), sx: x, sy: y, z: 0, ph: r0() * 6, v: 0, dx: 0, arms: 0 }; });
  const st = { scenes: [], at: 0, p: 0, speed: 1, playing: false, conf: [], flash: 0, ball: { x: SPORT[k].L / 2, y: SPORT[k].D / 2, z: k === 'bb' ? 4 : 0.4 } };
  const rain = Array.from({ length: fx.wet || fx.snow ? 90 : 0 }, () => [Math.random(), Math.random(), 0.6 + Math.random() * 0.8]);
  let raf = 0, lastT = 0, dead = false, ui = {};
  const size = () => { const w = cv.clientWidth || 360, h = Math.round(clamp(w * 0.78, 250, Math.max(250, Math.min(460, innerHeight * 0.42)))), dpr = Math.min(2, devicePixelRatio || 1); cv.style.height = h + 'px'; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); cam.resize(w, h); draw(0); };
  const held = o => ({ x: o.x + 0.35 * (k === 'hk' ? 8 * (o.face || 1) : k === 'fb' ? 0.8 : 3), y: o.y - 0.3, z: k === 'hk' ? 0.2 : (k === 'fb' ? 1.9 : 4.2) + o.z + (o.arms || 0) * (k === 'bb' ? 4.5 : 1) });
  function pose(sc, p) {
    sc.pl.forEach((m, i) => { const o = P[i], ks = m.k; let a = [0, o.sx, o.sy], b = ks[0]; for (let n = 0; n < ks.length; n++) { b = ks[n]; if (p <= b[0]) break; a = b; }
      const f = b === a ? 1 : ease(clamp((p - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1)), nx = lerp(a[1], b[1], f), ny = lerp(a[2], b[2], f); o.dx = nx - o.x; const mv = Math.hypot(o.dx, ny - o.y); o.v = lerp(o.v, clamp(mv / SPORT[k].size * 14, 0, 1), 0.3); o.ph += o.v * 0.55; if (Math.abs(o.dx) > 0.02) o.face = Math.sign(o.dx); o.x = nx; o.y = ny;
      o.arms = m.arms && p > m.arms[0] && p < m.arms[1] ? Math.min(1, (p - m.arms[0]) * 14, (m.arms[1] - p) * 10) : m.party && p > m.party ? 1 : 0; o.z = m.jump && p > m.jump[0] && p < m.jump[1] ? Math.sin((p - m.jump[0]) / (m.jump[1] - m.jump[0]) * Math.PI) * m.jump[2] : m.party && p > m.party ? Math.abs(Math.sin((p - m.party) * 40)) * 0.6 : 0; o.tag = sc.tag && sc.tag.who === i && p > sc.tag.a && p < sc.tag.b ? sc.tag.t : ''; });
    const s = sc.ball.find(b => p >= b.a && p < b.b) || sc.ball[sc.ball.length - 1], f = clamp((p - s.a) / (s.b - s.a), 0, 1), B = st.ball; B.rot = 0;
    if (s.who != null) { const h = held(P[s.who]); if (s.dribble) h.z = 0.8 + Math.abs(Math.cos(p * sc.dur * 8)) * 3; Object.assign(B, h); }
    else if (s.rest) { if (p < 0.2 && s.a === 0) { B.x = lerp(B.x, s.rest[0], 0.2); B.y = lerp(B.y, s.rest[1], 0.2); B.z = s.rest[2]; } else [B.x, B.y, B.z] = s.rest; }
    else if (s.drop) { B.x = s.drop[0]; B.y = s.drop[1]; B.z = Math.abs(Math.cos(Math.sqrt(f) * 4.7)) * 9.4 * (1 - f * 0.8) + 0.6; }
    else if (s.fly) {
      const start = s.at ? { x: s.at[0], y: s.at[1], z: s.at[2] } : s.from0 || (s.from0 = held(P[s.from])), e = s.rim ? { x: s.rim[0] + (s.good ? 0 : 0.9), y: s.rim[1] + (s.good ? 0 : 0.9), z: 10.2 } : s.end ? { x: s.end[0], y: s.end[1], z: s.end[2] } : held(P[s.to]);
      B.x = lerp(start.x, e.x, f); B.y = lerp(start.y, e.y, f); B.z = lerp(start.z, e.z, f) + Math.sin(f * Math.PI) * s.arc; B.rot = -0.5 + f;
    }
  }
  function draw(dt) {
    const sc = st.scenes[st.at], half = cam.view / 2, B = st.ball, L = SPORT[k].L, edge = k === 'fb' ? 2 : 3;
    const lead = sc && k === 'fb' ? (sc.side ? 1 : -1) * SPORT.fb.lead : 0, want = cam.view >= L ? L / 2 : clamp(B.x + lead, half - edge, L - half + edge);
    cam.x = dt ? lerp(cam.x, want, 1 - Math.exp(-dt * 5.5 * Math.min(2.5, st.speed))) : want;
    ctx.save(); art.ground(sc);
    const lit = sc && st.p > sc.hitAt && st.p < sc.hitAt + 0.15 && sc.pop;
    if (k === 'bb') { art.hoop(0, lit && !sc.side ? 1 : 0); art.hoop(1, lit && sc.side ? 1 : 0); } if (k === 'hk') { art.net(0, lit && !sc.side); art.net(1, lit && sc.side); } if (k === 'fb') { art.posts(0); art.posts(1); }
    const list = [...P].sort((a, b) => b.y - a.y); let done = false;
    for (const o of list) { if (!done && B.y > o.y) { drawBall(ctx, cam, k, B); done = true; } drawPlayer(ctx, cam, k, pal, o); } if (!done) drawBall(ctx, cam, k, B);
    if (rain.length) { ctx.strokeStyle = 'rgba(220,235,255,.5)'; ctx.fillStyle = '#fff'; ctx.lineWidth = 1; for (const d of rain) { d[1] = (d[1] + dt * d[2] * (fx.snow ? 0.25 : 1.7)) % 1; const x = d[0] * cam.W, y = d[1] * cam.H; if (fx.snow) { ctx.beginPath(); ctx.arc(x + Math.sin(y * 0.05) * 5, y, 1.6, 0, 7); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 11); ctx.stroke(); } } }
    st.conf = st.conf.filter(c => (c.t -= dt) > 0); for (const c of st.conf) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 260 * dt; ctx.fillStyle = c.c; ctx.fillRect(c.x, c.y, 5, 8); }
    ctx.restore();
  }
  const burst = side => { for (let i = 0; i < 46; i++) st.conf.push({ x: cam.W * (0.2 + Math.random() * 0.6), y: cam.H * 0.35, vx: (Math.random() - 0.5) * 260, vy: -90 - Math.random() * 190, t: 1.1 + Math.random() * 0.5, c: [pal.ui[side], '#ffc531', '#fff'][i % 3] }); };
  function begin(i) { st.at = i; st.p = 0; st.hit = false; P.forEach(o => { o.sx = o.x; o.sy = o.y; }); st.scenes[i].ball.forEach(b => delete b.from0); ui.scene?.(st.scenes[i], i, st.scenes[i - 1]); }
  function step(now) {
    if (dead) return; raf = requestAnimationFrame(step); const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
    if (st.playing && st.scenes.length) { const sc = st.scenes[st.at]; st.p += dt * st.speed / sc.dur; const p = Math.min(1, st.p); pose(sc, p); ui.tick?.(sc, p, st.scenes[st.at - 1]); if (!st.hit && p >= sc.hitAt) { st.hit = true; ui.hit?.(sc, st.at); if (sc.pop) burst(sc.side); }
      if (st.p >= 1.06) { if (st.at + 1 < st.scenes.length) begin(st.at + 1); else { st.playing = false; ui.end?.(); } } }
    else P.forEach(o => { o.v *= 0.9; });
    if (st.playing || st.conf.length || !st.still) { draw(dt); st.still = !st.playing && !st.conf.length; }
  }
  const ro = new ResizeObserver(size); ro.observe(cv.parentElement); size(); raf = requestAnimationFrame(step);
  return { st, load(scenes, hooks) { ui = hooks; st.scenes = scenes; st.conf = []; st.playing = true; st.still = false; begin(0); }, play(on) { st.playing = on; st.still = false; }, skip() { st.playing = false; st.at = st.scenes.length - 1; st.p = 1; pose(st.scenes[st.at], 1); draw(0); ui.end?.(); },
    // Jump to a moment without animating. The tests use it, and so does reduced motion.
    seek(i, p) { for (let n = Math.max(0, i - 1); n <= i; n++) { begin(n); for (let q = 0; q <= (n === i ? p : 1); q += 0.02) pose(st.scenes[n], q); } st.p = p; st.playing = false; ui.tick?.(st.scenes[i], p, st.scenes[i - 1]); if (p >= st.scenes[i].hitAt) ui.hit?.(st.scenes[i], i); cam.x = st.ball.x; draw(0); },
    kill() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); } };
}

// ---------------------------------------------------------------- the screen
let live = null;
export async function openSim(g, a, env) {
  // g = the game, a = WinStreak's analysis of it, env = { json, base, bets, imp, need, label, stars, inSlip, toggle }
  close(); if (!$('#simcss')) { const s = document.createElement('style'); s.id = 'simcss'; s.textContent = CSS; document.head.append(s); }
  let root = $('#sim'); if (!root) { root = document.createElement('div'); root.id = 'sim'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Game simulator'); document.body.append(root); }
  const L = LEAGUE[g.lg], k = L.kind, A = g.an || g.a, H = g.hn || g.h, T = [A, H], ab = [g.a, g.h], wxs = `${g.wx?.c || ''}`, cold = g.wx?.tmp != null && g.wx.tmp <= 33;
  const damp = !g.indoor && g.wx && (g.wx.pr >= 45 || /rain|shower|storm|snow/i.test(wxs)), fx = { wet: k === 'fb' && damp && !(cold || /snow/i.test(wxs)), snow: k === 'fb' && damp && (cold || /snow/i.test(wxs)), day: slotOf(g.t, g.lg).k !== 'night' };
  const pal = palette(g), today = new Date(g.t).toDateString() === new Date().toDateString(), back = document.activeElement;
  const when = new Date(g.t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const team = i => `<div class="tm ${i ? 'h' : 'a'}"><i style="background:${pal.ui[i]}"></i><span>${esc(ab[i])}<small>${i ? 'Home' : 'Away'}${(i ? g.hr : g.ar) ? ' · ' + esc(i ? g.hr : g.ar) : ''}</small></span><b id="sc${i}">0</b></div>`;
  root.innerHTML = `<div class="in"><div class="top"><h2>${esc(A)} at ${esc(H)}<small>${esc(when)}${g.venue ? ' · ' + esc(g.venue) : ''}</small></h2><button class="x" data-s="x" aria-label="Close the simulator">✕</button></div>
  <div class="sb">${team(0)}<div class="ck"><span id="sck">VS</span><small>SIMULATION</small></div>${team(1)}</div>
  <div class="stage"><canvas class="ct" role="img" aria-label="Animated ${k === 'bb' ? 'court' : k === 'fb' ? 'field' : 'rink'}"></canvas><div class="ov" id="sov"><button class="go" data-s="go">▶ Simulate this game</button><p>${today ? 'Plays it 10,000 times, then shows you the most likely one.' : 'Early look. Injuries and weather can still change before game day.'}</p></div></div>
  <svg class="flow" id="sfl" viewBox="0 0 300 54" preserveAspectRatio="none" aria-hidden="true"></svg>
  <div class="cap" id="scap" aria-live="off">Tap simulate to watch it play out.</div>
  <div class="ctl" id="sctl" hidden><button data-s="pp" id="spp">Pause</button><span class="sp" role="group" aria-label="Speed"><button data-v="1" aria-pressed="true">1×</button><button data-v="2" aria-pressed="false">2×</button><button data-v="4" aria-pressed="false">4×</button></span><button data-s="skip">Skip to final</button></div>
  <div id="sres"></div><section id="smv"></section><section id="sin"></section><section id="ssp"></section>
  <section><p>This is an estimate, not a forecast of what will happen. One game you watch is one possible version. The 10,000-game percentages are what to bet from. Bet only what you can afford to lose. Help: 1-800-522-4700.</p></section></div>`;
  root.classList.add('on'); document.documentElement.classList.add('simo'); root.scrollTop = 0;
  const me = live = { root, g, seed: 0 };
  const S = [{ stars: env.stars?.[0] }, { stars: env.stars?.[1] }];
  const stage = me.stage = makeStage(root, g, pal, fx, S);
  me.close = () => { stage.kill(); root.classList.remove('on'); root.innerHTML = ''; document.documentElement.classList.remove('simo'); root.onclick = null; document.removeEventListener('keydown', key, true); live = null; back?.focus?.(); };
  const key = e => { if ($('#km.on')) return; if (e.key === 'Escape') { e.stopPropagation(); me.close(); } else if (e.key === 'Tab') { const f = [...root.querySelectorAll('button')].filter(b => b.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
  document.addEventListener('keydown', key, true); $('[data-s=go]', root).focus({ preventScroll: true });

  // Season results for both teams: day/night, home/road, last five. Real scores from ESPN.
  const load = Promise.all([[g.aid, false], [g.hid, true]].map(async ([id, home], i) => {
    if (!id) return; try { const s = teamSplits(await env.json(`${env.base}/teams/${id}/schedule`), id, g.t, home, g.lg), out = new Set((g.inj || []).filter(x => x.tm === (i ? 'h' : 'a') && (x.s === 'O' || x.s === 'D')).map(x => x.p.toLowerCase()));
      for (const r in s.stars) s.stars[r] = s.stars[r].filter(p => !out.has(p.full.toLowerCase())); S[i] = s; } catch (e) { /* the sim still runs on the line and the model */ } }));
  const ready = load.then(() => {
    if (live !== me) return; const x = extras(g.lg, S[1], S[0]); me.x = x;
    $('#sin').innerHTML = inputs(g, a, x, L, T); $('#ssp').innerHTML = splitTable(S, T, g); $('#smv').innerHTML = moveBox(g, S, T, env, k);
  });

  async function start(pick) {
    const ov = $('#sov'); ov.hidden = false; ov.innerHTML = '<p class="fs">Playing 10,000 games…</p>';
    await Promise.race([ready, new Promise(ok => setTimeout(ok, 6000))]); if (live !== me) return;
    if (!me.R) {
      if (!me.x) { me.x = { slot: 0, form: 0, sum: 0 }; $('#sin').innerHTML = inputs(g, a, me.x, L, T); }
      const tgt = aim({ lg: g.lg, mkt: a.mkt, proj: a.proj, mktTot: a.mktTot ?? g.tot, projTot: a.pTot, extra: me.x.sum, blind: a.mkt == null && g.ext == null });
      const nv = g.mlh != null && g.mla != null ? env.imp(g.mlh) / (env.imp(g.mlh) + env.imp(g.mla)) : null;
      const pWin = k === 'hk' ? clamp((nv ?? a.pH) + 0.6 * (a.pH - (nv ?? a.pH)), 0.08, 0.92) : null;
      me.tgt = tgt; me.nv = nv; me.R = await simulate(g.lg, tgt, { n: GAMES, pWin, pause: () => new Promise(ok => setTimeout(ok, 0)) });
      if (live !== me) return; me.typ = typicalSeed(me.R.b); $('#sres').innerHTML = results(me, env, g, T, ab, pal, k); drawSlip();
    }
    const seed = me.seed = pick === 'new' ? 1 + Math.floor(Math.random() * GAMES) : me.typ, rec = [], fin = playGame(me.R.m, seed, rec);
    me.fin = fin; me.rec = rec; me.scenes = (k === 'bb' ? bbScenes : k === 'hk' ? hkScenes : fbScenes)(rec, seed, S, g, fx);
    flowReset(); score([0, 0]); ov.hidden = true; $('#sctl').hidden = false; $('#spp').textContent = 'Pause'; let from = [0, 0], shown = [0, 0];
    const clockOf = (q, c) => { const n = k === 'fb' ? 4 : L.qs, nm = q >= n ? 'OT' + (q > n ? q - n + 1 : '') : k === 'hk' ? ordinal(q + 1) : n === 2 ? ordinal(q + 1) : 'Q' + (q + 1); c = Math.max(0, Math.round(c)); return `${nm} ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`; };
    stage.load(me.scenes, {
      scene(sc, i, pv) { from = pv ? pv.score : [0, 0]; const before = k === 'fb' ? from : sc.i ? rec[sc.i - 1]?.score || from : [0, 0]; shown = sc.before = k === 'hk' && rec[sc.i].pts ? rec[sc.i].score.map((v, t) => v - (t === rec[sc.i].team ? 1 : 0)) : before; $('#scap').textContent = [`${T[sc.off ?? sc.side]} ball`, sc.down].filter(Boolean).join(' · '); $('#scap').dataset.n = i; },
      tick(sc, p, pv) { const f = clamp(p / 0.22, 0, 1); if (p < 0.3 || !pv) { score(from.map((v, t) => Math.round(lerp(v, shown[t], f)))); $('#sck').textContent = clockOf(sc.q, pv && pv.q === sc.q ? lerp(pv.clock, sc.clock, f) : sc.clock); } flowTo(sc, p); },
      hit(sc) { score(sc.score); $('#scap').textContent = sc.cap; $('#sck').textContent = clockOf(sc.q, sc.clock); },
      end() { score(fin); flowTo(null, 1); $('#sck').textContent = 'FINAL'; $('#sctl').hidden = true; $('#scap').textContent = me.scenes[me.scenes.length - 1].cap; ov.hidden = false; ov.innerHTML = final(me, env, g, T, ab, k); },
    });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) stage.skip();
  }
  const score = s => { for (const i of [0, 1]) { const el = $('#sc' + i); if (el && el.textContent !== String(s[i])) el.textContent = s[i]; } };
  // Lead chart: above the middle the home team leads, below it the road team does.
  let flow = null;
  function flowReset() { const R = me.rec, n = R.length, top = Math.max(k === 'hk' ? 3 : 10, ...R.map(e => Math.abs(e.score[1] - e.score[0]))) * 1.1; flow = { n, pts: [[0, 27], ...R.map((e, i) => [(i + 1) / n * 300, 27 - (e.score[1] - e.score[0]) / top * 25])] };
    $('#sfl').innerHTML = `<defs><clipPath id="fcu"><rect x="0" y="0" width="300" height="27"/></clipPath><clipPath id="fcd"><rect x="0" y="27" width="300" height="27"/></clipPath></defs><line x1="0" x2="300" y1="27" y2="27" stroke="#4b558c" stroke-width="1" vector-effect="non-scaling-stroke"/><path clip-path="url(#fcu)" fill="${pal.ui[1]}"/><path clip-path="url(#fcd)" fill="${pal.ui[0]}"/>`; }
  function flowTo(sc, p) { if (!flow) return; const i = sc ? sc.i + (p > 0.5 ? 1 : 0) : flow.n; if (flow.at === i) return; flow.at = i; const q = flow.pts.slice(0, i + 1); let d = `M0 27`; q.forEach(([x, y], n) => { d += n ? `H${x.toFixed(1)}V${y.toFixed(1)}` : ''; }); d += `V27Z`; $('#sfl').querySelectorAll('path').forEach(e => e.setAttribute('d', d)); }

  root.onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = b.dataset.s;
    if (s === 'x') me.close(); else if (s === 'go') start('typ'); else if (s === 'new') start('new'); else if (s === 'typ') start('typ');
    else if (s === 'pp') { const on = !stage.st.playing; stage.play(on); b.textContent = on ? 'Pause' : 'Play'; } else if (s === 'skip') stage.skip(); else if (s === 'down') $('#sres').scrollIntoView({ behavior: 'smooth' });
    else if (b.dataset.v) { stage.st.speed = +b.dataset.v; root.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
    else if (b.dataset.slip) { env.toggle(b.dataset.slip); drawSlip(); } else if (s === 'mk') makeSlip(); else if (s === 'tix') env.ticket(`${A} at ${H}`); };
  root.onchange = e => { if (e.target.id === 'sstk') { env.setStake(e.target.value); drawSlip(); } };
  // ---- my bet slip: the same slip the rest of WinStreak uses, so tracking and the bet buttons just work
  function drawSlip() {
    root.querySelectorAll('.br [data-slip]').forEach(b => { const on = env.inSlip(b.dataset.slip); b.textContent = on ? 'On slip ✓' : b.dataset.go ? '+ Slip' : 'Add anyway'; b.setAttribute('aria-pressed', on); });
    const box = $('#smy'); if (!box) return; const S = env.slip(), bad = S.legs.filter(l => (me.rows.find(r => r.key === l.k)?.k ?? (l.pass ? 'pass' : 'go')) !== 'go').length, one = new Set(S.legs.map(l => l.gid)).size < S.legs.length;
    box.innerHTML = !S.legs.length ? `<h4>My bet slip</h4><p>${me.picks.length ? 'Empty. Tap below to add every green bet.' : "Empty. Nothing in this game beats the price, so WinStreak's advice is to pass. You can still add one above."}</p>${me.picks.length ? '<button class="go" data-s="mk">Make my bet slip</button>' : ''}`
      : `<h4>My bet slip (${S.legs.length})</h4>${S.legs.map(l => `<div class="ln"><span>${esc(l.label)}<br><small style="color:#a3acc9;font-weight:500">${esc(l.game)}</small></span><button data-slip="${esc(l.k)}" aria-label="Remove ${esc(l.label)}">✕</button></div>`).join('')}
      <label>Stake $ <input id="sstk" inputmode="decimal" value="${esc(S.stake)}"></label><div class="kv"><div><b>${esc(S.odds)}</b><span>${S.legs.length > 1 ? 'Parlay odds' : 'Odds'}</span></div><div><b>${esc(S.pays)}</b><span>Pays if ${S.legs.length > 1 ? 'all win' : 'it wins'}</span></div><div><b>${esc(S.hit)}</b><span>Model's chance</span></div></div>
      ${bad ? `<p>${bad === S.legs.length ? (bad === 1 ? 'WinStreak would pass on this bet.' : 'WinStreak would pass on all of these.') : `WinStreak would pass on ${bad} of these.`}</p>` : ''}${one ? '<p>Some of these are from the same game. They tend to win or lose together, so your app may pay less than this.</p>' : ''}
      <button class="go" data-s="tix">Track it or bet it</button>`;
  }
  function makeSlip() {
    if (me.picks.length) { me.picks.forEach(k => { if (!env.inSlip(k)) env.toggle(k); }); drawSlip();
      // Bets from other games already on the slip? Show the whole slip first, so a parlay is never a surprise.
      if (env.slip().legs.some(l => l.gid !== g.id)) $('#smy').scrollIntoView({ behavior: 'smooth', block: 'center' }); else env.ticket(`${A} at ${H}`); }
    else $('#sbet').scrollIntoView({ behavior: 'smooth' });
  }
  me.redraw = drawSlip; me.start = start; return me;
}
export function close() { live?.close(); }
export const current = () => live;

function final(me, env, g, T, ab, k) {
  const [a, h] = me.fin, w = h > a ? 1 : 0, tie = a === h, chk = [];
  if (g.hs != null && k !== 'hk') { const m = h - a + g.hs; chk.push(m === 0 ? 'Spread pushes' : `${m > 0 ? ab[1] + ' ' + env.line(g.hs) : ab[0] + ' ' + env.line(-g.hs)} covers`); }
  if (g.tot != null) { const s = a + h; chk.push(s === g.tot ? 'Total pushes' : `${s > g.tot ? 'Over' : 'Under'} ${g.tot} hits`); }
  const typ = me.seed === me.typ;
  return `<div class="fs">${tie ? `Tie game, ${a}–${h}` : `${esc(T[w])} win ${Math.max(a, h)}–${Math.min(a, h)}`}</div><p>${typ ? 'The most likely version of this game.' : `Random game #${me.seed.toLocaleString()} of 10,000.`}</p><div class="chk">${chk.map(c => `<span>${esc(c)}</span>`).join('')}</div>${me.picks.length ? '<button class="go" data-s="mk">Make my bet slip</button>' : me.rows.length ? '<button class="go" data-s="down">No bet beats the price. See why ↓</button>' : ''}<div class="chk"><button data-s="new">Play another</button>${typ ? '<button data-s="typ">Replay</button>' : '<button data-s="typ">Most likely</button>'}</div>`;
}

function results(me, env, g, T, ab, pal, k) {
  me.rows = []; me.picks = []; const { sum, b } = me.R, win = sum.win, size = k === 'hk' ? 1 : k === 'fb' ? 3 : 3, by = d => d === 0 ? 'Even' : `${ab[d > 0 ? 1 : 0]} by ${Math.abs(d)}`, close = k === 'hk' ? betProb(b, 'Spread', 'home', 1.5) + betProb(b, 'Spread', 'away', 1.5) - 1 : sum.close;
  const avg = sum.avg.map(x => k === 'hk' ? x.toFixed(1) : Math.round(x)), bar = i => `<div style="flex:${Math.max(win[i], 0.16) * 100};background:${pal.ui[i]};color:${inkOn(rgb(pal.ui[i]))}">${esc(ab[i])} ${p1(win[i])}</div>`;
  const rows = env.bets.filter(x => ['Spread', 'Total', 'ML'].includes(x.type)).map(x => {
    const tot = x.type === 'Total', side = tot ? x.side.toLowerCase() : x.side === g.h ? 'home' : 'away', need = env.need(x.odds); let p;
    if (tot) p = fairProb(b, 'Total', side, x.line, me.tgt.total);
    else if (x.type === 'Spread') p = fairProb(b, 'Spread', side, x.line, side === 'home' ? -me.tgt.margin : me.tgt.margin);
    else { const raw = side === 'home' ? win[1] : win[0], nv = me.nv == null ? raw : side === 'home' ? me.nv : 1 - me.nv; p = nv + 0.6 * (raw - nv); } // same pull toward the market the picks use
    const simSide = x.type === 'ML' || p >= 0.4999 ? side : 'other', v = verdict({ simP: p, need, pickSide: side, simSide, tier: x.tier, sharp: sharpProb(b, g.mk?.fair, x.type, side, x.line) }); me.rows.push({ key: x.k, type: x.type, k: v.k, edge: v.edge });
    return `<div class="br ${v.k === 'go' ? 'go1' : ''}"><b>${esc(x.label)}${x.type === 'ML' ? '' : ` (${env.label(x.odds)})`}</b><button ${v.k === 'go' ? 'class="go" data-go="1"' : ''} data-slip="${esc(x.k)}">+ Slip</button><div class="m" aria-hidden="true"><i style="width:${p * 100}%"></i><u style="left:${need * 100}%"></u></div><span style="grid-column:1/-1">Hits ${p1(p)}, needs ${p1(need)}. ${esc(v.text)}${v.k === 'go' ? ' ' + esc(env.tier(x.tier)) : ''}</span></div>`;
  });
  me.picks = slipPicks(me.rows);
  return `<section><h3>After 10,000 games</h3><div class="wb">${bar(0)}${bar(1)}</div>
  <div class="kv"><div><b>${avg[0]}–${avg[1]}</b><span>Average score, ${esc(ab[0])}–${esc(ab[1])}</span></div><div><b>${esc(by(sum.q1))} to ${esc(by(sum.q3))}</b><span>Where half the games land</span></div><div><b>${pct(close)}</b><span>${k === 'hk' ? 'Decided by one goal' : 'Decided by 8 or less'}</span></div></div>
  ${hist(b, size, g, ab, pal, k)}</section>
  <section id="sbet"><h3>How to bet it</h3>${rows.length ? rows.join('') + '<p>The white tick is the win rate the price needs after the exchange\'s fee. A bet turns green only when the 10,000 games and WinStreak\'s own pick beat that, and Pinnacle\'s fair price does too when there is one.</p>' : '<p>No betting line is posted for this game yet, so there is no price to compare with.</p>'}${rows.length ? '<div class="mys" id="smy"></div>' : ''}</section>`;
}
function hist(b, size, g, ab, pal, k) {
  let B = marginBins(b, size); const cut = b.n * 0.0015; while (B.length > 6 && B[0].n < cut) B.shift(); while (B.length > 6 && B[B.length - 1].n < cut) B.pop();
  const W = 360, H = 118, top = Math.max(...B.map(x => x.n)), w = W / B.length, lo = B[0].from, X = m => (m - lo) / size * w, line = g.hs != null && k !== 'hk' ? -g.hs : null;
  const bars = B.map((x, i) => { const h = x.n / top * 78, mid = x.from + (size - 1) / 2, s = mid > 0 ? 1 : 0; return `<rect x="${(i * w + 0.75).toFixed(1)}" y="${(96 - h).toFixed(1)}" width="${(w - 1.5).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${pal.ui[s]}"/>`; }).join('');
  const lx = line == null ? 0 : clamp(X(line + 0.5), 4, W - 4), lab = line == null ? '' : `Line: ${ab[1]} ${g.hs > 0 ? '+' + g.hs : g.hs === 0 ? 'PK' : '−' + -g.hs}`;
  return `<svg class="hist" viewBox="0 0 ${W} ${H}" role="img" aria-label="How far each team won by across 10,000 games"><g font-family="Barlow,sans-serif" font-size="12" font-weight="600" fill="#c3cae3">${bars}<line x1="0" x2="${W}" y1="96.5" y2="96.5" stroke="#4b558c"/>${line == null ? '' : `<line x1="${lx}" x2="${lx}" y1="14" y2="96" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/><text x="${clamp(lx, 46, W - 46)}" y="10" text-anchor="middle" fill="#fff">${esc(lab)}</text>`}<text x="0" y="113">← ${esc(ab[0])} wins by more</text><text x="${W}" y="113" text-anchor="end">${esc(ab[1])} wins by more →</text></g></svg>`;
}
function inputs(g, a, x, L, T) {
  const side = v => Math.abs(v) < 0.05 ? 'Even' : `${v > 0 ? g.h : g.a} +${(Math.round(Math.abs(v) * 10) / 10).toFixed(1)}`, li = (n, v, t) => `<li><b>${esc(n)}</b><em>${esc(v)}</em>${t ? `<span>${esc(t)}</span>` : ''}</li>`;
  const inLine = a.mkt != null || g.ext != null, rows = [li('Home field', `${g.h} +${L.hfa}`, inLine ? `The ${T[1]} always get this. It is already in the betting line, so it isn't added twice.` : `No line yet, so this is added for the ${T[1]}.`)];
  const slot = slotOf(g.t, g.lg);
  a.F.filter(f => !f.i && (Math.abs(f.p || 0) >= 0.05 || Math.abs(f.tt || 0) >= 0.05)).slice(0, 8).forEach(f => rows.push(li(f.k === 'Model' ? 'Power rating' : f.k, f.p ? side(f.p) : `Total ${sgn(f.tt)}`, f.t)));
  if (!a.F.some(f => f.k === 'Weather' && !f.i)) rows.push(li('Weather', g.indoor || L.kind !== 'fb' ? 'Indoors' : 'No effect', g.indoor || L.kind !== 'fb' ? '' : g.wx ? `${Math.round(g.wx.tmp)}° and nothing that changes scoring.` : 'Forecast not posted yet.'));
  rows.push(li(slot.n, side(x.slot), 'How each team plays at this time of day compared with its season average. Kept small because there are only a few games to go on.'));
  rows.push(li('Recent form', side(x.form), 'Last five games against the season average.'));
  return `<h3>What went into it</h3><ul class="fx">${rows.join('')}</ul>`;
}
function moveBox(g, S, T, env, k) {
  const m = explainMove(g, S), tl = timeline(env.lines, g), rows = [], li = (n, v, t) => `<li><b>${esc(n)}</b><em>${esc(v)}</em>${t ? `<span>${esc(t)}</span>` : ''}</li>`, pt = x => (Math.round(Math.abs(x) * 10) / 10) + (Math.abs(x) === 1 ? ' point' : ' points');
  if (m.spread) rows.push(li('Spread', `${g.h} ${env.line(m.spread.open)} → ${env.line(m.spread.now)}`, m.spread.to == null ? "Hasn't moved since it opened." : `Moved ${pt(m.spread.d)} toward the ${T[m.spread.to]}.`));
  if (m.total) rows.push(li('Total', `${m.total.open} → ${m.total.now}`, m.total.d ? `${m.total.d > 0 ? 'Up' : 'Down'} ${pt(m.total.d)}.` : "Hasn't moved since it opened."));
  if (m.win) rows.push(li(`${g.h} win chance`, `${pct(m.win.open)} → ${pct(m.win.now)}`, "From the moneyline, with the book's cut removed."));
  if (!rows.length) return '';
  const why = m.reasons.map(r => li(r.guess ? `${r.k} (our read)` : r.k, '', r.t)).concat(m.against.map(r => li(`${r.k}, the other way`, '', r.t))), when = t => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const seen = tl.slice(0, 5).map(x => li(when(x.t), [x.spread ? `${g.h} ${env.line(x.spread.from)} → ${env.line(x.spread.to)}` : '', x.total ? `Total ${x.total.from} → ${x.total.to}` : ''].filter(Boolean).join(' · '), x.news.length ? `Changed at the same time: ${x.news.slice(0, 3).join('; ')}.` : 'No injury or weather change at the same time.'));
  return `<h3>Why the line moved</h3><ul class="fx">${rows.join('')}</ul>${why.length ? `<h4>Likely reasons</h4><ul class="fx">${why.join('')}</ul>` : ''}${m.money ? `<h4>Where the sharp money leans</h4><p>${esc(m.money.t)}${g.mkAt ? ` Pinnacle price from ${esc(when(g.mkAt))}.` : ''}</p>` : ''}${seen.length ? `<h4>Moves you've seen</h4><ul class="fx">${seen.join('')}</ul>` : ''}<p>Books don't say why they move a line. These are the facts that fit. WinStreak doesn't have the share of bets or money on each side.</p>`;
}
function splitTable(S, T, g) {
  if (!S[0].season && !S[1].season) return '';
  const c = r => r ? `${r.w}–${r.l}${r.t ? '–' + r.t : ''}<small>${Math.abs(r.avg) < 0.05 ? 'even' : (r.avg > 0 ? '+' : '−') + Math.abs(r.avg).toFixed(1)} a game</small>` : '—', row = (n, f) => `<tr><td>${esc(n)}</td><td>${c(f(S[0]))}</td><td>${c(f(S[1]))}</td></tr>`;
  return `<h3>How they've played</h3><table><thead><tr><th></th><th>${esc(T[0])}</th><th>${esc(T[1])}</th></tr></thead><tbody>${row('Season', s => s.season)}<tr><td>Road / home</td><td>${c(S[0].venue)}</td><td>${c(S[1].venue)}</td></tr>${row(slotOf(g.t, g.lg).n, s => s.slot)}${row('Last 5', s => s.last5)}</tbody></table>`;
}
