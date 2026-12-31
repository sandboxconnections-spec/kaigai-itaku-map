// スマホ（幅760px以下）で使いやすくする：横に長い表を、1行＝1枚のカードにする。見出しは各欄の上に出す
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
let wait = 0;
const later = () => { if (MQ.matches && !wait) wait = requestAnimationFrame(() => { wait = 0; toCards(document); }); };
export function start() {
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  MQ.addEventListener('change', later); later();
}
