// 海外ニュース（v57）の読み書き。画面・概況報告・調査報告書・新聞が、ここから読む。表がまだ無ければ null を返す（ほかの画面を止めない）
import { FIELDS, parse, SAMPLE_TEXT, srcOf } from './news_stock.js';
import { SAMPLE } from './news_sample.js';
const cols = (x) => Object.fromEntries(FIELDS.map((k) => [k, x[k]])); let demo = null; const noTable = (e) => ['42P01', 'PGRST205'].includes(e?.code);
// デモ：海外まるごと新聞の見本（公開の情報）と、確認前の1件
function demoList() {
  const src = (s) => srcOf(s.split('\n')[0]); const on = { ベトナム: '2026-12-25', インド: '2026-12-16', タイ: '2026-09-14' };
  const a = SAMPLE.content.items.map((x, i) => ({ id: `nwD${i}`, country: x.country, topic: '税・関税', happened_on: on[x.country], stage: x.country === 'インド' ? '見込み' : '決まったこと', title: x.title, body: x.text.split('\n\n')[0], effect: x.mail_text.split('。').slice(-2)[0] + '。', ...src(x.country === 'タイ' ? x.sources.split('\n')[1] : x.sources), status: '確認済み', confirmed_by: 'demo' }));
  return [{ id: 'nwD9', ...parse(SAMPLE_TEXT)[0], title: '（見本）確認前のニュース', happened_on: '2026-12-20', stage: '検討中', status: '未確認' }, ...a];
}
export async function loadNews(ctx) {
  if (ctx.demo) { demo ||= demoList(); return demo; }
  const { data, error } = await ctx.sb.from('news_items').select('*').order('happened_on', { ascending: false }).limit(1000); if (error) { if (noTable(error)) return null; throw new Error(error.message); } return data;
}
export async function addNews(ctx, list) {
  const rows = list.map(cols); if (ctx.demo) { rows.forEach((x, i) => demo.unshift({ ...x, id: `nwN${Date.now()}${i}`, status: '未確認' })); return rows.length; }
  const { data, error } = await ctx.sb.from('news_items').upsert(rows, { onConflict: 'country,source_url,title', ignoreDuplicates: true }).select('id'); if (error) throw new Error(error.message); return data.length;
}
/** 文を直すか、状態を変える（同時にはしない）。ほかの人が先に直していたら止める */
export async function editNews(ctx, x, patch) {
  if (ctx.demo) { Object.assign(x, patch); if (!('status' in patch) && x.status === '確認済み') x.status = '未確認'; return x; }
  const { data, error } = await ctx.sb.from('news_items').update(patch).eq('id', x.id).eq('updated_at', x.updated_at).select().maybeSingle(); if (error) throw new Error(error.message); if (!data) throw new Error('ほかの人が先に直した。画面を開き直す'); return Object.assign(x, data);
}
/** ホーム：確認待ちの数。表がまだ無ければ0 */
export async function waiting(ctx) { if (ctx.demo) return (await loadNews(ctx)).filter((x) => x.status === '未確認').length; const { count, error } = await ctx.sb.from('news_items').select('id', { count: 'exact', head: true }).eq('status', '未確認'); if (error) { if (noTable(error) || !error.code) return 0; throw new Error(error.message); } return count || 0; }
