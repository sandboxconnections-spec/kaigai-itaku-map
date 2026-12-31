// はじめの設定ガイド（絵とステップ）：ホーム画面に追加 → 通知を許可 → 課題が届いたら
// ボーダーくんと、スマホの画面を簡単にした絵で1枚ずつ進む。iPhone と Android で手順を分ける
// 紙1枚の版は starter-a4.html（中身をそろえる）
import { borderkun } from './borderkun.js';

const INK = '#27313A', BLUE = '#2F6B7E', RED = '#A93440', SKY = '#9CC3CD';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- スマホの画面の絵（線は INK・強調は赤い丸） ----
const phone = (inner, label) => `<svg viewBox="0 0 160 260" class="sg-phone" role="img" aria-label="${esc(label)}">
  <rect x="6" y="4" width="148" height="252" rx="22" fill="#fff" stroke="${INK}" stroke-width="5"/>
  <rect x="60" y="12" width="40" height="8" rx="4" fill="${INK}"/>${inner}</svg>`;
const ring = (x, y, r = 16) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${RED}" stroke-width="4" class="sg-ring"/>`;
const cbIcon = (x, y, s = 30) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.24}" fill="${SKY}"/><path d="M${x + s * .3} ${y + s * .52}h${s * .4}M${x + s * .5} ${y + s * .32}v${s * .4}" stroke="#fff" stroke-width="${s * .1}" stroke-linecap="round"/>`;
const lines = (y, n = 3) => Array.from({ length: n }, (_, i) => `<rect x="22" y="${y + i * 14}" width="${i === n - 1 ? 70 : 116}" height="7" rx="3.5" fill="#E3E7EF"/>`).join('');
const btn = (x, y, w, text, on) => `<rect x="${x}" y="${y}" width="${w}" height="24" rx="12" fill="${on ? BLUE : '#fff'}" stroke="${on ? BLUE : INK}" stroke-width="2.5"/><text x="${x + w / 2}" y="${y + 16.5}" font-size="11" font-weight="700" text-anchor="middle" fill="${on ? '#fff' : INK}">${esc(text)}</text>`;

