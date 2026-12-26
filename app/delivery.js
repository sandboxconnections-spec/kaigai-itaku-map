// 納品前の確認（v38）：企業に出す前に、SandBoxConnections と日本エージェンシーの両方が同じ5つを見る
// 項目を足す・消すときは、DB の delivery_items_ok（v38_share_and_delivery.sql）も同じにする（試験で確かめる）
export const SIDES2 = ['SandBoxConnections', '日本エージェンシー'];
export const DITEMS = [
  { id: 'answer', label: '企業の目的に答える結論が、はじめの方に書いてある' },
  { id: 'issue', label: '課題と、次にどうするかの提案がある（聞いた結果を並べただけで終わっていない）' },
  { id: 'source', label: '数字に、出どころか聞いた人数が付いている' },
  { id: 'terms', label: '商品の値段・取引の条件を、企業に確かめてある' },
  { id: 'private', label: '個人の名前・連絡先、ほかの企業の情報が入っていない' },
];
const has = (row, id) => !!row && Array.isArray(row.items) && row.items.includes(id);
export const rowOf = (rows, pid, side) => rows.find((r) => r.project_id === pid && r.side === side);
export const sideDone = (row) => DITEMS.every((x) => has(row, x.id));
export const waiting = (rows, pid) => SIDES2.filter((s) => !sideDone(rowOf(rows, pid, s)));
export const allDone = (rows, pid) => waiting(rows, pid).length === 0;
/** 「納品完了」にするときの注意。調査中から完了にするときだけ（過去の企業の記録を直すときは出さない） */
export function finishNote(rows, pid, from, to) {
  if (to !== '納品完了' || !/^STEP[1-5]$/.test(from || '')) return '';
  const w = waiting(rows, pid);
  return w.length ? `納品前の確認が、まだそろっていない（${w.join('・')}）。このまま「納品完了」にするなら、もう一度「保存する」を押す。` : '';
}
export const stateText = (row) => (sideDone(row) ? '確認した' : row && row.items && row.items.length ? `途中（${row.items.length}/${DITEMS.length}）` : 'まだ');
