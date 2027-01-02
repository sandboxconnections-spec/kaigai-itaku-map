// 聞き取り票（v22・社内ツール）：企業ごとに作る → AIで現地語に下訳 → 運営が直して「使う」→ 学生のスマホで相手が答える → ここで集計
// 決まり：相手の氏名・連絡先は聞かない（属性だけ）。下訳は運営が見直す。できれば現地の人に一度読んでもらう
import { esc } from './worldmap.js';
import { hasContact } from './contacts.js';
import { LANGS, TYPES, TEMPLATE, UI, CHARTS, chartOf, langOfCountry, optCount, optLabelJa, summarize, csvRows, toCsv } from './survey_core.js';
import { typeOf } from './mkt_types.js';
import { layers, layerText } from './resp_layers.js';

const $ = (s, r = document) => r.querySelector(s);
const pct = (x) => `${Math.round(x * 100)}%`;

// ---- 集計の箱（企業を選んだ「調査の記録」に出す）----
export function surveyBoxHtml(project, surveys, responses, { internal = false, itemName = () => '' } = {}) {
  const list = surveys.filter((s) => s.project_id === project.id);
  const head = `<h3>聞き取り票（数字で答える）<span>${list.length}票</span>${internal ? `<button class="chip" data-svnew="${esc(project.id)}">聞き取り票を作る</button>` : ''}</h3>`;
  if (!list.length) return `<section class="svbox">${head}<p class="note">相手に学生のスマホを渡し、${esc(LANGS[langOfCountry(project.country)])}で5段階・はい／いいえ・選択肢で答えてもらう票。回答は数字で集計して、報告書の「消費者の評価」などに使う。</p></section>`;
  return `<section class="svbox">${head}${list.map((s) => {
    const sum = summarize(s, responses); const ly = layers(responses.filter((r) => r.survey_id === s.id).map((r) => r.respondent));
    return `<div class="svitem"><p class="svt"><b>${esc(s.title)}</b> <span class="tag ${s.status === '使う' ? 'ok' : ''}">${esc(s.status)}</span> <span class="note">${esc(LANGS[s.lang] || s.lang)}・${(s.questions || []).length}問・回答 <b>${sum.n}</b>人${s.report_item_id ? `・報告書「${esc(itemName(s.report_item_id))}」` : ''}</span>
        ${internal ? `<button class="chip" data-svedit="${esc(s.id)}">直す</button>` : ''}${sum.n ? `<button class="chip" data-svcsv="${esc(s.id)}">CSVで保存</button>` : ''}</p>
      ${ly.n ? `<p class="note">答えた人の内訳（年代か性別が分かる${ly.n}人）：${esc(layerText(ly))}${ly.lack.length ? `　<b>まだ0人：${esc(ly.lack.join('・'))}</b>` : ''}</p>` : ''}
      ${sum.n ? `<table class="sttable svsum"><thead><tr><th>質問</th><th>答えた人</th><th>結果</th></tr></thead><tbody>${sum.qs.map(({ q, n, dist, mean, yes }, i) => `<tr><td>Q${i + 1} ${esc(q.ja)}<br><small>${esc(TYPES[q.type])}</small></td><td class="num">${n}</td><td>
        ${mean != null ? `<b>平均 ${mean.toFixed(1)}</b>／5　` : ''}${yes != null ? `<b>はい ${pct(yes)}</b>　` : ''}
        <span class="svbars">${dist.map((c, k) => `<span class="svbar" title="${esc(optLabelJa(q, k + 1))}：${c}人"><i style="width:${n ? Math.round(c / n * 100) : 0}%"></i><em>${esc(optLabelJa(q, k + 1))}</em><b>${c}</b></span>`).join('')}</span></td></tr>`).join('')}</tbody></table>` : '<p class="note">まだ回答はない。</p>'}</div>`;
  }).join('')}</section>`;
}

