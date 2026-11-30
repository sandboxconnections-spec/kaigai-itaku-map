// ボーダーくん：調査を手伝うしまうまのキャラクター（CrossBorder for Student のオリジナル）
// - 大きな目は、指やマウスの方を見る（動きを減らす設定の端末では動かさない）
// - 気分：normal（ふつう）・happy（よろこび）・think（考え中）・cheer（お祝い・体つき）
// - ボーダーくんの言葉だけはカジュアル（2026-11-30 中村の判断）。画面のほかの言葉は業務の丁寧な言い方のまま

const INK = '#1F2433';
let uid = 0;

function eyes(mood) {
  if (mood === 'happy' || mood === 'cheer') {
    // にっこり目
    return `<path d="M64 98q14-16 28 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
            <path d="M108 98q14-16 28 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`;
  }
  const eye = (cx) => `<g class="bk-eye" data-cx="${cx}" data-cy="96">
      <circle cx="${cx}" cy="96" r="21" fill="#fff" stroke="${INK}" stroke-width="4.5"/>
      <g class="bk-pupil"><circle cx="${cx}" cy="${mood === 'think' ? 90 : 98}" r="10.5" fill="${INK}"/><circle cx="${cx + 3.5}" cy="${mood === 'think' ? 86.5 : 94.5}" r="3" fill="#fff"/></g>
    </g>`;
  return eye(78) + eye(122);
}

/** ボーダーくんの絵（SVG の文字列） */
export function borderkun({ size = 120, mood = 'normal', label = 'ボーダーくん' } = {}) {
  const id = `bk${++uid}`;
  // お祝いのときは体つき（両手を上げる）。顔はそのまま、体を下に足す
  const body = mood === 'cheer'
    ? `<g class="bk-body">
        <path d="M66 172q-26-20-38-52" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
        <path d="M66 172q-26-20-38-52" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
        <path d="M134 172q26-20 38-52" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
        <path d="M134 172q26-20 38-52" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
        <circle cx="27" cy="114" r="10" fill="#fff" stroke="${INK}" stroke-width="4.5"/>
        <circle cx="173" cy="114" r="10" fill="#fff" stroke="${INK}" stroke-width="4.5"/>
        <path d="M64 246q-6-56 20-80h32q26 24 20 80z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
        <clipPath id="${id}b"><path d="M64 246q-6-56 20-80h32q26 24 20 80z"/></clipPath>
        <g clip-path="url(#${id}b)" fill="${INK}"><path d="M56 196q22-4 32 10l-6 7q-10-9-28-7z"/><path d="M144 196q-22-4-32 10l6 7q10-9 28-7z"/><path d="M58 226q20-4 30 8l-6 6q-10-8-26-6z"/><path d="M142 226q-20-4-30 8l6 6q10-8 26-6z"/></g>
      </g>`
    : '';
  const vb = mood === 'cheer' ? '0 4 200 248' : '0 6 200 186';
  const h = mood === 'cheer' ? Math.round(size * 1.24) : size;
  return `<svg class="bk bk-${mood}" width="${size}" height="${h}" viewBox="${vb}" role="img" aria-label="${label}">
    ${body}
    <!-- 耳 -->
    <path d="M54 58 48 14 84 44z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M57 46 54 26 72 42z" fill="#FFB8C8"/>
    <path d="M146 58 152 14 116 44z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M143 46 146 26 128 42z" fill="#FFB8C8"/>
    <!-- たてがみ（しま） -->
    <path d="M78 40 84 14 94 34 100 8 106 34 116 14 122 40z" fill="${INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M89 30 92 22M111 30 108 22" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <!-- 顔 -->
    <clipPath id="${id}h"><ellipse cx="100" cy="106" rx="62" ry="66"/></clipPath>
    <ellipse cx="100" cy="106" rx="62" ry="66" fill="#fff"/>
    <g clip-path="url(#${id}h)" fill="${INK}">
      <path d="M38 70q22 2 28 16l-6 8q-8-12-26-12z"/>
      <path d="M36 104q18 0 22 12l-6 8q-6-9-20-8z"/>
      <path d="M162 70q-22 2-28 16l6 8q8-12 26-12z"/>
      <path d="M164 104q-18 0-22 12l6 8q6-9 20-8z"/>
      <path d="M86 46q14 10 28 0l2 10q-16 10-32 0z"/>
      <path d="M90 64q10 6 20 0l1 8q-11 6-22 0z"/>
    </g>
    <ellipse cx="100" cy="106" rx="62" ry="66" fill="none" stroke="${INK}" stroke-width="5"/>
    <!-- ほお -->
    <ellipse cx="58" cy="128" rx="10" ry="6" fill="#FFB8C8" opacity=".85"/>
    <ellipse cx="142" cy="128" rx="10" ry="6" fill="#FFB8C8" opacity=".85"/>
    <!-- 鼻と口 -->
    <ellipse cx="100" cy="146" rx="38" ry="26" fill="#3A4050"/>
    <ellipse cx="86" cy="140" rx="6" ry="4.5" fill="${INK}"/>
    <ellipse cx="114" cy="140" rx="6" ry="4.5" fill="${INK}"/>
    ${mood === 'think'
      ? `<path d="M90 158h20" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>`
      : `<path d="M86 154q14 12 28 0" fill="${mood === 'normal' ? 'none' : '#FF7A8A'}" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`}
    <!-- 目 -->
    ${eyes(mood)}
    <!-- 青いスカーフ（CrossBorder の色） -->
    <path d="M62 168q38 18 76 0l4 12q-42 20-84 0z" fill="#2F6FED"/><path d="M118 176l12 18 8-14z" fill="#5B8DF5"/>
  </svg>`;
}

