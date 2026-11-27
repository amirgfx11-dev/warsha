/* وَرشة v0.1 — brand-kit social generator. All rendering is client-side. */
'use strict';

const $ = (id) => document.getElementById(id);

/* ---------- state ---------- */
const state = {
  logoImg: null,          // HTMLImageElement
  logoAlpha: true,        // has transparent background
  brandName: '',
  headline: '',
  subline: '',
  contact: '',
  colors: ['#1D4ED8', '#0F172A', '#E8A33D'],
  template: 'hendasi',
  sizes: new Set(['post', 'story', 'x', 'linkedin', 'fb']),
  lastRenders: [],        // {size, canvas, label}
};

const SIZES = [
  { id: 'post',     w: 1080, h: 1080, label: 'بوست انستجرام',   dims: '1080×1080' },
  { id: 'story',    w: 1080, h: 1920, label: 'ستوري / واتساب',  dims: '1080×1920' },
  { id: 'x',        w: 1200, h: 675,  label: 'إكس (تويتر)',     dims: '1200×675'  },
  { id: 'linkedin', w: 1200, h: 627,  label: 'لينكدإن',         dims: '1200×627'  },
  { id: 'fb',       w: 1640, h: 664,  label: 'غلاف فيسبوك',     dims: '1640×664'  },
];

const OCCASIONS = [
  { label: 'خصم 50%',        h: 'خصم 50% على كل شيء',           s: 'لمدة ٣ أيام فقط — لا تفوّتها' },
  { label: 'افتتاح',         h: 'افتتحنا! مستنيينك',            s: 'تعالى جرّب بنفسك — فرعنا الجديد' },
  { label: 'فرع جديد',       h: 'فرعنا الجديد اتفتح',            s: 'نفس الطعم اللي بتحبه، أقرب ليك' },
  { label: 'رمضان',          h: 'رمضان كريم',                   s: 'كل عام وأنتوا بخير — عروض الشهر الكريم' },
  { label: 'اليوم الوطني',   h: 'عروض اليوم الوطني',             s: 'احتفالاً بيومنا — خصومات خاصة' },
  { label: 'منيو جديد',      h: 'منيو جديد وصل',                s: 'أصناف جديدة مستنية تجربتك' },
];

/* ---------- small utils ---------- */
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function bestInk(bg) { return luminance(bg) > 0.45 ? '#14181D' : '#FFFFFF'; }
function shade(hex, amt) { // amt -1..1
  const [r, g, b] = hexToRgb(hex);
  const f = (v) => amt >= 0 ? v + (255 - v) * amt : v * (1 + amt);
  return rgbToHex(f(r), f(g), f(b));
}
function alpha(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/* ---------- canvas helpers ---------- */
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fitFont(ctx, text, maxW, startPx, minPx, weight, family) {
  let px = startPx;
  while (px > minPx) {
    ctx.font = `${weight} ${px}px "${family}"`;
    if (ctx.measureText(text).width <= maxW) break;
    px -= Math.max(2, Math.round(px * 0.045));
  }
  return px;
}
function wrapLines(ctx, text, maxW, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) { cur = t; }
    else { lines.push(cur); cur = w; if (lines.length === maxLines) break; }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  else if (lines.length === maxLines && cur) lines[maxLines - 1] = lines[maxLines - 1] + ' ' + cur.split(/\s+/).slice(0, 2).join(' ') + '…';
  return lines;
}

