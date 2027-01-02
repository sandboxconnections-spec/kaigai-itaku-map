// さがす：参加企業（過去の年度も）・関連企業と商品・自治体案件・展示会・インポーター・学生・画面を、1つの欄から探す
// 探すのは、この人が各画面で見られるものだけ（partner には、新着候補・EC・学生・メンバーを出さない）。どこにも送らない
import { esc } from './worldmap.js';

const PER = 5;   // 種類ごとに、はじめに出す数
const F = { ctx: null, rows: null, loading: null, fails: [], more: new Set(), timer: 0 };
const SCREENS = [['projects', '参加企業', '調査 ステップ 見込み客 記録 確認事項'], ['map', '自治体の仕事', '国内自治体案件 委託 公募 地図 カレンダー 締切'], ['subs', '補助金を探す', '助成金 国 県 市'], ['inbox', '新着候補', '公募'], ['fairs', '海外展示会', '商談会 ジェトロ'],
  ['importers', '海外インポーター', 'バイヤー 輸入業者'], ['companies', '関連企業・商品', '現地調査'], ['ec', 'EC', 'Lazada Shopee アリババ 文言 記入代行 出品 送料 資料から入れる'], ['intel', 'インテリジェンス', '契約 納品 有事対応 概況報告 情勢'], ['price', '料金表', 'メニュー 料金 価格 値段'], ['students', '学生', '報告 出張申請 ログイン番号 お知らせ 学習キット'], ['world', '海外ニュース', 'タイ インド ベトナム 情勢 制度 関税 下調べ'], ['news', '海外まるごと新聞', 'メール 配信 BCC 宛先 配信停止 ニュース メルマガ'], ['members', 'メンバー', '承認 停止 パスワード']];

/** 照合用：全角・半角、大文字・小文字、ひらがな・カタカナのちがいを無くす */
export const fold = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
/** 探す：空白で区切った言葉を全部ふくむもの。題名に当たったものを先に、題名の頭から当たったものをいちばん先に */
export function search(rows, q) {
  const words = fold(q).split(/[\s、,]+/).filter(Boolean); if (!words.length) return [];
  return rows.map((r) => {
    const t = r.ft ??= fold(r.title), all = r.fa ??= `${t} ${fold(r.sub)} ${fold(r.text)}`;
    if (!words.every((w) => all.includes(w))) return null;
    return { r, s: t.startsWith(words[0]) ? 2 : words.every((w) => t.includes(w)) ? 1 : 0 };
  }).filter(Boolean).sort((a, b) => b.s - a.s).map((x) => x.r);
}

async function load() {
  const ctx = F.ctx; F.fails = [];
  const from = (name, file) => import(file).then((m) => m.findRows(ctx)).catch(() => { F.fails.push(name); return []; });
  const parts = await Promise.all([from('参加企業', './projects.js'), from('関連企業・商品', './companies.js'), from('海外展示会', './fairs.js'), from('海外インポーター', './importers.js')]);
  const screens = SCREENS.filter(([t]) => ctx.can(t)).map(([t, title, text]) => ({ kind: '画面', title, sub: '', text, tab: t }));
  // 自治体案件は、もう読んであるものを使う
  F.rows = [...parts[0], ...parts[1], ...ctx.caseRows(), ...parts[2], ...parts[3], ...screens];
}
function paint() {
  const box = document.querySelector('#fdOut'); if (!box) return;
  const q = document.querySelector('#fdQ').value;
  if (!q.trim()) { box.innerHTML = '<p class="note">会社名・商品名・国・キーワードを入れる。空白で区切ると、両方をふくむものだけになる。</p>'; return; }
  if (!F.rows) { box.innerHTML = '<p class="note">読み込み中…</p>'; return; }
  const hit = search(F.rows, q); const kinds = [...new Set(hit.map((r) => r.kind))];
  const order = [...new Set(F.rows.map((r) => r.kind))]; kinds.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const fail = F.fails.length ? `<p class="note warn" role="alert">${esc(F.fails.join('・'))}は読み込めなかった。ここに出ていなくても、登録されていることがある。</p>` : '';
  box.innerHTML = `${fail}${kinds.map((k) => {
    const l = hit.filter((r) => r.kind === k); const all = F.more.has(k);
    return `<section><h3>${esc(k)}<span>${l.length}件</span></h3><div class="hlist">${(all ? l.slice(0, 100) : l.slice(0, PER)).map((r) => `<button type="button" class="hrow" data-fd="${F.rows.indexOf(r)}"><span><b>${esc(r.title)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></button>`).join('')}</div>${!all && l.length > PER ? `<button type="button" class="linkbtn" data-fdmore="${esc(k)}">ほか${l.length - PER}件も出す</button>` : ''}${all && l.length > 100 ? '<p class="note">上から100件まで。言葉を足して絞ってほしい。</p>' : ''}</section>`;
  }).join('') || `<p class="empty">「${esc(q.trim())}」は見つからなかった。短い言葉や、別の書き方でも試してほしい。</p>`}`;
}
async function go(r) {
  document.querySelector('#dFind').close();
  if (r.pick) await r.pick();   // その画面に「これを出して」と伝えてから開く
  F.ctx.go(r.tab);
}
export function open(ctx, q = '') {
  F.ctx = ctx; F.more.clear();
  let d = document.querySelector('#dFind');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'dFind'; d.className = 'wide find'; d.setAttribute('aria-label', '検索');
    d.innerHTML = `<div class="dhead"><label for="fdQ">検索</label><button type="button" class="btn" data-fdclose aria-label="閉じる">×</button></div>
      <input id="fdQ" type="search" autocomplete="off" placeholder="例：庭園　タイ"><div id="fdOut" aria-live="polite"></div>`;
    document.body.appendChild(d);
    d.querySelector('#fdQ').addEventListener('input', () => { F.more.clear(); clearTimeout(F.timer); F.timer = setTimeout(paint, 120); });
    d.querySelector('#fdQ').addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); d.close(); return; }   // 1回で閉じる（検索欄は、1回目の Esc で文字だけ消すため）
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); clearTimeout(F.timer); paint(); d.querySelector('[data-fd]')?.focus(); } });
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-fdclose]')) { d.close(); return; }
      const m = e.target.closest('[data-fdmore]'); if (m) { F.more.add(m.dataset.fdmore); paint(); return; }
      const b = e.target.closest('[data-fd]'); if (b) go(F.rows[+b.dataset.fd]);
    });
  }
  if (q) d.querySelector('#fdQ').value = q;
  d.showModal(); d.querySelector('#fdQ').select();
  // 開くたびに、いま画面が持っているデータで作り直す（足したばかりのものも出す）
  F.rows = null; paint(); load().then(paint);
}