/** 吹き出しつきのボーダーくん */
export function borderkunSays(text, { mood = 'normal', size = 84, tone = '' } = {}) {
  return `<div class="bk-say ${tone}">${borderkun({ size, mood })}<div class="bk-bubble" role="note"><b class="bk-name">ボーダーくん</b><span>${text}</span></div></div>`;
}

// 目が指・マウスの方を見る（1つの見張りで、画面にいる全員を動かす）
const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let raf = 0; let last = null;
function look() {
  raf = 0; if (!last) return;
  for (const eye of document.querySelectorAll('.bk-eye')) {
    const svg = eye.ownerSVGElement; const r = svg.getBoundingClientRect(); if (!r.width) continue;
    const vb = svg.viewBox.baseVal; const k = r.width / vb.width;
    const ex = r.left + (Number(eye.dataset.cx) - vb.x) * k, ey = r.top + (Number(eye.dataset.cy) - vb.y) * k;
    const dx = last.x - ex, dy = last.y - ey; const d = Math.hypot(dx, dy) || 1;
    const m = Math.min(7, d / 18);
    eye.querySelector('.bk-pupil').setAttribute('transform', `translate(${(dx / d) * m} ${(dy / d) * m})`);
  }
}
if (!reduce && typeof window !== 'undefined') {
  const on = (e) => { const p = e.touches ? e.touches[0] : e; if (!p) return; last = { x: p.clientX, y: p.clientY }; if (!raf) raf = requestAnimationFrame(look); };
  window.addEventListener('pointermove', on, { passive: true });
  window.addEventListener('pointerdown', on, { passive: true });
  window.addEventListener('touchmove', on, { passive: true });
}

/** お祝いの画面（報告の送信・課題の提出など）。閉じると resolve */
export function celebrate({ title, text = '', button = 'OK' }) {
  return new Promise((resolve) => {
    const old = document.getElementById('bkCelebrate'); if (old) old.remove();
    const colors = ['#FEF56C', '#73D1F5', '#FF7A8A', '#7BE0A8', '#FFFFFF', '#FFB547'];
    const bits = reduce ? '' : Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${colors[i % colors.length]};animation-delay:${(i % 7) * 0.12}s;animation-duration:${2.2 + (i % 5) * 0.35}s;transform:rotate(${i * 29}deg)"></i>`).join('');
    const el = document.createElement('div');
    el.id = 'bkCelebrate'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title);
    el.innerHTML = `<div class="bk-confetti" aria-hidden="true">${bits}</div>
      <div class="bk-cel-in">${borderkun({ size: 190, mood: 'cheer' })}
        <h2>${title}</h2>${text ? `<p>${text}</p>` : ''}
        <button type="button" class="bk-cel-btn">${button}</button></div>`;
    document.body.appendChild(el);
    const btn = el.querySelector('.bk-cel-btn'); btn.focus();
    const close = () => { el.classList.add('out'); setTimeout(() => { el.remove(); resolve(); }, reduce ? 0 : 220); };
    btn.addEventListener('click', close);
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  });
}