/* patterns */
function patternDiagLines(ctx, x, y, w, h, color, gap, lw, angleDeg) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  const rad = angleDeg * Math.PI / 180;
  const diag = Math.hypot(w, h);
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rad);
  for (let i = -diag; i <= diag; i += gap) {
    ctx.beginPath(); ctx.moveTo(i, -diag); ctx.lineTo(i, diag); ctx.stroke();
  }
  ctx.restore();
}
function patternStars(ctx, x, y, w, h, color, cell) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, cell * 0.03);
  for (let cy = y + cell / 2; cy < y + h + cell; cy += cell) {
    for (let cx = x + cell / 2; cx < x + w + cell; cx += cell) {
      const r = cell * 0.32;
      for (const rot of [0, Math.PI / 4]) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
        ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}
function patternPlus(ctx, x, y, w, h, color, cell, arm) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.4, cell * 0.06); ctx.lineCap = 'round';
  for (let cy = y + cell / 2; cy < y + h; cy += cell) {
    for (let cx = x + cell / 2; cx < x + w; cx += cell) {
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy); ctx.lineTo(cx + arm, cy);
      ctx.moveTo(cx, cy - arm); ctx.lineTo(cx, cy + arm);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* logo */
function logoHasAlpha(img, canvasEl) {
  try {
    const c = canvasEl || document.createElement('canvas');
    const s = 24; c.width = s; c.height = s;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, s, s);
    const d = x.getImageData(0, 0, s * s - 1, 1).data;
    const d2 = x.getImageData(0, 0, 1, 1).data;
    return d[3] < 250 || d2[3] < 250;
  } catch (e) { return true; }
}
function drawLogo(ctx, img, cx, cy, maxW, maxH, opts = {}) {
  if (!img) return null;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.min(maxW / iw, maxH / ih);
  const w = iw * k, h = ih * k;
  let x = cx - w / 2, y = cy - h / 2;
  if (opts.chip) {
    const pad = opts.chipPad ?? Math.round(Math.min(maxW, maxH) * 0.18);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.16)'; ctx.shadowBlur = pad * 0.9; ctx.shadowOffsetY = pad * 0.2;
    rr(ctx, x - pad, y - pad, w + pad * 2, h + pad * 2, opts.chipRadius ?? pad);
    ctx.fillStyle = opts.chipColor || '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(img, x, y, w, h);
  return { x, y, w, h };
}
/* gold medallion chip for the luxury template */
function drawMedallion(ctx, img, cx, cy, r, S) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = r * 0.35; ctx.shadowOffsetY = r * 0.08;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = '#FAF6EE'; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = alpha(luminance(S.accent) > 0.3 ? S.accent : S.gold, 0.9);
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.beginPath(); ctx.arc(cx, cy, r - ctx.lineWidth, 0, 7); ctx.stroke();
  if (img) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = Math.min((r * 1.3) / iw, (r * 1.3) / ih);
    ctx.drawImage(img, cx - iw * k / 2, cy - ih * k / 2, iw * k, ih * k);
  }
}

/* brand mark fallback when no logo */
function drawBrandMark(ctx, name, cx, cy, size, S) {
  if (!name) return;
  ctx.save();
  ctx.fillStyle = S.accent;
  rr(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.24);
  ctx.fill();
  ctx.fillStyle = bestInk(S.accent);
  ctx.font = `900 ${size * 0.52}px "Cairo"`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name.trim().charAt(0), cx, cy + size * 0.04);
  ctx.restore();
}

/* ---------- palette extraction ---------- */
function extractPalette(img) {
  const s = 56;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, s, s);
  const d = x.getImageData(0, 0, s, s).data;
  const buckets = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 200) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx === 0 ? 0 : (mx - mn) / mx;
    const key = [r >> 4, g >> 4, b >> 4].join(',');
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, sat: 0 };
    e.n++; e.r += r; e.g += g; e.b += b; e.sat += sat;
    buckets.set(key, e);
  }
  const all = [...buckets.values()].map(e => ({
    hex: rgbToHex(e.r / e.n, e.g / e.n, e.b / e.n),
    n: e.n, sat: e.sat / e.n,
  }));
  const colored = all.filter(e => e.sat > 0.18).sort((a, b) => b.n - a.n);
  const darks = all.filter(e => luminance(e.hex) < 0.16).sort((a, b) => b.n - a.n);
  const primary = (colored[0] && colored[0].hex) || (all.sort((a, b) => b.n - a.n)[0] || {}).hex || '#1D4ED8';
  let accent = (colored.find(e => e.hex !== primary && Math.abs(luminance(e.hex) - luminance(primary)) > 0.05) || {}).hex;
  if (!accent) accent = luminance(primary) > 0.4 ? '#14181D' : '#E8A33D';
  const dark = (darks[0] && darks[0].hex) || shade(primary, -0.75);
  return [primary, dark, accent];
}

/* ---------- shared style object ---------- */
function styleOf() {
  const [primary, dark, accent] = state.colors;
  return { primary, dark, accent, ink: '#171A1F', paper: '#FAF8F4', gold: '#D8B36A' };
}