const PIC = {
  bell: phone(`<rect x="18" y="34" width="124" height="44" rx="10" fill="#F3F5F9" stroke="${INK}" stroke-width="2.5"/>${cbIcon(26, 42, 26)}
    <text x="60" y="54" font-size="10" font-weight="700" fill="${INK}">CB Student</text><text x="60" y="68" font-size="8.5" fill="${INK}">運営から新しい課題が届きました</text>
    ${lines(100)}${lines(150)}`, 'スマホに通知が出たところ'),
  safari: phone(`${lines(40)}${lines(90)}<rect x="6" y="208" width="148" height="48" rx="0" fill="#F3F5F9"/><rect x="24" y="190" width="112" height="14" rx="7" fill="#E3E7EF"/>
    <g stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M30 232l-6-6 6-6M50 220l6 6-6 6"/><path d="M80 236v-16M74 225l6-6 6 6M72 230v8h16v-8"/><rect x="104" y="222" width="14" height="14" rx="2"/><path d="M128 222h10v14h-10z"/></g>
    ${ring(80, 228, 15)}`, 'Safari の画面の下にある共有ボタン'),
  share: phone(`<rect x="6" y="96" width="148" height="160" rx="16" fill="#F3F5F9"/>
    <rect x="16" y="110" width="128" height="26" rx="6" fill="#fff"/><text x="26" y="127" font-size="10" fill="${INK}">コピー</text>
    <rect x="16" y="142" width="128" height="26" rx="6" fill="#fff"/><text x="26" y="159" font-size="10" font-weight="700" fill="${INK}">ホーム画面に追加</text>
    <rect x="118" y="148" width="14" height="14" rx="3" fill="none" stroke="${INK}" stroke-width="2"/><path d="M125 151v8M121 155h8" stroke="${INK}" stroke-width="2"/>
    <rect x="16" y="174" width="128" height="26" rx="6" fill="#fff"/><text x="26" y="191" font-size="10" fill="${INK}">ブックマークを追加</text>
    <ellipse cx="80" cy="155" rx="70" ry="20" fill="none" stroke="${RED}" stroke-width="4" class="sg-ring"/>`, '共有の一覧の「ホーム画面に追加」'),
  add: phone(`<text x="20" y="44" font-size="10" fill="${BLUE}">キャンセル</text><text x="122" y="44" font-size="10" font-weight="700" fill="${BLUE}">追加</text>${ring(132, 40, 16)}
    ${cbIcon(22, 62, 40)}<text x="72" y="80" font-size="11" font-weight="700" fill="${INK}">CB Student</text><text x="72" y="96" font-size="8" fill="#6B7280">ホーム画面に追加されます</text>${lines(130)}`, '右上の「追加」'),
  home: phone(`${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => (r === 2 && c === 1 ? '' : `<rect x="${20 + c * 32}" y="${40 + r * 40}" width="24" height="24" rx="6" fill="#E3E7EF"/>`)).join('')).join('')}
    ${cbIcon(49, 117, 28)}<text x="63" y="158" font-size="7" text-anchor="middle" fill="${INK}">CB Student</text>${ring(63, 131, 22)}`, 'ホーム画面の CB Student のアイコン'),
  login: phone(`${cbIcon(65, 40, 30)}<text x="80" y="92" font-size="10" font-weight="700" text-anchor="middle" fill="${INK}">ログイン</text>
    <rect x="22" y="104" width="116" height="22" rx="6" fill="#fff" stroke="${INK}" stroke-width="2"/><text x="30" y="119" font-size="8" fill="#6B7280">ログイン番号</text>
    <rect x="22" y="134" width="116" height="22" rx="6" fill="#fff" stroke="${INK}" stroke-width="2"/><text x="30" y="149" font-size="8" fill="#6B7280">パスワード</text>
    ${btn(22, 168, 116, 'ログインする', true)}`, 'アイコンから開いてログインし直す'),
  chrome: phone(`<rect x="18" y="28" width="104" height="18" rx="9" fill="#E3E7EF"/><g fill="${INK}"><circle cx="138" cy="31" r="2.6"/><circle cx="138" cy="38" r="2.6"/><circle cx="138" cy="45" r="2.6"/></g>${ring(138, 38, 13)}
    ${lines(66)}${lines(116)}${lines(166)}`, 'Chrome の右上の︙'),
  menu: phone(`${lines(40)}<rect x="56" y="26" width="92" height="150" rx="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
    <text x="64" y="48" font-size="9" fill="${INK}">新しいタブ</text><text x="64" y="72" font-size="9" fill="${INK}">履歴</text>
    <text x="64" y="98" font-size="9" font-weight="700" fill="${INK}">ホーム画面に追加</text><text x="64" y="112" font-size="7.5" fill="#6B7280">（アプリをインストール）</text>
    <text x="64" y="138" font-size="9" fill="${INK}">設定</text><ellipse cx="102" cy="102" rx="50" ry="17" fill="none" stroke="${RED}" stroke-width="4" class="sg-ring"/>`, 'メニューの「ホーム画面に追加」'),
  allow: phone(`${lines(36)}<rect x="6" y="4" width="148" height="252" rx="22" fill="rgba(31,36,51,.35)"/>
    <rect x="20" y="86" width="120" height="96" rx="14" fill="#fff"/><text x="80" y="108" font-size="9" font-weight="700" text-anchor="middle" fill="${INK}">"CB Student" は通知を</text><text x="80" y="121" font-size="9" font-weight="700" text-anchor="middle" fill="${INK}">送信します。よろしいですか？</text>
    ${btn(26, 146, 52, '許可しない', false)}${btn(84, 146, 50, '許可', true)}${ring(109, 158, 22)}`, '確認で「許可」を押す'),
  card: phone(`<rect x="16" y="32" width="128" height="118" rx="12" fill="#fff" stroke="#8F5B10" stroke-width="3"/><text x="26" y="52" font-size="10" font-weight="700" fill="${INK}">運営からの課題</text>
    <text x="26" y="70" font-size="10" font-weight="700" fill="#A93440">あと2日</text><rect x="26" y="78" width="104" height="7" rx="3.5" fill="#E3E7EF"/><rect x="26" y="90" width="80" height="7" rx="3.5" fill="#E3E7EF"/>
    ${btn(26, 112, 108, 'この課題で記録する', true)}${ring(80, 124, 26)}`, 'ホームの「運営からの課題」'),
  settings: phone(`<text x="20" y="44" font-size="11" font-weight="700" fill="${INK}">設定 ＞ 通知</text>
    <rect x="16" y="58" width="128" height="30" rx="8" fill="#F3F5F9"/>${cbIcon(22, 63, 20)}<text x="48" y="77" font-size="9" fill="${INK}">CB Student</text>
    <rect x="16" y="98" width="128" height="30" rx="8" fill="#F3F5F9"/><text x="24" y="117" font-size="9" fill="${INK}">通知を許可</text><rect x="110" y="104" width="28" height="17" rx="8.5" fill="#34C759"/><circle cx="129" cy="112.5" r="7" fill="#fff"/>${ring(124, 113, 19)}`, '設定で通知を許可に戻す'),
  siteset: phone(`<text x="18" y="44" font-size="10" font-weight="700" fill="${INK}">サイトの設定 ＞ 通知</text>
    <rect x="16" y="58" width="128" height="30" rx="8" fill="#F3F5F9"/><text x="24" y="77" font-size="9" fill="${INK}">通知を送信できる</text>
    <rect x="16" y="98" width="128" height="30" rx="8" fill="#F3F5F9"/>${cbIcon(22, 103, 20)}<text x="48" y="117" font-size="9" fill="${INK}">CB Student</text><text x="104" y="117" font-size="9" font-weight="700" fill="#1E7A45">許可</text>${ring(114, 113, 20)}`, 'Chrome のサイトの設定で通知を許可にする'),
};

