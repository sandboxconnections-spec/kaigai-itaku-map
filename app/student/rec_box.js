// 調査の記録の「送る箱」（受付表 No.61・194）：写真・録音・メモを、送り終わるまでこの端末の中（IndexedDB）に残す
// 電波が戻ったら自動で送る。写真は、読み取った商品名と値段を学生が確認してから送る（確認が無くても、10分たつか開き直したら送る。送るのは止めない）
// 行の番号・写真と録音の置き場の名前を、はじめに端末で決める。途中で切れて送り直しても、同じ記録が2つできない
// ここは決まりだけ（画面は rec_ui.js、つなぐのは student.js）。試験：supabase/checks/rec_box_check.mjs・scripts/offline_report.mjs
import { saveDraft, loadDraft, clearDraft } from './draft.js';
import { isNetErr } from '../net.js';
import { CUR, FAR, median, MIN_N, RANGE } from '../record_alerts.js';

export const CHECK_MS = 10 * 60e3;
const B36 = (n, rnd) => Array.from({ length: n }, () => Math.floor(rnd() * 36).toString(36)).join('');
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);

/** 送る1件を作る。row は表に入れる形（写真は、読み取りの前の分だけ）。photos は縮めた Blob */
export function makeRec({ table, type, row, photos = [], audio = null, pos = null, sid, day, now = Date.now(), rnd = Math.random }) {
  const k = `${day}-${now.toString(36)}${B36(6, rnd)}`; const at = new Date(now).toISOString();
  return { id: (table === 'field_observations' ? 'o' : 'rr') + now.toString(36) + B36(8, rnd), table, type, at, row: table === 'field_observations' ? { ...row, captured_at: at } : row,
    photos: photos.map((blob, i) => ({ blob, path: `${sid}/photos/${k}${i}.jpg`, up: false })), audio: audio?.blob?.size ? { blob: audio.blob, mime: audio.mime, seconds: audio.seconds, path: `${sid}/records/${k}.${audio.ext}`, up: false } : null,
    pos, read: null, fix: null, ask: table === 'field_observations', hold: '', checkAt: 0, err: '' };
}
/** 自動で送ってよいか。hold：''＝待っている・'check'＝値段の確認を待っている・'ng'＝断られた */
export const canSend = (x, now) => !x.hold || (x.hold === 'check' && now - (x.checkAt || 0) >= CHECK_MS);
/** 送った結果。done＝消す・wait＝残して待つ・ng＝人に聞く */
export const resultOf = (err) => (!err ? 'done' : isNetErr(err) ? 'wait' : 'ng');
export const isDup = (e) => /exists|duplicate|23505|409/i.test(`${e?.message || ''} ${e?.code || ''} ${e?.statusCode || ''}`);

// 値段の文字 → 数。「1,250」「฿89」「35.000」（ベトナムの千の区切り）
export function toPrice(v, cur = '') { let s = String(v ?? '').normalize('NFKC').replace(/[^\d.,]/g, ''); if (!s) return null; if (['VND', 'IDR'].includes(cur)) s = s.replace(/[.,](?=\d{3}(\D|$))/g, ''); s = s.replace(/,/g, ''); const n = num(s); return n == null || n < 0 ? null : n; }
/** 画面に出す・保存する4つの欄。確認ずみ（full）なら学生の値だけ。まだなら、学生が入れた所だけを優先して、残りは読み取りの値 */
export function shown(x) {
  const e = x.read?.ext || {}, f = x.fix || {}; const s = (k) => (typeof e[k] === 'string' ? e[k] : '');
  const typed = f.price != null; const price = f.full || typed ? f.price ?? null : typeof e.price === 'number' ? e.price : null;
  return { product_name: f.full ? f.product_name || '' : f.product_name || s('product_name'), price, currency: price == null ? '' : f.full || typed ? f.currency || '' : s('currency'), store: (f.store ?? x.row.store) || '' };
}
/** 表に入れる行 */
export function rowOf(x) {
  if (x.table !== 'field_observations') return { id: x.id, ...x.row };
  const e = x.read?.ext || {}, err = x.read?.err || ''; const s = (k) => (typeof e[k] === 'string' ? e[k] : ''); const v = shown(x); const note = x.row.note || '';
  return { id: x.id, ...x.row, ...v, brand: s('brand'), manufacturer_name: s('manufacturer_name'), manufacturer_address: s('manufacturer_address'), importer_name: s('importer_name'), importer_address: s('importer_address'), importer_country: s('importer_country'), barcode: s('barcode'),
    note: note + (err && !v.product_name && v.price == null ? `${note ? '\n' : ''}（写真の読み取りができませんでした。運営が確認します）` : ''), raw: { ...(err ? { error: err } : e), ...(x.fix ? { student: { ...v, checked: !!x.fix.full } } : {}) } };
}
/** 値段の注意（社内ツールの「要確認」の印と同じ数字を使う）。others は、自分が前に送った写真の値段 [{price,currency}] */
export function priceNotes({ price, currency }, country = '', others = []) {
  const out = []; const p = num(price); if (p == null) return out; const home = CUR[country], r = RANGE[currency]; const show = (v) => v.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
  if (!currency) out.push('通貨を選んでください。');
  else if (home && currency !== home) out.push(`${country}の通貨は ${home} です。値札に書いてある通貨か、確認してください。`);
  if (p <= 0) out.push('値段が0になっています。');
  else if (r && (p < r[0] || p > r[1])) out.push(currency === 'VND' && p < 1000 ? `${show(p)} は小さすぎるかもしれません。「35」ではなく「35,000」のように、千の位まで入力してください。` : `${show(p)} ${currency} は、値段の桁が違うかもしれません。小数点の位置も確認してください。`);
  else if (currency) { const v = others.filter((o) => o.currency === currency && num(o.price) > 0).map((o) => +o.price); const m = v.length >= MIN_N ? median(v) : null; if (m && (p >= m * FAR || p <= m / FAR)) out.push(`これまでの記録（真ん中は ${show(m)}）と、桁が違います。値札の数字を確認してください。`); }
  return out;
}