/* ---------- templates ---------- */
const TEMPLATES = [
  {
    id: 'hendasi', name: 'هندسي',
    render(ctx, W, H, S, rand) {
      const m = Math.round(Math.min(W, H) * 0.075);
      const landscape = W > H * 1.25, portrait = H > W * 1.25;
      ctx.fillStyle = S.paper; ctx.fillRect(0, 0, W, H);

      // diagonal ribbon, top-left corner
      const rw = W * (landscape ? 0.34 : 0.5);
      ctx.fillStyle = S.primary;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(rw, 0); ctx.lineTo(0, rw * 1.05); ctx.closePath(); ctx.fill();
      ctx.fillStyle = alpha(S.accent, 0.92);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(rw * 0.62, 0); ctx.lineTo(0, rw * 0.66); ctx.closePath(); ctx.fill();

      // subtle diagonal lines, bottom-left zone
      patternDiagLines(ctx, 0, H - W * 0.34, W * 0.38, W * 0.34, alpha(S.primary, 0.10), Math.max(10, W * 0.012), Math.max(1, W * 0.0016), -38);

      const txtX = W - m;
      const maxW = W - m * 2 - (landscape ? rw * 0.4 : 0);

      // logo: transparent marks float free, opaque logos get a gold-rimmed dark chip
      const logoMaxW = W * (landscape ? 0.13 : 0.17), logoMaxH = H * (portrait ? 0.085 : 0.13);
      const logoChip = state.logoImg && !state.logoAlpha;
      if (state.logoImg) {
        drawLogo(ctx, state.logoImg, W - m - logoMaxW / 2, m + logoMaxH / 2, logoMaxW, logoMaxH,
          logoChip ? { chip: true, chipColor: '#FFFFFF', chipPad: Math.round(logoMaxH * 0.2) } : {});
      } else if (state.brandName) {
        drawBrandMark(ctx, state.brandName, W - m - logoMaxH / 2, m + logoMaxH / 2, logoMaxH, S);
      }

      // headline block
      const hy = portrait ? H * 0.47 : landscape ? H * 0.42 : H * 0.46;
      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      const hStart = Math.round(Math.min(W, H) * (portrait ? 0.125 : 0.14));
      const hPx = fitFont(ctx, state.headline || 'عنوان العرض هنا', maxW, hStart, 22, 900, 'Cairo');
      ctx.font = `900 ${hPx}px "Cairo"`;
      ctx.fillStyle = S.ink;
      const lines = wrapLines(ctx, state.headline || 'عنوان العرض هنا', maxW, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, txtX, hy + i * hPx * 1.16));
      const underY = hy + (lines.length - 1) * hPx * 1.16 + hPx * 0.42;
      ctx.fillStyle = S.accent;
      rr(ctx, txtX - hPx * 1.6, underY, hPx * 1.6, Math.max(6, hPx * 0.10), hPx * 0.05);
      ctx.fill();

      // subline
      if (state.subline) {
        const sPx = fitFont(ctx, state.subline, maxW, Math.round(hPx * 0.42), 16, 500, 'Tajawal');
        ctx.font = `500 ${sPx}px "Tajawal"`;
        ctx.fillStyle = '#5A6472';
        ctx.fillText(state.subline, txtX, underY + hPx * 0.34 + sPx * 1.35);
      }

      // contact bottom-right
      if (state.contact) {
        const cPx = Math.round(Math.min(W, H) * 0.028);
        ctx.font = `700 ${cPx}px "Tajawal"`;
        ctx.fillStyle = '#39424E';
        ctx.textAlign = 'right';
        ctx.fillText(state.contact, txtX, H - m * 0.85);
        ctx.fillStyle = S.accent;
        ctx.beginPath();
        ctx.arc(txtX - ctx.measureText(state.contact).width - cPx * 0.9, H - m * 0.85 - cPx * 0.32, cPx * 0.3, 0, 7);
        ctx.fill();
      }
    },
  },
  {
    id: 'fakhm', name: 'فخم',
    render(ctx, W, H, S, rand) {
      const m = Math.round(Math.min(W, H) * 0.075);
      const landscape = W > H * 1.25, portrait = H > W * 1.25;
      const gold = luminance(S.accent) > 0.3 ? S.accent : S.gold;

      // deep bg + vignette
      ctx.fillStyle = '#131110'; ctx.fillRect(0, 0, W, H);
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.62);
      vg.addColorStop(0, 'rgba(38,32,26,.55)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

      // faint star lattice
      patternStars(ctx, 0, 0, W, H, 'rgba(255,255,255,.045)', Math.max(46, Math.min(W, H) * 0.085));

      // double frame
      ctx.strokeStyle = alpha(gold, 0.85); ctx.lineWidth = Math.max(1.4, Math.min(W, H) * 0.0022);
      ctx.strokeRect(m * 0.7, m * 0.7, W - m * 1.4, H - m * 1.4);
      ctx.strokeStyle = alpha(gold, 0.30);
      ctx.strokeRect(m * 0.7 + 7, m * 0.7 + 7, W - m * 1.4 - 14, H - m * 1.4 - 14);

      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const cx = W / 2;
      const pw = landscape ? W * 0.30 : 0;

      if (landscape) {
        // right column: logo+brand on gold-lined panel; left: text
        ctx.fillStyle = 'rgba(255,255,255,.03)';
        ctx.fillRect(W - pw, m * 0.7, pw - m * 0.7, H - m * 1.4);
        ctx.strokeStyle = alpha(gold, 0.35); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(W - pw, m * 0.7); ctx.lineTo(W - pw, H - m * 0.7); ctx.stroke();
        const ccx = W - pw / 2;
        if (state.logoImg) drawMedallion(ctx, state.logoImg, ccx, H / 2 - H * 0.03, Math.min(pw, H) * 0.30, S);
        else drawBrandMark(ctx, state.brandName || 'و', ccx, H / 2 - H * 0.03, H * 0.24, S);
        if (state.brandName) {
          ctx.fillStyle = alpha(gold, 0.95);
          ctx.font = `700 ${Math.round(H * 0.062)}px "Aref Ruqaa"`;
          ctx.fillText(state.brandName, ccx, H / 2 + H * 0.22);
        }
        const tx = (W - pw) / 2, twMax = (W - pw) - m * 2;
        drawFakhmText(ctx, tx, H / 2, twMax, Math.min(W, H), S, gold, portrait);
      } else {
        const lCy = H * (portrait ? 0.185 : 0.205);
        const lH = H * 0.14;
        if (state.logoImg) drawMedallion(ctx, state.logoImg, cx, lCy, Math.min(W, H) * 0.125, S);
        else drawBrandMark(ctx, state.brandName || 'و', cx, lCy, H * 0.11, S);
        if (state.brandName) {
          ctx.fillStyle = alpha(gold, 0.95);
          ctx.font = `700 ${Math.round(Math.min(W, H) * 0.05)}px "Aref Ruqaa"`;
          ctx.fillText(state.brandName, cx, lCy + Math.min(W, H) * 0.125 + H * (portrait ? 0.075 : 0.08));
        }
        drawFakhmText(ctx, cx, H * (portrait ? 0.55 : 0.57), W - m * 3.2, Math.min(W, H), S, gold, portrait);
      }

      // contact
      if (state.contact) {
        ctx.fillStyle = '#9AA0A8';
        const cPx = Math.round(Math.min(W, H) * 0.026);
        ctx.font = `500 ${cPx}px "Tajawal"`;
        ctx.fillText(state.contact, landscape ? (W - pw) / 2 : cx, H - m * 1.25);
      }
    },
  },
  {
    id: 'gari', name: 'عرض جريء',
    render(ctx, W, H, S, rand) {
      const m = Math.round(Math.min(W, H) * 0.075);
      const landscape = W > H * 1.25, portrait = H > W * 1.25;
      ctx.fillStyle = S.primary; ctx.fillRect(0, 0, W, H);

      // deeper shade band bottom
      ctx.fillStyle = alpha(shade(S.primary, -0.35), 0.55);
      ctx.beginPath();
      ctx.moveTo(0, H); ctx.lineTo(W, H); ctx.lineTo(W, H * (portrait ? 0.72 : 0.66)); ctx.lineTo(0, H * (portrait ? 0.82 : 0.78));
      ctx.closePath(); ctx.fill();

      patternPlus(ctx, W * 0.62, 0, W * 0.38, H * 0.34, alpha('#FFFFFF', 0.08), Math.max(40, W * 0.045), Math.max(6, W * 0.009));

      const ink = bestInk(S.primary);
      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      const txtX = W - m;
      const maxW = W - m * 2 - (landscape ? W * 0.16 : 0);

      // rotated badge with % token if present
      const tok = (state.headline.match(/[٠-٩0-9]+\s*%/) || ['عرض'])[0];
      const br = Math.min(W, H) * (portrait ? 0.115 : 0.13);
      const bx = m + br * 0.9, by = m + br * 0.9;
      ctx.save();
      ctx.translate(bx, by); ctx.rotate(-9 * Math.PI / 180);
      ctx.fillStyle = S.accent;
      // starburst
      ctx.beginPath();
      const spikes = 12;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? br : br * 0.82;
        const a = (Math.PI * i) / spikes;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = bestInk(S.accent);
      ctx.font = `900 ${Math.round(br * 0.5)}px "Cairo"`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tok, 0, br * 0.04);
      ctx.restore();
      ctx.textAlign = 'right';

      // headline
      const hy = portrait ? H * 0.40 : landscape ? H * 0.46 : H * 0.42;
      const hStart = Math.round(Math.min(W, H) * (landscape ? 0.17 : 0.155));
      const hPx = fitFont(ctx, state.headline || 'عنوان العرض هنا', maxW, hStart, 24, 900, 'Cairo');
      ctx.font = `900 ${hPx}px "Cairo"`;
      ctx.fillStyle = ink;
      const lines = wrapLines(ctx, state.headline || 'عنوان العرض هنا', maxW, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, txtX, hy + i * hPx * 1.18));

      if (state.subline) {
        const sPx = fitFont(ctx, state.subline, maxW, Math.round(hPx * 0.40), 16, 500, 'Tajawal');
        ctx.font = `500 ${sPx}px "Tajawal"`;
        ctx.fillStyle = alpha(ink, 0.88);
        const sy = hy + (lines.length - 1) * hPx * 1.18 + hPx * 0.85;
        ctx.fillText(state.subline, txtX, sy);
      }

      // logo pill bottom-right
      if (state.logoImg) {
        const lw = W * (landscape ? 0.16 : 0.2), lh = H * (portrait ? 0.075 : 0.11);
        drawLogo(ctx, state.logoImg, W - m - lw / 2, H - m - lh / 2, lw, lh, { chip: true, chipColor: '#FFFFFF', chipPad: Math.round(lh * 0.22), chipRadius: Math.round(lh * 0.5) });
      } else if (state.brandName) {
        ctx.font = `800 ${Math.round(Math.min(W, H) * 0.04)}px "Cairo"`;
        ctx.fillStyle = alpha(ink, 0.95);
        ctx.fillText(state.brandName, txtX, H - m * 0.9);
      }

      if (state.contact) {
        ctx.font = `700 ${Math.round(Math.min(W, H) * 0.027)}px "Tajawal"`;
        ctx.fillStyle = alpha(ink, 0.85);
        ctx.textAlign = 'left';
        ctx.fillText(state.contact, m, H - m * 0.85);
        ctx.textAlign = 'right';
      }
    },
  },
  {
    id: 'nazif', name: 'نظيف',
    render(ctx, W, H, S, rand) {
      const m = Math.round(Math.min(W, H) * 0.075);
      const landscape = W > H * 1.25, portrait = H > W * 1.25;
      ctx.fillStyle = '#F6F4EF'; ctx.fillRect(0, 0, W, H);

      // hairline frame + corner ticks
      const f = m * 0.62;
      ctx.strokeStyle = alpha('#14181D', 0.75); ctx.lineWidth = Math.max(1.2, Math.min(W, H) * 0.0018);
      ctx.strokeRect(f, f, W - f * 2, H - f * 2);
      const tick = m * 0.34;
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.003);
      for (const [tx, ty, sx, sy] of [[f, f, 1, 1], [W - f, f, -1, 1], [f, H - f, 1, -1], [W - f, H - f, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(tx + sx * tick, ty); ctx.lineTo(tx, ty); ctx.lineTo(tx, ty + sy * tick);
        ctx.strokeStyle = S.accent; ctx.stroke();
      }

      // bottom primary strip
      ctx.fillStyle = S.primary;
      ctx.fillRect(0, H - Math.max(8, H * 0.014), W, Math.max(8, H * 0.014));

      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const cx = W / 2;
      const minDim = Math.min(W, H);
      const lh = H * (portrait ? 0.075 : landscape ? 0.16 : 0.115);
      const hasBrand = !!state.brandName;
      const brandPx = Math.round(minDim * 0.033);
      const hStart = Math.round(minDim * (landscape ? 0.13 : 0.108));
      const hPx = fitFont(ctx, state.headline || 'عنوان العرض هنا', W - f * 4, hStart, 20, 800, 'Cairo');
      ctx.font = `800 ${hPx}px "Cairo"`;
      const lines = wrapLines(ctx, state.headline || 'عنوان العرض هنا', W - f * 4, 2);
      const sPx = state.subline ? fitFont(ctx, state.subline, W - f * 4, Math.round(hPx * 0.4), 15, 500, 'Tajawal') : 0;

      // measure the stack, then place it optically centered
      const brandH = hasBrand ? brandPx * 1.1 + m * 0.5 : 0;
      const headH = lines.length * hPx * 1.25;
      const subH = state.subline ? hPx * 0.55 + sPx * 1.2 : 0;
      const total = lh + m * 0.55 + brandH + m * 0.5 + m * 0.95 + headH + subH;
      let topY = Math.max(f + m * 0.7, (H - total) * 0.44);

      // logo
      if (state.logoImg) drawLogo(ctx, state.logoImg, cx, topY + lh / 2, W * 0.16, lh, {});
      else if (hasBrand) drawBrandMark(ctx, state.brandName, cx, topY + lh / 2, lh, S);
      let curY = topY + lh + m * 0.55;

      // brand name small
      if (hasBrand) {
        ctx.fillStyle = '#14181D';
        ctx.font = `700 ${brandPx}px "Tajawal"`;
        ctx.fillText(state.brandName, cx, curY + brandPx * 0.4);
        curY += brandH;
      }

      // divider with diamond
      curY += m * 0.5;
      const divW = Math.min(W * 0.2, 190);
      ctx.strokeStyle = alpha('#14181D', 0.35); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - divW, curY); ctx.lineTo(cx - 12, curY); ctx.moveTo(cx + 12, curY); ctx.lineTo(cx + divW, curY); ctx.stroke();
      ctx.save(); ctx.translate(cx, curY); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = S.accent; ctx.fillRect(-5, -5, 10, 10); ctx.restore();
      curY += Math.max(m * 0.95, hPx * 0.9);

      // headline
      ctx.font = `800 ${hPx}px "Cairo"`;
      ctx.fillStyle = '#14181D';
      lines.forEach((ln, i) => ctx.fillText(ln, cx, curY + i * hPx * 1.25));
      curY += headH + hPx * 0.55;

      if (state.subline) {
        ctx.font = `500 ${sPx}px "Tajawal"`;
        ctx.fillStyle = '#69707B';
        ctx.fillText(state.subline, cx, curY);
      }

      if (state.contact) {
        ctx.font = `700 ${Math.round(Math.min(W, H) * 0.026)}px "Tajawal"`;
        ctx.fillStyle = '#39424E';
        ctx.fillText(state.contact, cx, H - f - m * 0.55);
      }
    },
  },
];