export function downloadCsv(survey, responses, clientName) {
  const blob = new Blob([toCsv(csvRows(survey, responses))], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `聞き取り票_${String(clientName || '').replace(/[\\/:*?"<>|]/g, '')}_${survey.title.replace(/[\\/:*?"<>|]/g, '')}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---- 作る・直す ----
// opts: { ctx, project, survey|null, ritems, save(doc) → 保存した行, remove(id) }
export function openSurveyEditor(opts) {
  const { project, survey } = opts;
  const E = { s: survey ? JSON.parse(JSON.stringify(survey)) : { project_id: project.id, title: '', lang: langOfCountry(project.country), intro_local: '', thanks_local: '', questions: [], status: '下書き', report_item_id: (opts.ritems.find((x) => x.name.includes('消費者の評価')) || {}).id || null } };
  E.s.intro_ja = E.s.intro_ja || ''; E.s.thanks_ja = E.s.thanks_ja || '';
  let d = $('#dSurvey');
  if (!d) { d = document.createElement('dialog'); d.id = 'dSurvey'; d.className = 'wide'; d.setAttribute('aria-label', '聞き取り票'); document.body.appendChild(d); }
  const nextId = () => { let n = 1; const ids = new Set(E.s.questions.map((q) => q.id)); while (ids.has('q' + n)) n++; return 'q' + n; };
  const qHtml = (q, i) => `<div class="svq" data-qi="${i}"><div class="row"><b>Q${i + 1}</b><select class="qType" aria-label="形">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${q.type === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <label class="qch">グラフ <select class="qChart" aria-label="報告書のグラフ">${Object.entries(CHARTS).map(([k, v]) => `<option value="${k}"${(q.chart || 'auto') === k ? ' selected' : ''}>${v}${k === 'auto' ? `（${CHARTS[chartOf({ type: q.type })]}）` : ''}</option>`).join('')}</select></label>
      <button type="button" class="link" data-qup="${i}"${i ? '' : ' disabled'}>上へ</button><button type="button" class="link" data-qdel="${i}">消す</button></div>
    <div class="svpair"><label>日本語<textarea class="qJa" rows="2" maxlength="200">${esc(q.ja || '')}</textarea></label><label>${esc(LANGS[E.s.lang])}（相手が読む）<textarea class="qLocal" rows="2" maxlength="300">${esc(q.local || '')}</textarea></label></div>
    ${q.type === 'choice' ? `<div class="svpair"><label>選択肢（日本語・1行に1つ・2〜6個）<textarea class="qOptJa" rows="4">${esc((q.options || []).map((o) => o.ja).join('\n'))}</textarea></label><label>選択肢（${esc(LANGS[E.s.lang])}）<textarea class="qOptLocal" rows="4">${esc((q.options || []).map((o) => o.local || '').join('\n'))}</textarea></label></div>`
      : `<p class="note">相手に見せる答え：${q.type === 'scale5' ? UI[E.s.lang].scale.map((x, k) => `${k + 1} ${esc(x)}`).join('・') : `${esc(UI[E.s.lang].yes)}・${esc(UI[E.s.lang].no)}`}（決まった文）</p>`}</div>`;
  const paint = (msg = '') => {
    const s = E.s;
    d.innerHTML = `<div class="dhead"><h2>聞き取り票（${esc(project.client_name)}）</h2><button class="btn" data-svclose aria-label="閉じる">×</button></div>
      <p class="note">相手に学生のスマホを渡して答えてもらう。<b>氏名・電話番号・メールは聞かない</b>（属性は学生が「30代女性・会社員」のように入れる）。AIの下訳は必ず見直し、できれば現地の人に一度読んでもらう。</p>
      <div class="svhead"><label>票の名前（社内用）<input id="svTitle" maxlength="80" value="${esc(s.title)}" placeholder="例：減塩しょうゆの試食アンケート"></label>
        <label>相手の言葉<select id="svLang">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${s.lang === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>報告書の項目<select id="svItem"><option value="">—</option>${opts.ritems.filter((x) => x.active !== false).map((x) => `<option value="${esc(x.id)}"${x.id === s.report_item_id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>状態<select id="svSt">${['下書き', '使う', '終了'].map((v) => `<option${s.status === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div class="svpair"><label>最初のあいさつ（日本語）<textarea id="svIntroJa" rows="2" maxlength="200" placeholder="例：日本の調味料についての短い質問です（1分）。名前は聞きません。">${esc(s.intro_ja)}</textarea></label><label>あいさつ（${esc(LANGS[s.lang])}）<textarea id="svIntro" rows="2" maxlength="400">${esc(s.intro_local)}</textarea></label></div>
      <div class="svpair"><label>お礼（日本語）<input id="svThanksJa" maxlength="100" value="${esc(s.thanks_ja)}" placeholder="例：ご協力ありがとうございました"></label><label>お礼（${esc(LANGS[s.lang])}）<input id="svThanks" maxlength="200" value="${esc(s.thanks_local)}"></label></div>
      <div class="svqs">${s.questions.map(qHtml).join('') || '<p class="note">質問はまだない。「ひな形を入れる」か「質問を足す」。</p>'}</div>
      <div class="row"><button type="button" class="btn sm" data-qadd${s.questions.length >= 15 ? ' disabled' : ''}>質問を足す</button>${s.questions.length ? '' : '<button type="button" class="btn sm" data-qtpl>ひな形を入れる</button>'}
        <button type="button" class="btn sm" data-svtr>AIで${esc(LANGS[s.lang])}に下訳（空の欄だけ）</button><button type="button" class="link" data-svtrall>すべて訳し直す</button></div>
      <div class="row"><button type="button" class="btn primary" data-svsave>保存する</button><button type="button" class="btn" data-svclose>やめる</button>${s.id ? '<button type="button" class="btn ghost" data-svdel>この票を消す</button>' : ''}</div>
      <p class="note" id="svMsg" role="status">${esc(msg)}</p>`;
  };
  // 画面の欄 → E.s
  const read = () => {
    const s = E.s; const v = (id) => ($('#' + id)?.value ?? '').trim();
    Object.assign(s, { title: v('svTitle'), lang: v('svLang') || s.lang, report_item_id: v('svItem') || null, status: v('svSt') || s.status, intro_ja: v('svIntroJa'), intro_local: v('svIntro'), thanks_ja: v('svThanksJa'), thanks_local: v('svThanks') });
    d.querySelectorAll('.svq').forEach((el) => {
      const q = s.questions[+el.dataset.qi]; const g = (c) => el.querySelector(c)?.value ?? '';
      q.type = g('.qType') || q.type; q.ja = g('.qJa').trim(); q.local = g('.qLocal').trim(); q.chart = g('.qChart') || q.chart || 'auto';
      if (q.type === 'choice' && el.querySelector('.qOptJa')) {
        const ja = g('.qOptJa').split('\n').map((x) => x.trim()).filter(Boolean), lo = g('.qOptLocal').split('\n').map((x) => x.trim());
        q.options = ja.slice(0, 6).map((x, k) => ({ ja: x, local: lo[k] || '' }));
      }
      if (q.type !== 'choice') delete q.options;
    });
  };
  paint();
  if (!d.open) d.showModal();
  d.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-svclose]')) { d.close(); return; }
    if (t.closest('[data-qadd]')) { read(); E.s.questions.push({ id: nextId(), type: 'scale5', ja: '', local: '' }); paint(); return; }
    if (t.closest('[data-qtpl]')) { read(); for (const x of typeOf(project)?.survey || TEMPLATE) E.s.questions.push({ id: nextId(), type: x.type, ja: x.ja, local: '', ...(x.options ? { options: x.options.map((o) => ({ ja: o, local: '' })) } : {}) }); paint(`${typeOf(project) ? `「${typeOf(project).name}」の` : ''}ひな形を入れた。「〇〇」は商品に合わせて直す。`); return; }
    const del = t.closest('[data-qdel]'); if (del) { read(); E.s.questions.splice(+del.dataset.qdel, 1); paint(); return; }
    const up = t.closest('[data-qup]'); if (up) { read(); const i = +up.dataset.qup; [E.s.questions[i - 1], E.s.questions[i]] = [E.s.questions[i], E.s.questions[i - 1]]; paint(); return; }
    const tr = t.closest('[data-svtr],[data-svtrall]');
    if (tr) {
      read(); const all = tr.hasAttribute('data-svtrall'); const s = E.s; const texts = {};
      if (s.intro_ja && (all || !s.intro_local)) texts.intro = s.intro_ja;
      if (s.thanks_ja && (all || !s.thanks_local)) texts.thanks = s.thanks_ja;
      s.questions.forEach((q, i) => { if (q.ja && (all || !q.local)) texts[`q${i}`] = q.ja; (q.options || []).forEach((o, k) => { if (o.ja && (all || !o.local)) texts[`q${i}.o${k}`] = o.ja; }); });
      if (!Object.keys(texts).length) { $('#svMsg').textContent = '訳す欄がない（日本語が空か、もう訳してある）。'; return; }
      if (Object.values(texts).some((x) => hasContact(x))) { $('#svMsg').textContent = 'メールアドレスか電話番号のようなものが入っている。外してから訳す。'; return; }
      tr.disabled = true; $('#svMsg').textContent = `${Object.keys(texts).length}か所を${LANGS[s.lang]}に下訳しています。`;
      try {
        let got;
        if (opts.ctx.demo) got = Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, `（デモの下訳・${LANGS[s.lang]}）${v}`]));
        else {
          const { data, error } = await opts.ctx.sb.functions.invoke('ocr-extract', { body: { mode: 'survey_translate', lang: s.lang, texts } });
          if (error) { let m = data?.error; try { m ||= (await error.context?.json?.())?.error; } catch { /* そのまま */ } throw new Error(m || error.message); }
          got = data.texts || {};
        }
        if (got.intro) s.intro_local = got.intro; if (got.thanks) s.thanks_local = got.thanks;
        s.questions.forEach((q, i) => { if (got[`q${i}`]) q.local = got[`q${i}`]; (q.options || []).forEach((o, k) => { if (got[`q${i}.o${k}`]) o.local = got[`q${i}.o${k}`]; }); });
        paint(`${Object.keys(got).length}か所を下訳した。必ず読み直して、おかしなところを直してから「使う」にする。`);
      } catch (err) { tr.disabled = false; $('#svMsg').textContent = '下訳できなかった：' + err.message; }
      return;
    }
    if (t.closest('[data-svdel]')) {
      if (!E.s.id) return;
      t.closest('[data-svdel]').disabled = true;
      try { await opts.remove(E.s.id); d.close(); } catch (err) { $('#svMsg').textContent = '消せなかった：' + err.message; }
      return;
    }
    if (t.closest('[data-svsave]')) {
      read(); const s = E.s; const msg = $('#svMsg');
      if (!s.title) { msg.textContent = '票の名前を入れてほしい。'; return; }
      if (s.questions.some((q) => !q.ja)) { msg.textContent = '日本語が空の質問がある。'; return; }
      if (s.questions.some((q) => q.type === 'choice' && (q.options || []).length < 2)) { msg.textContent = '選択肢は2〜6個にしてほしい。'; return; }
      if ([s.title, s.intro_ja, s.intro_local, ...s.questions.flatMap((q) => [q.ja, q.local, ...(q.options || []).flatMap((o) => [o.ja, o.local])])].some((x) => hasContact(x || ''))) { msg.textContent = 'メールアドレスか電話番号のようなものが入っている。'; return; }
      if (s.status === '使う') {
        const miss = s.questions.findIndex((q) => !q.local || (q.options || []).some((o) => !o.local));
        if (!s.questions.length) { msg.textContent = '質問が1つもない。'; return; }
        if (miss >= 0) { msg.textContent = `Q${miss + 1} の${LANGS[s.lang]}が空。訳してから「使う」にする。`; return; }
      }
      const doc = { project_id: s.project_id, title: s.title, lang: s.lang, intro_ja: s.intro_ja, intro_local: s.intro_local, thanks_ja: s.thanks_ja, thanks_local: s.thanks_local, report_item_id: s.report_item_id, status: s.status,
        questions: s.questions.map((q) => ({ id: q.id, type: q.type, ja: q.ja, local: q.local, ...(q.type === 'choice' ? { options: q.options } : {}), ...(q.chart && q.chart !== 'auto' ? { chart: q.chart } : {}) })) };
      if (s.id) doc.id = s.id; else doc.created_by = opts.ctx.email() || '';
      try { const saved = await opts.save(doc); E.s.id = saved.id; d.close(); } catch (err) { msg.textContent = '保存できなかった：' + err.message; }
    }
  };
  d.onchange = (e) => { if (e.target.id === 'svLang' || e.target.classList.contains('qType')) { read(); paint(); } };
}