// 端末に残す。1件ずつ分けて置く（写真が大きいので、1件直すたびに全部を書き直さない）
const idx = (no) => 'records:' + no, one = (no, id) => `records:${no}:${id}`;
export async function saveRec(no, x, all) { const a = await saveDraft(one(no, x.id), x); const b = await saveDraft(idx(no), all.map((y) => y.id)); return a !== false && b !== false; }
export async function dropRec(no, id, all) { await saveDraft(idx(no), all.map((y) => y.id)); await clearDraft(one(no, id)); }
export async function loadRecs(no) { const ids = await loadDraft(idx(no)); if (!Array.isArray(ids)) return []; return (await Promise.all(ids.map((id) => loadDraft(one(no, id))))).filter((x) => x?.id && x.row); }

/** 1件を送る：読み取り → 写真・録音を置く → 行を入れる → 置き場と位置。keep() は、1つ進むたびに端末に残す */
export async function pushRec(sb, x, { sid, toB64, keep, wait }) {
  const put = async (bucket, f, mime, what) => { if (f.up) return; const r = await wait(sb.storage.from(bucket).upload(f.path, f.blob, { contentType: mime, upsert: false }), 180e3); if (r.error && !isDup(r.error)) throw isNetErr(r.error) ? r.error : new Error(`${what}を送れませんでした（${r.error.message}）。`); f.up = true; await keep(); };
  if (x.table === 'field_observations' && !x.read) {
    const images = await Promise.all(x.photos.map(async (p) => ({ image_base64: await toB64(p.blob), media_type: 'image/jpeg' })));
    const r = await wait(sb.functions.invoke('ocr-extract', { body: { mode: 'field_survey', images, country_hint: x.row.country || '' } }), 90e3); if (r.error && isNetErr(r.error)) throw r.error;
    let err = ''; if (r.error || r.data?.error) { err = r.data?.error || '読み取りできませんでした'; try { const j = await r.error?.context?.json?.(); if (j?.error) err = j.error; } catch { /* そのまま */ } }
    x.read = { ext: err ? {} : r.data || {}, err }; await keep(); if (x.ask) return 'check';
  }
  for (const p of x.photos) await put('student-photos', p, 'image/jpeg', '写真'); if (x.audio) await put('student-audio', x.audio, x.audio.mime, '録音');
  const ins = (row) => wait(sb.from(x.table).insert(row), 60e3); let { error } = await ins(rowOf(x));
  if (error && (error.code === '23503' || /foreign key/i.test(error.message || '')) && x.row.plan_item_id) { x.row.plan_item_id = null; await keep(); ({ error } = await ins(rowOf(x))); }   // 電波が無いあいだに、運営が課題をまとめた・消した：課題なしで届ける
  if (error && !isDup(error)) throw isNetErr(error) ? error : new Error(error.message);
  if (x.photos.length || x.audio || x.pos) {
    const r = await wait(sb.from('student_record_private').insert({ student_id: sid, record_table: x.table, record_id: x.id, audio_path: x.audio?.path || '', photo_paths: x.photos.map((p) => p.path), lat: x.pos?.lat ?? null, lng: x.pos?.lng ?? null, accuracy_m: x.pos?.accuracy_m ?? null }), 60e3);
    if (r.error && !isDup(r.error)) throw isNetErr(r.error) ? r.error : new Error(`記録は届きましたが、写真・録音・位置を付けられませんでした（${r.error.message}）。`);
  }
  return 'done';
}