function drawFakhmText(ctx, cx, cy, maxW, base, S, gold, portrait) {
  const hStart = Math.round(base * 0.115);
  const hPx = fitFont(ctx, state.headline || 'عنوان العرض هنا', maxW, hStart, 20, 800, 'Cairo');
  ctx.font = `800 ${hPx}px "Cairo"`;
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  const lines = wrapLines(ctx, state.headline || 'عنوان العرض هنا', maxW, 2);
  const blockH = (lines.length - 1) * hPx * 1.3;
  lines.forEach((ln, i) => ctx.fillText(ln, cx, cy - blockH / 2 + i * hPx * 1.3));
  let y = cy + blockH / 2 + hPx * 0.45;
  // diamond divider
  ctx.save(); ctx.translate(cx, y); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = gold; ctx.globalAlpha = 0.85; ctx.fillRect(-4.5, -4.5, 9, 9);
  ctx.globalAlpha = 0.35; ctx.fillRect(-9, -9, 4, 4); ctx.fillRect(5, 5, 4, 4);
  ctx.restore();
  if (state.subline) {
    const sPx = fitFont(ctx, state.subline, maxW, Math.round(hPx * 0.36), 15, 500, 'Tajawal');
    ctx.font = `500 ${sPx}px "Tajawal"`;
    ctx.fillStyle = '#C9CDD3';
    ctx.fillText(state.subline, cx, y + sPx * 1.7);
  }
}

