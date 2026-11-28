// 世界地図（Natural Earth I 図法）の共通部品：海外展示会・海外インポーターで使う
const R = Math.PI / 180;
let WORLD = null;
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function loadWorld() {
  if (!WORLD) WORLD = await fetch('data/world.json').then((r) => r.json());
  return WORLD;
}

export function project(lng, lat) {
  const w = WORLD; const l = lng * R; const p = lat * R; const p2 = p * p; const p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [w.tx + w.k * x, w.ty - w.k * y];
}

// points: [{ key, lng, lat, label, cls, title }]
export function drawWorld(svg, { on = new Set(), points = [], zoom = false, sel = null }) {
  const w = WORLD;
  if (!svg.dataset.ready) {
    svg.innerHTML = `<g class="wc">${w.countries.map((c) => `<path data-iso="${esc(c.id)}" d="${c.d}"><title>${esc(c.n)}</title></path>`).join('')}</g><g class="wp"></g>`;
    svg.dataset.ready = '1';
  }
  svg.querySelectorAll('.wc path').forEach((p) => p.classList.toggle('on', on.has(p.dataset.iso)));
  const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => ({ ...p, xy: project(p.lng, p.lat) }));
  let vb = [0, 0, w.w, w.h];
  if (zoom && pts.length) {
    const xs = pts.map((p) => p.xy[0]); const ys = pts.map((p) => p.xy[1]);
    const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
    const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
    let vw = Math.max(x1 - x0, 140) * 1.6; let vh = Math.max(y1 - y0, 80) * 1.6;
    if (vw / vh > w.w / w.h) vh = vw * w.h / w.w; else vw = vh * w.w / w.h;
    vb = [cx - vw / 2, cy - vh / 2, vw, vh];
  }
  svg.setAttribute('viewBox', vb.map((v) => v.toFixed(1)).join(' '));
  const k = vb[2] / (svg.clientWidth || w.w);
  $wp(svg).innerHTML = pts.reverse().map((p) => {
    const big = !!p.label; const r = (big ? 11 : 7) * k;
    return `<g class="pin ${p.cls || ''}${sel === p.key ? ' sel' : ''}" data-key="${esc(p.key)}" tabindex="0" role="button" aria-label="${esc(p.title || p.key)}">
      <circle cx="${p.xy[0].toFixed(1)}" cy="${p.xy[1].toFixed(1)}" r="${r.toFixed(2)}"></circle>
      ${p.label ? `<text x="${p.xy[0].toFixed(1)}" y="${p.xy[1].toFixed(1)}" font-size="${(11 * k).toFixed(2)}">${esc(p.label)}</text>` : ''}</g>`;
  }).join('');
}
const $wp = (svg) => svg.querySelector('.wp');

// 地図のピンにツールチップとキーボード操作をつける
export function wirePins(svg, tip, fig, { onPick, tipHtml }) {
  svg.addEventListener('click', (e) => { const p = e.target.closest('.pin'); if (p) onPick(p.dataset.key); });
  svg.addEventListener('keydown', (e) => { const p = e.target.closest('.pin'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPick(p.dataset.key); } });
  svg.addEventListener('pointermove', (e) => {
    const p = e.target.closest('.pin'); if (!p) { tip.style.opacity = 0; return; }
    const rc = fig.getBoundingClientRect();
    tip.innerHTML = tipHtml(p.dataset.key); tip.style.left = `${e.clientX - rc.left}px`; tip.style.top = `${e.clientY - rc.top}px`; tip.style.opacity = 1;
  });
  svg.addEventListener('pointerleave', () => { tip.style.opacity = 0; });
}
