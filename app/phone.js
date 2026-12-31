// スマホ（幅760px以下）で使いやすくする：長い一覧は10件ずつ出す。横に長い表を、1行＝1枚のカードにする。見出しは各欄の上に出す
// 画面ごとの作りは変えない。.tscroll の中の表だけを見て、列の名前を欄（data-l）に写す。並べ方は style.css の .pcards
// 比べるための表（料金の3段・週の表）と、もうスマホ用の並べ方がある在庫の表（esT）は、そのまま横に動かす
const MQ = window.matchMedia('(max-width:760px)');
const SKIP = '.esT,.tiers,.wktable';
export function toCards(root) {
  for (const t of root.querySelectorAll('.tscroll > table')) {
    if (t.matches(SKIP)) continue;
    const head = [...(t.tHead?.rows[0]?.cells || [])]; if (head.length < 3 || head.some((c) => c.colSpan > 1)) continue;
    const names = head.map((c) => c.textContent.trim());
    for (const b of t.tBodies) for (const r of b.rows) {
      if (r.dataset.pc) continue; r.dataset.pc = '1';
      if (r.cells.length !== names.length) continue;   // 「ほか◯件」など、まとめた行
      [...r.cells].forEach((c, i) => { if (names[i] && !c.dataset.l) c.dataset.l = names[i]; });
    }
    t.classList.add('pcards');
  }
}
/** 長い一覧：はじめの10件だけ出し、「さらに見る」で20件ずつ足す。絞り込みで件数が変わったら、10件に戻す */
const FIRST = 10, STEP = 20;
export const shownOf = (total, was, old) => (was === total && old ? old : FIRST);
export function shorten(root) {
  for (const l of root.querySelectorAll('.panel .list')) {
    const rows = [...l.children], n = rows.length; const lim = shownOf(n, +l.dataset.n, +l.dataset.lim);
    if (+l.dataset.n !== n) l.dataset.n = n; if (+l.dataset.lim !== lim) l.dataset.lim = lim;
    rows.forEach((x, i) => { if (x.hasAttribute('data-more') !== i >= lim) x.toggleAttribute('data-more', i >= lim); });
    let b = l.nextElementSibling?.matches('.phone-more') ? l.nextElementSibling : null; const left = n - lim;
    if (left <= 0) { b?.remove(); continue; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'btn phone-more'; b.addEventListener('click', () => { l.dataset.lim = +l.dataset.lim + STEP; shorten(document); }); l.after(b); }
    const t = `さらに見る（残り${left}件）`; if (b.textContent !== t) b.textContent = t;
  }
}
let wait = 0;
const later = () => { if (MQ.matches && !wait) wait = requestAnimationFrame(() => { wait = 0; toCards(document); shorten(document); }); };
export function start() {
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  MQ.addEventListener('change', later); later();
}