/* ---------- fonts ---------- */
async function ensureFonts() {
  const specs = [
    '900 40px "Cairo"', '800 40px "Cairo"', '700 40px "Cairo"',
    '500 40px "Tajawal"', '700 40px "Tajawal"',
    '700 40px "Aref Ruqaa"',
  ];
  try { await Promise.all(specs.map(s => document.fonts.load(s, 'وَرشة عربي ٥٠٪'))); } catch (e) { /* offline fallback */ }
  try { await document.fonts.ready; } catch (e) {}
}

/* ---------- render pipeline ---------- */
function renderSize(size) {
  const tpl = TEMPLATES.find(t => t.id === state.template);
  const canvas = document.createElement('canvas');
  canvas.width = size.w; canvas.height = size.h;
  const ctx = canvas.getContext('2d');
  const rand = rng(hashSeed((state.brandName || 'warsha') + tpl.id + size.id));
  tpl.render(ctx, size.w, size.h, styleOf(), rand);
  return canvas;
}

async function generate() {
  const btn = $('generateBtn');
  btn.disabled = true;
  const original = btn.textContent.trim();
  btn.textContent = 'بيشتغل…';
  await ensureFonts();
  await new Promise(r => setTimeout(r, 30)); // let the button repaint

  state.lastRenders = [];
  const gallery = $('gallery');
  gallery.innerHTML = '';
  $('emptyState').hidden = true;

  for (const s of SIZES.filter(x => state.sizes.has(x.id))) {
    const canvas = renderSize(s);
    state.lastRenders.push({ size: s, canvas });
    gallery.appendChild(buildItem(s, canvas));
  }
  $('downloadAllBtn').hidden = state.lastRenders.length === 0;
  btn.disabled = false;
  btn.innerHTML = original;
}

