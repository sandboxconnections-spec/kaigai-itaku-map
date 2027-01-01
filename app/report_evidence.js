// 報告書に足す3枚の中身：調査の概要・取引先の候補・証拠の一覧（受付表 No.152・154・155）
// 画面も PowerPoint も持たない部品。見た目は report_ku_pptx.js
// 決まり：確認済みの記録だけ／学生の名前・相手の氏名・連絡先は入れない／店の名前は出さず売り場の種類で書く／「分からないこと」は数から自動で出し、運営が消せない
import { matchBuyers, reasonOf, shortCat } from './buyer_match.js';

const AGES = ['20代', '30代', '40代', '50代', '60代'];
const one = (t, n) => { const x = String(t || '').split(/\r?\n/).map((v) => v.trim()).find(Boolean) || ''; return x.length > n ? `${x.slice(0, n - 1)}…` : x; };
const uniq = (a) => [...new Set(a.filter(Boolean))];
// メール・電話番号のようなものは、声にも出典にも出さない
const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s()-]{8,}\d/;

/** 1. 調査の概要：目的・場所・時期・件数と、分かること／分からないこと。recs・fobs は確認済みだけを受け取る */
export function overviewOf({ project, recs, fobs, resp, span, small, buy, price, median, currency }) {
  const where = [project.country, project.city].filter(Boolean).join('・');
  const desk = recs.filter((r) => r.kind === '机上調査');
  const meets = recs.filter((r) => r.kind === '打ち合わせ');
  const stores = new Set(fobs.map((o) => (o.store || '').trim()).filter(Boolean)).size;
  const counts = [
    { big: `${desk.length}件`, label: '資料・統計' }, { big: `${stores}店`, label: `店頭・${fobs.length}商品` },
    { big: `${resp.length}名`, label: '消費者の回答' }, { big: `${meets.length}件`, label: '小売店の話' },
  ];
  const can = [
    buy && `答えた${buy.n}名のうち、買いたい人の数`, price && '答えた人が払ってもよい価格の帯',
    median != null && `調べた${stores}店に並ぶ競合の価格`, meets.length && `小売店${meets.length}件が取り扱う条件`, desk.length && '市場の流れと、輸入に必要な手続き',
  ].filter(Boolean).slice(0, 4);
  const ages = uniq(resp.map((r) => (String(r.respondent || '').match(/\d0代/) || [])[0])); const noAge = ages.length ? AGES.filter((a) => !ages.includes(a)) : [];
  const cannot = [
    resp.length && resp.length < small && `市場全体での割合（回答が${small}名未満。傾向として読む）`,
    !resp.length && '消費者が買いたいか（聞き取り票の回答がない）',
    project.city && `${project.city}以外の街での売れ方`,
    noAge.length && `${noAge.join('・')}の考え（答えた人がいない）`,
    '実際に売れる数（試し売りはしていない）', '関税・許可の最終の判断（役所・輸入者に確かめる）',
  ].filter(Boolean).slice(0, 5);
  const purpose = `「${project.product_name || '貴社の商品'}」を${project.country || '現地'}で売り始めるか、どんな条件なら進めるかを、貴社が決めるための材料をそろえる`;
  return { rows: [['目的', purpose], ['場所', where || '—'], ['時期', span || '—'], ['調べた人', '金沢大学 2×2海外調査プログラムの学生'], ['確かめ方', '学生の記録を、事務局が1件ずつ内容を読んで確かめた。確認済みのものだけを使う']], counts, can, cannot,
    auto: `${project.city || project.country || '現地'}の消費者${resp.length}名・店頭${stores}店・小売店${meets.length}件で確かめた`, ok: recs.length + fobs.length > 0 };
}

/** 2. 取引先の候補：運営が選んだ会社（picks = [{ id, why }]）。選んでいなければ、合いそうな順の案を返す（chosen=false） */
export function buyersOf({ project, importers = [], picks = [], conds = [] }) {
  const all = matchBuyers(importers, { product: project.product_name, country: project.country });
  const hitOf = (id) => all.find((x) => x.m.id === id)?.hits || [];
  const row = (m, why) => ({ id: m.id, name: m.name, place: [m.country, m.city].filter(Boolean).join('・'), types: (m.buyer_types || []).join('・'), interests: (m.interests || []).slice(0, 3).map(shortCat), detail: m.detail || '',
    why: why || reasonOf(hitOf(m.id)) || '（選んだ理由がまだ）', url: /^https?:\/\//.test(m.url || '') ? m.url : '', source: m.source || '社内で追加' });
  const chosen = picks.map((p) => { const m = importers.find((x) => x.id === p.id); return m && row(m, one(p.why, 60)); }).filter(Boolean).slice(0, 6);
  return { list: chosen, suggested: all.slice(0, 10).map((x) => row(x.m, '')), prepare: conds.map((c) => ({ label: c.label, text: one(c.items[0], 40) })).slice(0, 4), found: all.length, ok: chosen.length > 0 };
}

/** 3. 証拠の一覧：写真（印がそろったもの）・声の引用・資料の出典・断り書き */
export function evidenceOf({ recs, photos = [], resp, small }) {
  const voices = recs.filter((r) => (r.kind === 'インタビュー' || r.kind === '打ち合わせ') && (r.quotes || '').trim() && !CONTACT.test(r.quotes))
    .map((r) => ({ who: r.kind === '打ち合わせ' ? [r.venue_type, r.counterpart_role].filter(Boolean).join('の') || '小売店' : r.target === '消費者' ? one(r.respondent, 20) || '消費者' : '小売店の担当', text: one(r.quotes, 44), on: (r.recorded_on || '').slice(0, 7).replace('-', '/') }));
  const sources = recs.filter((r) => r.kind === '机上調査').map((r) => {
    const url = (String(r.findings || '').match(/https?:\/\/[^\s）)」、。]+/) || [])[0] || ''; let host = ''; try { host = url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { /* 形のくずれた URL は出さない */ }
    return { text: one(String(r.findings || '').replace(url, ''), 38), host, url: host ? url : '', on: (r.recorded_on || '').slice(0, 7).replace('-', '/') };
  });
  const note = [`数字は、調べた店と答えた${resp.length}名の範囲での目安${resp.length < small ? `（${small}名未満）` : ''}。売上や取引を約束するものではない`, '価格・制度・会社の情報は調べた時点のもの。取引の前に、最新の情報を役所・輸入者に確かめる', '写真は、人の顔が写っておらず、店の了解があるものだけ。相手と学生の名前は載せていない'];
  return { photos: photos.slice(0, 6), voices: voices.slice(0, 4), voicesAll: voices.length, sources: sources.slice(0, 3), sourcesAll: sources.length, noSource: sources.filter((x) => !x.host).length, note, ok: !!(voices.length || sources.length || photos.length) };
}
