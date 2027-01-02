// 名刺（担当者とメール）をまとめて入れる：貼り付けた表を読み、参加企業と照らし合わせる。計算だけの部品（試験：supabase/checks/mail_import_check.mjs）
// 会社名がぴったり合う行だけを、そのまま登録できる。似ているだけの行は、人が企業を選ぶまで登録しない（別の会社のメールを付けないため）
const t = (v) => String(v ?? '').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const CORP = /株式会社|有限会社|合同会社|合資会社|合名会社|\((?:株|有|同|資|名)\)|㈱|㈲/g;
/** 会社名の照らし合わせ用：会社の種類・空白・記号・大文字小文字のちがいを無くす */
export const plain = (v) => t(v).replace(CORP, '').replace(/\(架空\)/g, '').replace(/[\s・･.,、。'’"“”\-‐–—]/g, '').toLowerCase();
const MAIL = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[a-z]{2,}$/i, MAX = 500;

/** 表を読む：Excel・スプレッドシートからの貼り付け（タブ）か、コンマ区切り。" で囲んだセルの中の改行もそのまま読む */
export function cells(text) {
  const s = String(text ?? '').replace(/\r\n?/g, '\n'), sep = s.includes('\t') ? '\t' : ','; const rows = []; let row = [], c = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]; if (q) { if (ch === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; continue; }
    if (ch === '"' && !c) q = true; else if (ch === sep) { row.push(c); c = ''; } else if (ch === '\n') { row.push(c); rows.push(row); row = []; c = ''; } else c += ch;
  }
  row.push(c); rows.push(row); return rows.map((r) => r.map(t)).filter((r) => r.some(Boolean));
}
// 見出しの言葉。先に書いたものから決める（「担当部署」を担当者にしない・「会社メール」を会社名にしない）
const HEAD = [['email', /メール|mail|アドレス/i], ['dept', /部署|所属|部門/], ['title', /役職|肩書/], ['company', /会社|企業|法人|屋号|取引先|社名/], ['contact_name', /担当|氏名|名前/]];
const headOf = (r) => { const m = {}; r.forEach((c, i) => { if (c.length > 20 || c.includes('@')) return; const h = HEAD.find(([k, re]) => m[k] == null && re.test(c)); if (h) m[h[0]] = i; }); return m; };
/** どの列が何か。見出しがあればそれで、無ければ、メールの形と参加企業の名前が多い列から決める */
export function columns(rows, names = []) {
  for (let i = 0; i < Math.min(rows.length, 5); i++) { const m = headOf(rows[i]); if (m.company != null && m.email != null) return { map: m, from: i + 1 }; }
  const w = Math.max(0, ...rows.map((r) => r.length)), known = new Set(names.map(plain)), best = (f, skip = []) => { let b = -1, n = 0; for (let i = 0; i < w; i++) { if (skip.includes(i)) continue; const k = rows.filter((r) => f(r[i] || '')).length; if (k > n) { n = k; b = i; } } return b; };
  const email = best((c) => c.includes('@')); if (email < 0) return { map: null, from: 0 }; let company = best((c) => known.has(plain(c)), [email]); if (company < 0) company = [...Array(w).keys()].find((i) => i !== email) ?? -1; if (company < 0) return { map: null, from: 0 };
  const name = [...Array(w).keys()].find((i) => i !== email && i !== company && rows.some((r) => r[i])); return { map: { company, email, ...(name != null ? { contact_name: name } : {}) }, from: 0 };
}
/** メールのセル：「名前 <a@b.jp>」・mailto: も読む。2つ以上あれば決めずに人に返す */
export function mailOf(v) { const s = t(v).replace(/mailto:/gi, ''); if (!s) return { mail: '', ng: 'メールが空' }; const a = [...new Set((s.match(/[^\s@,;<>()"]+@[^\s@,;<>()"]+/g) || []).map((x) => x.toLowerCase()))]; if (a.length > 1) return { mail: '', ng: 'メールが2つ以上ある' }; return a.length && MAIL.test(a[0]) ? { mail: s.match(/[^\s@,;<>()"]+@[^\s@,;<>()"]+/)[0], ng: '' } : { mail: '', ng: 'メールの形が正しくない' }; }
/** 会社名を参加企業と照らし合わせる。hit＝ぴったり1社／near＝似ている企業（人が選ぶ） */
export function match(name, list) {
  const p = plain(name); if (!p) return { hit: null, near: [] }; const same = list.filter((x) => plain(x.name) === p); if (same.length === 1) return { hit: same[0], near: [] }; if (same.length) return { hit: null, near: same };
  return { hit: null, near: p.length < 2 ? [] : list.filter((x) => { const q = plain(x.name); return q.length >= 2 && (q.includes(p) || p.includes(q)); }).slice(0, 5) };
}
export const NO_NAME = 'ご担当者';
/** list：参加企業 {id,name,state}／contacts：今ある名刺／picks：人が選んだ企業 {行の番号: 企業の番号 か ''}
 * do：add＝登録する・fill＝今ある名刺の空のメールを埋める・pick＝企業を選ぶ・skip＝入れない（why に理由） */
export function plan(text, { list, contacts, picks = {} }) {
  const all = cells(text), { map, from } = columns(all, list.map((x) => x.name)); if (!map) return { rows: [], error: all.length ? 'メールの列が見つからない。会社名・担当者・メールの列がある表を貼る' : '' };
  const body = all.slice(from), seen = new Set(), firstFor = new Set(); let last = '';
  const rows = body.slice(0, MAX).map((r, n) => {
    const g = (k) => (map[k] == null ? '' : r[map[k]] || ''); const o = { n, company: g('company'), contact_name: g('contact_name').slice(0, 120), dept: g('dept').slice(0, 120), title: g('title').slice(0, 120), id: '', near: [] };
    const m = mailOf(g('email')); o.email = m.mail; o.raw = g('email'); if (!o.company && last && (o.email || o.contact_name)) o.company = last; last = o.company;   // 結合したセル：会社名は上の行と同じ
    if (!o.company) return { ...o, do: 'skip', why: '会社名が空' }; const f = match(o.company, list); o.near = f.near; o.exact = !!f.hit; o.id = picks[n] != null ? picks[n] : f.hit?.id || '';
    if (m.ng) return { ...o, do: 'skip', why: m.ng }; if (!o.id) return picks[n] === '' ? { ...o, do: 'skip', why: '入れない' } : { ...o, do: 'pick', why: f.near.length ? '似ている企業がある' : '参加企業に見つからない' };
    const key = `${o.id} ${o.email.toLowerCase()}`, mine = contacts.filter((c) => c.company_id === o.id); if (mine.some((c) => t(c.email).toLowerCase() === o.email.toLowerCase())) return { ...o, do: 'skip', why: 'もう登録してある' }; if (seen.has(key)) return { ...o, do: 'skip', why: '同じ行が上にある' }; seen.add(key);
    const nm = (v) => t(v).replace(/\s/g, ''), old = o.contact_name && mine.find((c) => nm(c.contact_name) === nm(o.contact_name)); if (old && t(old.email)) return { ...o, do: 'skip', why: `この人は、別のメール（${old.email}）で登録してある` }; if (old) { if (seen.has(old.id)) return { ...o, do: 'skip', why: '同じ人が上にある' }; seen.add(old.id); return { ...o, do: 'fill', card: old.id, why: '今ある名刺にメールを足す' }; }
    const main = !mine.length && !firstFor.has(o.id); firstFor.add(o.id); return { ...o, do: 'add', is_main: main, why: '登録する' };
  });
  return { rows, error: '', over: Math.max(0, body.length - MAX) };
}
export const go = (rows) => rows.filter((r) => r.do === 'add' || r.do === 'fill');
export const cardOf = (r) => ({ company_id: r.id, contact_name: r.contact_name || NO_NAME, dept: r.dept, title: r.title, email: r.email, is_main: r.is_main });
/** 「送る」にする企業：今回メールが入る企業のうち、まだ「未定」のものだけ。送らない・配信停止は変えない */
export const toSend = (rows, list) => [...new Set(go(rows).map((r) => r.id))].filter((id) => list.find((x) => x.id === id)?.state === '未定');
/** Excel に貼って埋めてもらう表：まだメールの無い企業の名前 */
export const template = (list) => ['会社名\t担当者\tメール', ...list.filter((x) => x.id && !x.contact && !['送らない', '配信停止'].includes(x.state)).map((x) => `${x.name}\t\t`)].join('\n');