function buildItem(size, canvas) {
  const div = document.createElement('div');
  div.className = 'item';
  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  const img = document.createElement('img');
  img.src = canvas.toDataURL('image/png');
  img.alt = size.label;
  thumb.appendChild(img);
  const meta = document.createElement('div');
  meta.className = 'meta';
  const label = document.createElement('b');
  label.innerHTML = `${size.label}<small dir="ltr">${size.dims}</small>`;
  const btn = document.createElement('button');
  btn.textContent = 'تحميل';
  btn.onclick = () => downloadCanvas(canvas, fileName(size));
  meta.appendChild(label); meta.appendChild(btn);
  div.appendChild(thumb); div.appendChild(meta);
  return div;
}

function fileName(size) {
  const b = (state.brandName || 'warsha').replace(/\s+/g, '-');
  return `${b}-${size.id}-${size.w}x${size.h}.png`;
}
function downloadCanvas(canvas, name) {
  const a = document.createElement('a');
  a.download = name;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

async function downloadAll() {
  if (!state.lastRenders.length) return;
  try {
    if (!window.JSZip) {
      await new Promise((res, rej) => {
        const sc = document.createElement('script');
        sc.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
        sc.onload = res; sc.onerror = rej;
        document.head.appendChild(sc);
      });
    }
    const zip = new JSZip();
    for (const r of state.lastRenders) {
      const blob = await new Promise(res => r.canvas.toBlob(res, 'image/png'));
      zip.file(fileName(r.size), blob);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(state.brandName || 'warsha').replace(/\s+/g, '-')}-kit.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) {
    // fallback: sequential downloads
    for (const r of state.lastRenders) {
      downloadCanvas(r.canvas, fileName(r.size));
      await new Promise(res => setTimeout(res, 350));
    }
  }
}

/* ---------- template thumbnails ---------- */
let thumbTimer = null;
function renderThumbs() {
  const picker = $('templatePicker');
  picker.innerHTML = '';
  const saved = { ...state };
  for (const tpl of TEMPLATES) {
    const wrap = document.createElement('div');
    wrap.className = 'tpl' + (state.template === tpl.id ? ' active' : '');
    const c = document.createElement('canvas');
    c.width = 300; c.height = 300;
    const ctx = c.getContext('2d');
    const keep = { headline: state.headline, subline: state.subline, brandName: state.brandName };
    if (!state.headline) state.headline = 'عنوان العرض هنا';
    if (!state.subline) state.subline = 'سطر توضيحي قصير للعرض';
    if (!state.brandName) state.brandName = 'براندك';
    state.template = tpl.id;
    tpl.render(ctx, 300, 300, styleOf(), rng(hashSeed('thumb' + tpl.id)));
    state.headline = keep.headline; state.subline = keep.subline; state.brandName = keep.brandName;
    state.template = saved.template;
    const tag = document.createElement('span');
    tag.textContent = tpl.name;
    wrap.appendChild(c); wrap.appendChild(tag);
    wrap.onclick = () => { state.template = tpl.id; renderThumbs(); };
    picker.appendChild(wrap);
  }
}
function scheduleThumbs() {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(renderThumbs, 220);
}

/* ---------- UI wiring ---------- */
function wireUI() {
  // occasions chips
  const chips = $('occasionChips');
  for (const o of OCCASIONS) {
    const b = document.createElement('button');
    b.className = 'chip'; b.type = 'button'; b.textContent = o.label;
    b.onclick = () => {
      $('headline').value = o.h; $('subline').value = o.s;
      state.headline = o.h; state.subline = o.s;
      scheduleThumbs();
    };
    chips.appendChild(b);
  }

  // size toggles
  const toggles = $('sizeToggles');
  for (const s of SIZES) {
    const b = document.createElement('button');
    b.className = 'size-pill on'; b.type = 'button';
    b.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>${s.label}`;
    b.onclick = () => {
      if (state.sizes.has(s.id)) { state.sizes.delete(s.id); b.classList.remove('on'); }
      else { state.sizes.add(s.id); b.classList.add('on'); }
    };
    toggles.appendChild(b);
  }

  // text inputs
  for (const [id, key] of [['brandName', 'brandName'], ['headline', 'headline'], ['subline', 'subline'], ['contact', 'contact']]) {
    $(id).addEventListener('input', (e) => { state[key] = e.target.value.trim(); scheduleThumbs(); });
  }

  // colors
  for (const [id, idx] of [['color1', 0], ['color2', 1], ['color3', 2]]) {
    $(id).addEventListener('input', (e) => { state.colors[idx] = e.target.value; scheduleThumbs(); });
  }

  // upload
  const zone = $('uploadZone'), input = $('logoInput');
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault(); zone.classList.remove('drag');
    if (e.dataTransfer.files[0]) loadLogo(e.dataTransfer.files[0]);
  });
  input.addEventListener('change', () => { if (input.files[0]) loadLogo(input.files[0]); });
  $('removeLogo').addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    state.logoImg = null;
    $('uploadInner').hidden = false; $('uploadPreview').hidden = true;
    input.value = '';
    scheduleThumbs();
  });

  $('generateBtn').addEventListener('click', generate);
  $('downloadAllBtn').addEventListener('click', downloadAll);
}

function loadLogo(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.logoImg = img;
      try { state.logoAlpha = logoHasAlpha(img); } catch (e) { state.logoAlpha = true; }
      $('logoThumb').src = reader.result;
      $('uploadInner').hidden = true;
      $('uploadPreview').hidden = false;
      try {
        const pal = extractPalette(img);
        state.colors = pal;
        $('color1').value = pal[0]; $('color2').value = pal[1]; $('color3').value = pal[2];
      } catch (e) { /* keep defaults */ }
      scheduleThumbs();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

/* ---------- demo mode (for testing/screenshots) ---------- */
function makeDemoLogo() {
  const c = document.createElement('canvas');
  c.width = 300; c.height = 300;
  const x = c.getContext('2d');
  // teal rounded mark with gold letter (brand text comes from the field, not baked in)
  x.fillStyle = '#0E6E6B';
  rr(x, 20, 20, 260, 260, 58); x.fill();
  x.fillStyle = '#D9A441';
  x.font = '900 150px "Cairo"';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('ق', 150, 162);
  return c;
}

async function runDemo(params) {
  const tpl = params.get('tpl') || 'hendasi';
  const logoCanvas = makeDemoLogo();
  const img = new Image();
  await new Promise(res => { img.onload = res; img.src = logoCanvas.toDataURL('image/png'); });
  state.logoImg = img;
  try { state.logoAlpha = logoHasAlpha(img); } catch (e) { state.logoAlpha = true; }
  $('logoThumb').src = img.src;
  $('uploadInner').hidden = true; $('uploadPreview').hidden = false;

  const brand = params.get('brand') || 'دار القهوة';
  const headline = params.get('h') || 'خصم 50% على كل المشروبات';
  const subline = params.get('s') || 'من الخميس للسبت — في كل فروعنا';
  const contact = params.get('c') || '920001234 · darqahwa.com';
  $('brandName').value = brand; $('headline').value = headline;
  $('subline').value = subline; $('contact').value = contact;
  state.brandName = brand; state.headline = headline; state.subline = subline; state.contact = contact;
  state.colors = ['#0E6E6B', '#10201F', '#D9A441'];
  $('color1').value = state.colors[0]; $('color2').value = state.colors[1]; $('color3').value = state.colors[2];
  state.template = tpl;

  renderThumbs();
  await generate();

  if (params.get('big')) {
    const only = params.get('size') || 'post';
    const r = state.lastRenders.find(x => x.size.id === only) || state.lastRenders[0];
    document.body.innerHTML = '';
    document.body.style.background = '#333';
    r.canvas.style.cssText = 'display:block;margin:0 auto;max-width:100vw;max-height:100vh;';
    document.body.appendChild(r.canvas);
  }
}

/* ---------- boot ---------- */
window.addEventListener('DOMContentLoaded', async () => {
  wireUI();
  await ensureFonts();
  renderThumbs();
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) runDemo(params);
});