// ---- ページ ----
const COMMON_END = [
  { pic: 'card', mood: 'happy', t: '課題が届いたら', b: ['通知を押すか、アプリを開く', 'ホームの<b>「運営からの課題」</b>で期限と内容を確認する', '<b>「この課題で記録する」</b>から写真・録音・メモを追加する'] },
];
export const GUIDE = {
  ios: [
    { pic: 'bell', mood: 'happy', t: 'なぜ設定するの？', b: ['運営から「いつまでに・何を調べるか」の課題が届きます', '通知が出れば、現地で見逃しません', '通知の文は<b>「運営から新しい課題が届きました」だけ</b>。企業名は表示されません'] },
    { pic: 'safari', mood: 'normal', t: '1. Safari の共有ボタン', b: ['<b>Safari</b> でアプリを開く', '画面の下の<b>共有ボタン</b>（四角から上向きの矢印）を押す'] },
    { pic: 'share', mood: 'normal', t: '2.「ホーム画面に追加」', b: ['一覧を下に動かして<b>「ホーム画面に追加」</b>を押す'] },
    { pic: 'add', mood: 'normal', t: '3. 右上の「追加」', b: ['名前は CB Student のままで<b>「追加」</b>'] },
    { pic: 'home', mood: 'think', t: '4. アイコンから開く', b: ['ホーム画面の <b>CB Student</b> のアイコンから開く', '<b>ここが大事</b>：iPhone は、アイコンから開いたアプリでないと通知が届きません'] },
    { pic: 'login', mood: 'normal', t: '5. もう一度ログイン', b: ['アイコンから開いたアプリは Safari と別の扱いなので、<b>もう一度ログイン</b>します'] },
    { pic: 'allow', mood: 'happy', t: '6. 通知を許可', b: ['ホームの「初めの設定」で<b>「通知を許可する」</b>', '確認で<b>「許可」</b>（「許可しない」を押さない）'] },
    ...COMMON_END,
    { pic: 'settings', mood: 'think', t: '困ったとき', b: ['「許可しない」を押した → <b>設定 → 通知 → CB Student →「通知を許可」をオン</b>', '「通知を許可する」が表示されない → Safari のまま。アイコンから開き直す', 'iOS 16.4 以降が必要（設定 → 一般 → 情報）'] },
  ],
  android: [
    { pic: 'bell', mood: 'happy', t: 'なぜ設定するの？', b: ['運営から「いつまでに・何を調べるか」の課題が届きます', '通知が出れば、現地で見逃しません', '通知の文は<b>「運営から新しい課題が届きました」だけ</b>。企業名は表示されません'] },
    { pic: 'chrome', mood: 'normal', t: '1. Chrome の︙', b: ['<b>Chrome</b> でアプリを開く', '右上の<b>︙</b>を押す'] },
    { pic: 'menu', mood: 'normal', t: '2.「ホーム画面に追加」', b: ['<b>「ホーム画面に追加」</b>（または「アプリをインストール」）を押す', 'アプリの中に「ホーム画面に追加する」ボタンが出たら、それでも同じ'] },
    { pic: 'home', mood: 'normal', t: '3. アイコンから開く', b: ['ホーム画面の <b>CB Student</b> のアイコンから開く'] },
    { pic: 'allow', mood: 'happy', t: '4. 通知を許可', b: ['ホームの「初めの設定」で<b>「通知を許可する」</b>', '確認で<b>「許可」</b>（「許可しない」を押さない）'] },
    ...COMMON_END,
    { pic: 'siteset', mood: 'think', t: '困ったとき', b: ['「許可しない」を押した → <b>Chrome の︙ → 設定 → サイトの設定 → 通知</b>で許可', '通知が表示されない → おやすみモード・省電力モードを確認する'] },
  ],
};

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// 開く：画面いっぱいの dialog。← → とスワイプ、点で進み具合。at に絵の名前（例 'safari'）を渡すと、そのページから始める
export function openSetupGuide({ os, at } = {}) {
  let d = document.getElementById('setupGuide');
  if (!d) { d = document.createElement('dialog'); d.id = 'setupGuide'; d.className = 'sguide'; d.setAttribute('aria-label', '初めの設定ガイド'); document.body.appendChild(d); }
  const o = os || (isIOS() ? 'ios' : 'android');
  d._st = { os: o, i: at ? Math.max(0, GUIDE[o].findIndex((p) => p.pic === at)) : 0 };
  const paint = () => {
    const st = d._st; const pages = GUIDE[st.os]; const p = pages[st.i]; const last = st.i === pages.length - 1;
    d.innerHTML = `<div class="sg-top"><div class="sg-os" role="tablist" aria-label="スマホの種類">${[['ios', 'iPhone'], ['android', 'Android']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${st.os === k}" class="${st.os === k ? 'on' : ''}" data-os="${k}">${l}</button>`).join('')}</div>
        <button type="button" class="sg-x" data-close aria-label="閉じる">×</button></div>
      <div class="sg-scene"><div class="sg-kun">${borderkun({ size: 92, mood: p.mood })}</div>${PIC[p.pic]}</div>
      <h2 class="sg-t">${p.t}</h2><ul class="sg-b">${p.b.map((x) => `<li>${x}</li>`).join('')}</ul>
      <div class="sg-dots" aria-label="${st.i + 1}／${pages.length}">${pages.map((_, k) => `<i class="${k === st.i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="sg-nav"><button type="button" class="btn" data-prev${st.i ? '' : ' disabled'}>もどる</button>
        ${last ? '<button type="button" class="btn primary" data-close>分かった</button>' : '<button type="button" class="btn primary" data-next>つぎへ</button>'}</div>`;
  };
  d._paint = paint; paint();
  if (!d.open) d.showModal();
  if (d.dataset.wired) return;
  d.dataset.wired = '1';
  const go = (n) => { const s = d._st; const len = GUIDE[s.os].length; s.i = Math.max(0, Math.min(len - 1, s.i + n)); d._paint(); };
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { d.close(); return; }
    const o = e.target.closest('[data-os]'); if (o) { d._st.os = o.dataset.os; d._st.i = 0; d._paint(); return; }
    if (e.target.closest('[data-next]')) go(1);
    if (e.target.closest('[data-prev]')) go(-1);
  });
  d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); });
  let x0 = null;
  d.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  d.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); x0 = null; });
}
