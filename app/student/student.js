// CrossBorder 調査アプリ — 学生専用。社内ツールとは別のURL・別のログイン
// 指示書 v1.1 付録A：S-2 ログイン番号とパスワード（初回に自分で決める）／C-1 毎朝の活動報告／C-2 予定表／C-3 調査課題／C-4 出張の申請／C-5 書式の一覧／C-6 前提知識の学習キットと要点の提出／C-7 記録する
// 学生の操作を増やさない。画面の言葉は業務の丁寧な言い方にする（「！」は使わない）。
import { quality } from '../quality.js';
import { looksReport } from '../plan_match.js';
import { weekPlan } from './week.js';
import { startCapture, canRecord, canTranscribe, MAX_SECONDS } from './recorder.js';
import { classify, LABEL, MATERIAL_MARK, toResearchRecord, shrinkPhoto, currentPosition, maskContacts } from './records.js';
import { draftTrip, missingOf, FIELD_LABEL } from './trip.js';
import { borderkun, borderkunSays, celebrate } from './borderkun.js';
import { openSetupGuide } from './setup_guide.js';
import { surveyListHtml, openSurveyTake } from './survey_take.js';
import { expenseAlert, expenseEntry, expenseHtml, expenseNote, flushExpenses, loadExpenses, onExpense, resetExpenses } from './expense_ui.js';
import { activityHtml, esText, aiMarkdown, openPortfolio, demoLog, REFL } from './my_activity.js';
import { noticeCard, NOTICE_CSS } from '../notice_card.js';
import { VENUES, INTEREST, INTEREST_HINT, COND, NEXT, CONSENT, hasMeeting } from '../meeting.js';
import { willMask } from '../contacts.js';
import { isNetErr, NET_MSG } from '../net.js';
import { say } from './words.js';
import { after, canAuto, clearMe, clearTyping, daysBetween, KEEP_DAYS, loadBox, loadMe, loadTyping, makeItem, putItem, sameReport, saveBox, saveMe, saveTyping } from './outbox.js';
import { canSend, dropRec, loadRecs, makeRec, priceNotes, pushRec, resultOf, rowOf, saveRec, toPrice } from './rec_box.js';
import { layerHtml, notesHtml, readFields, readResp, recBoxHtml, respHtml } from './rec_ui.js';
import { isPerson, parseResp } from '../resp_layers.js';
import { fromType, guideFor, TALK_RULES, STUDENT_TEXT_OK } from '../mkt_types.js';
import { saveDraft, loadDraft, clearDraft, draftHasContent } from './draft.js';
const CFG = window.APP_CONFIG || {};
// ?demo を付けると、本番の設定があっても見本のデータだけで動く（本番のデータには触れない）
const DEMO = !(CFG.supabaseUrl && CFG.supabaseAnonKey) || new URLSearchParams(location.search).has('demo');
const DOMAIN = CFG.studentEmailDomain || 'students.crossborder.invalid'; // student-accounts の STUDENT_EMAIL_DOMAIN と同じにする
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const daysTo = (d) => (d ? Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000) : null);
const jdate = (d) => (d ? `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日` : '');
const S = { recs: [], recNow: '', recGo: new Set(), recDel: '', recLost: false, recLoaded: false, recOpen: new Set(), recUrl: new Map(), svResp: [], sb: null, user: null, me: null, projects: [], deadlines: [], materials: [], subs: [], reports: [], tasks: [], records: [], photos: [], trips: [], assigns: [], surveys: [], notices: [], purpose: {}, act: null, alog: null, refl: null, forceTask: '', push: 'unknown', seenSent: false, trip: null, showReport: false, rc: { cap: null, result: null, files: [], msg: '', busy: false, sec: 0 }, rep: { mode: 'idle', cap: null, result: null, text: '', sec: 0, msg: '' }, box: [], boxLost: false, sending: false, offline: false, retry: false, delQ: '' };
// 学生の現地の日付（日付は現地時間で区切る。データベースも同じ区切りで日付を付ける）
const localToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: S.me?.timezone || 'Asia/Bangkok' }).format(new Date()); } catch { return today(); } };
const hm = (iso) => { try { return new Intl.DateTimeFormat('ja-JP', { timeZone: S.me?.timezone || 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); } catch { return ''; } };
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const isOffText = (t) => /^(本日は|今日は)?(お)?休み(です)?[。.]?$/.test(t.replace(/\s/g, ''));
const maskDemo = (t) => t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, '［メール伏せ字］').replace(/\+?\d[\d\s().-]{8,}\d/g, '［電話伏せ字］');

// ---------------------------------------------------------------------------
// データ（デモでは手元だけで動く）
const demo = {
  user: null, weak: new URLSearchParams(location.search).has('weak'),   // ?demo&weak：電波が弱いときの見本
  me: { id: 'stD1', login_no: '2400001', display_name: '学生A', return_date: addDays(40), timezone: 'Asia/Bangkok' },
  projects: [{ project_id: 'pjD1', client_name: 'サンプル醸造（架空）', product_name: '米麹みそ', country: 'タイ', city: 'バンコク' }],
  deadlines: [{ id: 'sd1', title: '中間報告', due_on: addDays(12) }, { id: 'sd2', title: '調査報告書', due_on: addDays(38) }],
  materials: [
    { id: 'lm1', country: 'タイ', title: 'タイの基礎情報（国・地域別に見る）', source: 'ジェトロ', url: 'https://www.jetro.go.jp/world/asia/th/', summary: '人口・経済の規模、日本からの輸出の主な品目、規制の入口を確認してください。' },
  ],
  subs: [],
  tasks: [
    { seq: 1, task_key: 'learning', project_id: null, client_name: '', kind: '前提知識', target: '', topic: '学習キットを読み、要点を話して提出する', goal: 1, record_count: 1, status: '確認済み', review_note: '', is_current: false },
    { seq: 2, task_key: 'rpD1', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', kind: '机上調査', target: '', topic: '輸入の決まり・表示・関税を、いちばん先に確かめる', goal: 2, record_count: 1, status: '取り組み中', review_note: '', is_current: true },
    { seq: 3, task_key: 'rpD3', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', kind: 'インタビュー', target: '消費者', topic: '使う場面・買う理由・払ってよい価格を聞く', goal: 5, record_count: 0, status: '未開放', review_note: '', is_current: false },
    { seq: 4, task_key: 'rpD2', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', kind: '店頭調査', target: '小売店・バイヤー', topic: '同じ分野の日本の商品と現地の商品の、売場・価格・輸入者を記録する', goal: 5, record_count: 0, status: '未開放', review_note: '', is_current: false },
    { seq: 5, task_key: 'rpD4', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', kind: '打ち合わせ', target: '小売店・バイヤー', topic: '小売店の仕入れの担当に見本を見せ、取り扱いの条件と次の一歩を聞く', goal: 3, record_count: 0, status: '未開放', review_note: '', is_current: false },
    { seq: 6, task_key: 'summary:pjD1', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', kind: 'まとめ', target: '', topic: '調べたことを、調査報告書の形にまとめて提出する', goal: 1, record_count: 0, status: '未開放', review_note: '', is_current: false },
  ],
  records: [{ id: 'rrD1', kind: '机上調査', findings: 'タイのみその輸入は増えている（ジェトロ・事実・A）。', quotes: '', status: '未確認', review_note: '', plan_item_id: 'rpD1', created_at: new Date(Date.now() - 3600e3).toISOString() }],
  photos: [],
  trips: [],
  activity: { display_name: '学生A', countries: ['タイ'], cities: ['バンコク'], industries: ['食品（調味料）', '飲料'], companies: 2, first_day: addDays(-12), last_day: addDays(0),
    active_days: 13, reports: 11, records: { インタビュー: { all: 9, ok: 8 }, 店頭調査: { all: 5, ok: 5 }, 机上調査: { all: 4, ok: 3 } }, photos: { all: 23, ok: 19 }, stores: 6, survey_answers: 34, assignments: { all: 3, done: 2, on_time: 2 } },
  reflection: { situation: '', task: '', action: '', result: '' },
  notices: [{ id: 'ntD1', payer: '参加企業', kind: '採用・インターン', company: 'サンプル食品株式会社（架空）', title: '春の海外営業インターン（5日間）', body: '輸出の現場を体験できます。調査に参加した学生は書類選考なし（デモ）。', url: 'https://example.com/intern', link_label: '募集を見る', ends_on: addDays(25) },
    { id: 'ntD2', payer: '年間契約', kind: 'イベント・説明会', company: 'サンプル物流株式会社（架空）', title: 'オンライン会社説明会：海外物流の仕事', body: '1時間・顔出しなしで参加できます（デモ）。', url: 'https://example.com/event', link_label: '申し込む', ends_on: addDays(14) },
    { id: 'ntD3', payer: '運営', kind: 'イベント・説明会', company: '合同会社SandBoxConnections', title: '来年度の２×２インターンシップ説明会（デモ）', body: '派遣先・日程・費用の目安を30分で説明します（デモ）。', url: 'https://example.com/info', link_label: '詳しく見る' }],
  surveys: [{ id: 'svD1', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', title: '米麹みその試食（デモ）', lang: 'th', my_count: 0,
    intro_local: 'คำถามสั้นๆ เกี่ยวกับมิโซะจากญี่ปุ่น (1 นาที) เราไม่ถามชื่อของคุณ', thanks_local: 'ขอบคุณมากค่ะ',
    questions: [{ id: 'q1', type: 'scale5', ja: '味はどうですか？', local: 'รสชาติเป็นอย่างไร' }, { id: 'q2', type: 'yesno', ja: '買ってみたいですか？', local: 'อยากลองซื้อไหม' },
      { id: 'q3', type: 'choice', ja: 'いくらなら買いますか？', local: 'ถ้าราคาเท่าไรจะซื้อ', options: [{ ja: '100バーツ未満', local: 'ต่ำกว่า 100 บาท' }, { ja: '100〜199バーツ', local: '100–199 บาท' }, { ja: '200バーツ以上', local: '200 บาทขึ้นไป' }] }] }],
  purpose: { pjD1: 'タイで、どの売り場にいくらで出すか（デモ）' },
  assigns: [{ id: 'taD1', project_id: 'pjD1', client_name: 'サンプル醸造（架空）', plan_item_id: 'rpD2', title: '競合商品と価格：同じ分野の商品・ブランド・価格帯', note: '市内のスーパー2店で、みそと調味料の棚の値札を撮ってください（デモ）', due_on: addDays(2), status: '出した', created_at: new Date().toISOString(), seen_at: null, rec_count: 0 }],
  reports: [{ id: 'drD0', report_date: addDays(-1), body: '昨日は机上調査で、タイのみその輸入の統計を確認しました。本日はスーパー2店の店頭調査です。', is_off: false, audio_path: '', transcribed_by: '端末の音声入力', masked: false, created_at: new Date(Date.now() - 86400000).toISOString() }],
};
function bumpDemo(planId) { const t = demo.tasks.find((x) => x.task_key === planId); if (t) t.record_count += 1; demo.assigns.filter((a) => a.plan_item_id === planId).forEach((a) => { a.rec_count += 1; }); }
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

// 立替の記録（v53）に渡すもの。立替の画面を開いているときだけ描き直す
const expCtx = () => ({ sb: S.sb, demo: DEMO, me: S.me || demo.me, projects: S.projects.length ? S.projects : (DEMO ? demo.projects : []), today: localToday, addDays, project: () => S.projects.find((p) => p.project_id === currentTask()?.project_id) || S.projects[0], repaint: () => { if (S.tab === 'exp') viewHome(); } });
const api = {
  async signIn(no, pw) {
    if (DEMO) { if (no !== demo.me.login_no) throw new Error('ログイン番号かパスワードが違います。'); demo.user = { user_metadata: { must_change_password: true } }; return demo.user; }
    const { data, error } = await S.sb.auth.signInWithPassword({ email: `${no.toLowerCase()}@${DOMAIN}`, password: pw });
    if (error) throw new Error(/invalid/i.test(error.message) ? 'ログイン番号かパスワードが違います。' : error.message);
    return data.user;
  },
  async setPassword(pw) {
    if (DEMO) { demo.user.user_metadata.must_change_password = false; return demo.user; }
    const { data, error } = await S.sb.auth.updateUser({ password: pw, data: { must_change_password: false } });
    if (error) throw new Error(/same/i.test(error.message) ? '初回用と同じパスワードは使えません。' : error.message);
    return data.user;
  },
  async signOut() { if (DEMO) { demo.user = null; return; } await S.sb.auth.signOut(); },
  async load() {
    if (DEMO) { await loadExpenses(expCtx()); Object.assign(S, { me: demo.me, projects: demo.projects, deadlines: demo.deadlines, materials: demo.materials, subs: demo.subs, reports: demo.reports, tasks: demo.tasks, records: demo.records, photos: demo.photos, trips: demo.trips, assigns: demo.assigns, surveys: demo.surveys, notices: demo.notices, purpose: demo.purpose }); return; }
    const sb = S.sb;
    const [me, p, d, m, s, r, t, rr, ph, tq, ta, sv, nt, gp] = await Promise.all([
      // 呼ばれ方（nickname）は v25 から。まだ無ければ、無いまま読む（運営のメモなどほかの列は読まない）
      sb.from('students').select('id,login_no,display_name,nickname,return_date,timezone').maybeSingle().then((x) => (x.error && /nickname/.test(x.error.message) ? sb.from('students').select('id,login_no,display_name,return_date,timezone').maybeSingle() : x)),
      sb.rpc('student_projects'),
      sb.from('student_deadlines').select('id,title,due_on').order('due_on'),
      sb.from('learning_materials').select('id,country,title,source,url,summary,sort').order('sort'),
      sb.from('learning_submissions').select('id,country,body,masked,status,review_note,created_at').order('created_at', { ascending: false }),
      sb.from('daily_reports').select('id,report_date,body,is_off,audio_path,transcribed_by,masked,created_at,updated_at').order('report_date', { ascending: false }).limit(14),
      sb.rpc('student_tasks'),
      sb.from('research_records').select('id,kind,findings,quotes,respondent,status,review_note,plan_item_id,created_at').order('created_at', { ascending: false }).limit(30), // 学生は自分の行だけ読める（権限で絞られる）
      sb.from('field_observations').select('id,product_name,brand,price,currency,note,plan_item_id,created_at').order('created_at', { ascending: false }).limit(30),
      sb.from('trip_requests').select('*').order('created_at', { ascending: false }).limit(20),
      sb.rpc('my_assignments'),   // v21：運営から出た課題（無ければ出さない）
      sb.rpc('my_surveys'),       // v22：担当企業の聞き取り票（無ければ出さない）
      sb.rpc('public_notices', { p_app: 'survey' }),   // v26：企業からのお知らせ（無ければ出さない）
      sb.rpc('my_research_purpose'),   // v39：この調査で決めること（無ければ出さない）
    ]);
    // 電波が切れたときと、使えないアカウントを分ける（前は、電波が無いだけで「学生用ではない」と出してログアウトさせていた。2026-12-31）
    if ([me, p, d, m, s, r, t, rr, ph, tq, ta, sv, nt, gp].some((x) => isNetErr(x.error))) throw new Error(NET_MSG);
    if (!me.error && !me.data) throw Object.assign(new Error('このアカウントは学生用ではないか、利用が止まっています。運営にご連絡ください。'), { stopped: true });
    for (const x of [me, p, d, m, s, r]) if (x.error) throw new Error(x.error.message);
    // v14 がまだ流れていなくても、ほかの画面は使えるようにする
    Object.assign(S, { me: me.data, projects: p.data, deadlines: d.data, materials: m.data, subs: s.data, reports: r.data,
      tasks: t.error ? [] : t.data, records: rr.error ? [] : rr.data, photos: ph.error ? [] : ph.data, trips: tq.error ? [] : tq.data, assigns: ta.error ? [] : ta.data, surveys: sv.error ? [] : sv.data, notices: nt.error ? [] : nt.data, purpose: gp.error ? {} : Object.fromEntries(gp.data.map((x) => [x.project_id, x.decide])) });
    await loadExpenses(expCtx()).catch(() => { /* 立替だけ読めなかったときは、ほかの画面をそのまま出す */ });
  },
  async submitSurvey(svId, answers, respondent, place) {
    const keepLayer = async () => { const p = parseResp(respondent); if (!p.age && !p.sex) return; S.svResp = [...S.svResp, p.age + p.sex].slice(-300); if (!DEMO) await saveDraft('layers:' + boxNo(), S.svResp); };   // 年代と性別だけを、この端末で数える
    if (DEMO) { const sv = demo.surveys.find((x) => x.id === svId); if (sv) sv.my_count += 1; await keepLayer(); return; }
    const { error } = await S.sb.rpc('submit_survey_response', { p_survey_id: svId, p_answers: answers, p_respondent: respondent, p_place: place });
    if (error) throw new Error(error.message); await keepLayer();
  },
  async activity() {
    if (DEMO) return [structuredClone(demo.activity), demoLog(addDays(0)), { ...demo.reflection }];
    const [a, l, r] = await Promise.all([S.sb.rpc('my_activity'), S.sb.rpc('my_activity_log'), S.sb.rpc('my_reflection')]);
    if (a.error) throw new Error(a.error.message);
    return [a.data, l.error ? null : l.data, r.error ? null : r.data];
  },
  async saveReflection(v) {
    if (DEMO) { Object.assign(demo.reflection, v); return; }
    const { error } = await S.sb.rpc('save_my_reflection', { p_situation: v.situation, p_task: v.task, p_action: v.action, p_result: v.result });
    if (error) throw new Error(error.message);
  },
  async saveSettings(nickname, timezone) {
    if (DEMO) { Object.assign(demo.me, { nickname, timezone }); return { nickname, timezone }; }
    const { data, error } = await S.sb.rpc('update_my_settings', { p_nickname: nickname, p_timezone: timezone });
    if (error) throw new Error(error.message); return data;
  },
  // いまのパスワードで確かめてから変える
  async changePassword(cur, pw) {
    if (DEMO) return;
    const { error: e1 } = await S.sb.auth.signInWithPassword({ email: `${S.me.login_no.toLowerCase()}@${DOMAIN}`, password: cur });
    if (e1) throw new Error('今のパスワードが違います。');
    const { error } = await S.sb.auth.updateUser({ password: pw });
    if (error) throw new Error(/same/i.test(error.message) ? '今と同じパスワードは使えません。' : error.message);
  },
  clickNotice(id) { if (DEMO || !id) return; S.sb.rpc('notice_click', { p_id: id }).then(() => {}, () => {}); },
  async markSeen() { if (DEMO) { demo.assigns.forEach((a) => { a.seen_at ||= new Date().toISOString(); }); return; } await S.sb.rpc('mark_assignments_seen'); },
  async registerPush(sub) { if (DEMO) return; const j = sub.toJSON(); const { error } = await S.sb.rpc('register_web_push', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }); if (error) throw new Error(error.message); },
  async unregisterPush(endpoint) { if (DEMO) return; await S.sb.rpc('unregister_web_push', { p_endpoint: endpoint }); },
  async submit(country, body) {
    if (DEMO) {
      const masked = body.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, '［メール伏せ字］').replace(/\+?\d[\d\s().-]{8,}\d/g, '［電話伏せ字］');
      demo.subs.unshift({ id: 'ls' + Date.now(), country, body: masked, masked: masked !== body, status: '未確認', review_note: '', created_at: new Date().toISOString() }); return;
    }
    const { error } = await S.sb.from('learning_submissions').insert({ student_id: S.me.id, country, body });
    if (error) throw new Error(error.message);
  },
  // 毎朝の活動報告：録音を先に上げ、うまくいってから報告の行を入れる
  // x は outbox.js の makeItem()。書いた日（x.day）の報告として入れる（v51）。送り直しても2つにならない
  async sendReport(x) {
    const day = x.day, late = day < localToday();
    if (DEMO) {
      if (demo.weak) throw new Error(NET_MSG);
      if (demo.reports.some((r) => r.report_date === day)) throw Object.assign(new Error('この日の報告は、もう届いています。'), { dup: true });
      const m = maskDemo(x.body);
      const did = 'dr' + Date.now();
      demo.reports.unshift({ id: did, report_date: day, body: m, is_off: x.isOff, audio_path: x.path, transcribed_by: x.by, masked: m !== x.body, created_at: new Date().toISOString() });
      return did;
    }
    if (x.path && !x.up) {
      const up = await S.sb.storage.from('student-audio').upload(x.path, x.audio.blob, { contentType: x.audio.mime, upsert: false });
      if (up.error && !/already exists|duplicate/i.test(up.error.message || '')) throw new Error(isNetErr(up.error) ? NET_MSG : '録音を送れませんでした（' + up.error.message + '）。');
      x.up = true;
    }
    const { data, error } = await S.sb.from('daily_reports').insert({ student_id: S.me.id, body: x.body, is_off: x.isOff, audio_path: x.path, audio_seconds: x.audio ? Math.min(x.audio.seconds, 900) : null, transcribed_by: x.by, ...(late ? { report_date: day, written_at: x.written_at } : {}) }).select('id').single();
    if (!error) return data?.id || null;
    if (isNetErr(error)) throw new Error(NET_MSG);
    if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
    // もうある：送れたのに返事だけが届かなかったのか、別の報告なのかを見分ける
    const { data: row, error: e2 } = await S.sb.from('daily_reports').select('id,body,audio_path').eq('student_id', S.me.id).eq('report_date', day).maybeSingle();
    if (isNetErr(e2)) throw new Error(NET_MSG); if (sameReport(row, x, maskContacts)) return row.id;
    throw Object.assign(new Error('この日の報告は、もう届いています。'), { dup: true });
  },
  async submitTrip(doc, id) {
    if (DEMO) {
      if (id) Object.assign(demo.trips.find((x) => x.id === id), doc, { status: '申請中' });
      else demo.trips.unshift({ id: 'trD' + Date.now(), ...doc, status: '申請中', review_note: '', created_at: new Date().toISOString() });
      return;
    }
    const q = id ? S.sb.from('trip_requests').update(doc).eq('id', id) : S.sb.from('trip_requests').insert({ student_id: S.me.id, ...doc });
    const { error } = await q;
    if (error) throw new Error(error.message);
  },
  async submitTask(key) {
    if (DEMO) { const t = demo.tasks.find((x) => x.task_key === key); t.status = '提出済み'; return; }
    const { error } = await S.sb.rpc('student_submit_task', { p_task_key: key });
    if (error) throw new Error(error.message);
  },
  // C-7：1つの入口から入れる。種類は classify() が決める。ここでは送る1件を作るだけ（通信しない）。送るのは pushRecord
  async makeRecord({ type, text, respondent, store = '', result, files, pos, meeting = null }) {
    const cur = recTask();
    const proj = S.projects.find((p) => p.project_id === (cur?.project_id || recNone())) || S.projects[0];
    if (!proj) throw new Error('担当企業がまだ決まっていません。運営にご連絡ください。');
    const day = localToday(), sid = S.me.id, planId = cur ? cur.task_key : null; const photos = []; const shop = maskContacts(store.trim()).slice(0, 80);
    if (['photo', 'material', 'meeting'].includes(type)) for (const f of files.slice(0, 3)) photos.push((await shrinkPhoto(f)).blob);
    const base = { project_id: proj.project_id, plan_item_id: planId, student_id: sid, country: proj.country || '', city: proj.city || '' };
    if (type === 'photo') return makeRec({ table: 'field_observations', type, sid, day, pos, photos, row: { ...base, store: shop, note: maskContacts(text.trim()) } });
    // 資料・見本の写真（机上調査）と、打ち合わせに付けた写真は、調査の記録に付けて、運営だけが見る場所に置く。読み取り（OCR）はしない
    const rec = type === 'material' ? toResearchRecord('material', { text }) : toResearchRecord(type, { text, transcript: result?.text || '', respondent: maskContacts(respondent.trim()), taskKind: cur?.kind, meeting });
    return makeRec({ table: 'research_records', type, sid, day, pos, photos, audio: type === 'material' ? null : result, row: { ...rec, ...base, recorded_on: day, ...(type === 'meeting' && shop ? { place: shop } : {}) } });
  },
  async pushRecord(x) {
    const keep = async () => { if (!DEMO) S.recLost = !(await saveRec(boxNo(), x, S.recs)); };
    if (!DEMO) return pushRec(S.sb, x, { sid: S.me.id, toB64: b64Of, keep, wait: within });
    await new Promise((ok) => setTimeout(ok, 350)); if (demo.weak) throw new Error(NET_MSG);
    if (x.table === 'field_observations' && !x.read) { x.read = { ext: { product_name: '（デモ）写真から読み取った商品名', brand: '', price: 189, currency: 'THB' }, err: '' }; if (x.ask) return 'check'; }
    const row = { ...rowOf(x), created_at: x.at }; if (x.table === 'field_observations') demo.photos.unshift(row); else demo.records.unshift({ ...row, status: '未確認', review_note: '' });
    bumpDemo(x.row.plan_item_id); return 'done';
  },
  async editReport(id, body) {
    if (DEMO) { const r = demo.reports.find((x) => x.id === id); const m = maskDemo(body); Object.assign(r, { body: m, masked: r.masked || m !== body, is_off: isOffText(body) }); return; }
    const { error } = await S.sb.from('daily_reports').update({ body, is_off: isOffText(body) }).eq('id', id);
    if (error) throw new Error(error.message);
  },
};

// ---------------------------------------------------------------------------
// 画面
function setHeader() {
  const signed = !!S.me;
  $('#who').hidden = !signed; $('#logout').hidden = !signed; $('#acct').hidden = !signed;
  if (signed) $('#who').textContent = S.me.nickname || S.me.display_name || S.me.login_no;
}

// 社内ツールと同じ場所（同じアドレス）にあるので、ブラウザが社内ツールのメールとパスワードをここに自動で入れる（受付表 No.67）。
// 開いた直後は、入った値をプログラムから見られず消せない。なので、この端末で社内ツールを使ったことがある人には、番号を入れるまでパスワードの欄を出さない（欄が無ければブラウザは何も入れない）。
// 学生の端末は今までどおり（学生が自分で保存した番号とパスワードは、そのまま使える）
const toolHere = () => { try { return localStorage.getItem('itaku:staff') === '1' || Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch { return false; } };
const PW_FIELD = '<label class="f" for="lPw">パスワード</label><input id="lPw" type="password" required autocomplete="current-password">';

function viewLogin(message = '') {
  const late = toolHere();
  S.me = null; S.tab = 'home'; setHeader(); $('#tabbar')?.remove();
  $('#main').innerHTML = `<section class="card login">
   ${borderkunSays('ようこそ！調査の記録、ボクが一緒に手伝うよ。', { size: 64 })}
   <h1>ログイン</h1>
   <p class="note">運営から受け取った番号とパスワードを入力してください。${DEMO ? '（デモ：ログイン番号 2400001・パスワードは何でも可）' : ''}</p>
   <form id="fLogin">
    <label class="f" for="lNo">ログイン番号</label><input id="lNo" required autocomplete="username" inputmode="text" autocapitalize="off" spellcheck="false">
    <div id="lPwBox">${late ? '<p class="note">番号を入力すると、パスワードの欄が表示されます。</p>' : PW_FIELD}</div>
    <p class="msg err" id="lMsg" role="status">${esc(message)}</p>
    <button class="btn primary wide">ログインする</button>
   </form>
   <p class="note">パスワードを忘れたときは、留学アプリのチャットで運営にご連絡ください。</p>
  </section>`;
  const form = $('#fLogin'), no_ = $('#lNo');
  const showPw = () => { if (!$('#lPw')) $('#lPwBox').innerHTML = PW_FIELD; };
  if (late) no_.addEventListener('input', () => { if (no_.value.trim() && !no_.value.includes('@')) showPw(); });
  // 印が無い端末でも、自動で入ったメールは、画面に触れたとき（値が見えるようになったとき）に消す。打った番号がメールの途中に混ざらないように
  const clean = () => setTimeout(() => { if (no_.matches(':autofill') && no_.value.includes('@')) { no_.value = ''; if ($('#lPw')) $('#lPw').value = ''; } });
  const watch = new AbortController();
  for (const ev of ['pointerdown', 'touchstart', 'keydown', 'focusin']) document.addEventListener(ev, () => { if (!form.isConnected) watch.abort(); else clean(); }, { capture: true, passive: true, signal: watch.signal });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const no = no_.value.normalize('NFKC').trim();
    $('#lMsg').textContent = '';
    if (no.includes('@')) { $('#lMsg').textContent = 'メールアドレスではなく、運営から受け取ったログイン番号（数字）を入力してください。'; return; }   // 社内ツールと同じ場所にあるので、ブラウザが社内ツールのメールを自動で入れることがある（受付表 No.67）
    if (!$('#lPw')) { showPw(); $('#lPw').focus(); return; }
    const pw = $('#lPw').value;
    try { S.user = await api.signIn(no, pw); await route(); } catch (err) { $('#lMsg').textContent = say(err.message); }
  });
}

function viewSetPassword() {
  setHeader(); $('#tabbar')?.remove();
  $('#main').innerHTML = `<section class="card login">
   <h1>パスワードを決めてください</h1>
   <p class="note">初めてのログインです。ご自身だけが知るパスワードを決めてから、先へ進みます。</p>
   <form id="fPw">
    <label class="f" for="p1">新しいパスワード（8文字以上）</label><input id="p1" type="password" required minlength="8" autocomplete="new-password">
    <label class="f" for="p2">もう一度</label><input id="p2" type="password" required minlength="8" autocomplete="new-password">
    <p class="msg err" id="pMsg" role="status"></p>
    <button class="btn primary wide">このパスワードにする</button>
   </form>
  </section>`;
  $('#fPw').addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = $('#p1').value, b = $('#p2').value;
    if (a.length < 8) { $('#pMsg').textContent = '8文字以上にしてください。'; return; }
    if (a !== b) { $('#pMsg').textContent = '2つのパスワードが一致しません。'; return; }
    try { S.user = await api.setPassword(a); await route(); } catch (err) { $('#pMsg').textContent = say(err.message); }
  });
}

// ---------------------------------------------------------------------------
// C-1 毎朝の活動報告（学生の操作は、開く・話す・送るの3つ）
const todayReport = () => S.reports.find((r) => r.report_date === localToday());
const GUIDE = '<ol class="guide"><li>昨日の活動報告</li><li>本日の予定（休みのときは「休み」とだけ）</li><li>行きたい場所があれば、行き先・日付・費用の見込み・目的</li></ol>';

function reportHtml() {
  const R = S.rep; const done = todayReport(); const q = S.box.find((x) => x.day === localToday());
  if (S.offline && done && R.mode === 'idle') return '<h2>本日の活動報告 <span class="tag ok">送信済み</span></h2><p class="note">本日の分は、もう届いています。</p>';
  if (q && !done && R.mode === 'idle') return `<h2>本日の活動報告 ${q.hold ? '' : '<span class="tag wait">まだ届いていません</span>'}</h2>${boxItemHtml(q)}`;
  if (done && R.mode === 'idle') {
    return `<h2>本日の活動報告 <span class="tag ok">送信済み</span></h2>
     <p class="note">${esc(jdate(done.report_date))} ${esc(hm(done.created_at))}に送信しました。${done.audio_path ? '録音も届いています。' : ''}${done.masked ? '連絡先らしい文字は自動で伏せました。' : ''}</p>
     <p class="repbody">${done.is_off ? '<span class="tag">本日は休み</span> ' : ''}${done.is_off && isOffText(done.body) ? '' : esc(done.body || '（文字はありません。録音だけ届いています）')}</p>
     <button type="button" class="btn sm" data-rep="edit">文字を修正する</button>`;
  }
  if (R.mode === 'edit') {
    return `<h2>本日の活動報告を修正する</h2>
     <textarea id="repText" rows="6" maxlength="8000">${esc(R.text)}</textarea>
     <div class="row" style="margin-top:8px"><button type="button" class="btn primary" data-rep="save">保存する</button><button type="button" class="btn" data-rep="cancel">やめる</button></div>
     <p class="msg err" role="status">${esc(R.msg)}</p>`;
  }
  const rec = canRecord();
  if (R.mode === 'rec') {
    return `<h2>本日の活動報告</h2>
     <p class="recnow" aria-live="off"><span class="dot" aria-hidden="true"></span>録音中 <b id="repSec">${mmss(R.sec)}</b><span class="note">（${MAX_SECONDS / 60}分で自動で止まります）</span></p>
     ${GUIDE}
     <p class="live" id="repLive" aria-live="polite">${esc(R.text) || '<span class="note">話した内容が、ここに文字で表示されます。</span>'}</p>
     <button type="button" class="btn primary wide big" data-rep="stopsend">話し終えて送信する</button>
     <button type="button" class="btn wide" data-rep="stopcheck" style="margin-top:8px">止めて内容を確認する</button>`;
  }
  if (R.mode === 'review' || R.mode === 'text' || R.mode === 'sending') {
    const r = R.result; const sending = R.mode === 'sending';
    return `<h2>本日の活動報告</h2>
     ${r ? `<p class="note">録音 ${mmss(r.seconds)}${r.textOk ? '。文字にした内容を確認して、そのまま送信できます（修正しなくても送れます）。' : '。この端末では文字にできませんでした。録音はそのまま送れます。必要なら文字を書き足してください。'}</p>
       <audio controls src="${esc(R.url || '')}" class="repaudio"></audio>` : `<p class="note">文字で入力します。</p>${GUIDE}`}
     <label class="f" for="repText">内容</label>
     <textarea id="repText" rows="6" maxlength="8000" placeholder="例：昨日はスーパー2店の店頭調査をしました。本日は輸入業者への聞き取りです。">${esc(R.text)}</textarea>
     <div class="row" style="margin-top:8px"><button type="button" class="btn primary" data-rep="send"${sending ? ' disabled' : ''}>${sending ? '送信しています' : '送信する'}</button>${r ? '<button type="button" class="btn" data-rep="redo">録音し直す</button>' : '<button type="button" class="btn" data-rep="cancel">やめる</button>'}</div>
     <p class="msg err" role="status">${esc(R.msg)}</p>`;
  }
  return `<h2>本日の活動報告</h2>
   <p class="kind-hint" data-hint="report">報告は<b>1日1回</b>。調べたこと（写真・声・メモ）は「記録する」から、気づくたびに何回でも追加します。</p>
   <p class="note">次の3つを、続けて1回で話してください。</p>${GUIDE}
   ${rec ? '<button type="button" class="btn rec wide big" data-rep="start">話して報告する</button>' : '<p class="note">この端末では録音が使えません。文字で報告してください。</p>'}
   <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-rep="text">文字で入力する</button><button type="button" class="btn sm" data-rep="off">本日は休み</button></div>
   <p class="msg err" role="status">${esc(R.msg)}</p>
   <details class="offhelp"><summary>電波が無いときは？</summary>${offHelp()}</details>`;
}
// 電波が無いときの使い方（ホームの報告の欄と、アカウントの画面で同じもの）
const offHelp = () => `<ul><li><b>いつもどおり書いて「送信する」。</b>届くまで、このスマホに残ります。</li><li><b>写真・録音・メモの記録も同じです。</b>いつもどおり「記録する」を押してください。</li><li><b>電波が戻ったら、アプリを開く。</b>自動で送ります。閉じたままでは送れません。</li><li>${KEEP_DAYS}日より前の報告は送れません。</li></ul><p class="note" data-offready role="status">このスマホの準備を確認しています。</p>`;
// このスマホで、電波が無くてもアプリが開くか（sw.js の控えが、全部そろっているか）
async function fillReady() {
  const l = document.querySelectorAll('[data-offready]'); if (!l.length) return; let st = 'none';
  if (DEMO) st = 'ok'; else if ('serviceWorker' in navigator && 'caches' in window) { try { st = (await caches.match(new URL('__kept', location.href).href)) ? 'ok' : 'yet'; } catch { st = 'yet'; } }
  const say = { ok: '✓ このスマホは、電波が無くてもアプリを開けます。', yet: 'このスマホは、まだ準備ができていません。電波のよい所で、アプリを開いて少し待ってください。', none: 'このブラウザでは、電波が無いとアプリを開けません。開いたまま書いた文は残ります。' }[st];
  for (const x of l) { x.textContent = say; x.classList.toggle('ok', st === 'ok'); }
}
document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('offhelp') && e.target.open) fillReady(); }, true);
function renderReport() { const el = $('#repCard'); if (el) el.innerHTML = reportHtml(); const bx = $('#repBox'); if (bx) bx.innerHTML = boxHtml(); }
function setRep(patch) { Object.assign(S.rep, patch); renderReport(); }
function resetRep(msg = '') { const u = S.rep.url; S.rep = { mode: 'idle', cap: null, result: null, text: '', sec: 0, msg, url: '' }; if (u) setTimeout(() => URL.revokeObjectURL(u), 3000); }

// 送る箱（outbox.js）：送り終わるまで、この端末に残す。電波が戻ったら、書いた日の報告として自動で送る
const boxNo = () => S.me?.login_no || '';
const dayTitle = (d) => { const n = daysBetween(d, localToday()); return `${jdate(d)}${n === 1 ? '（昨日）' : ''}の報告`; };
const HOLD = {
  draft: ['まだ「送信」を押していない報告が残っています。', 'send'], dup: ['この日の報告は、もう届いています。下の文を、その報告に足しますか？', 'add'],
  old: [`${KEEP_DAYS}日より前の報告は送れません。必要なら文をコピーして、本日の報告に入力してください。`, 'copy'], ng: ['送れませんでした。もう一度押しても送れないときは、運営にご連絡ください。', 'send'],
};
function boxItemHtml(x) {
  const [say0, act] = HOLD[x.hold] || [S.boxLost ? 'この端末には残せません。電波が戻って届くまで、アプリを閉じないでください。' : 'このスマホに残しました。電波が戻ると、自動で送ります。アプリを閉じても消えません。', 'send']; const line = say0 + (x.hold === 'dup' && x.audio ? '（録音は足せません）' : '');
  const b = (k, name, cls = '') => `<button type="button" class="btn sm${cls}" data-rep="${k}" data-q="${esc(x.id)}"${S.sending ? ' disabled' : ''}>${name}</button>`;
  return `<p role="status">${esc(line)}${x.hold === 'ng' ? `<br><span class="note">（${esc(say(x.err))}）</span>` : ''}</p>
   <p class="repbody">${esc(x.body || '（文字はありません。録音だけです）')}${x.audio ? `<br><span class="note">録音 ${mmss(x.audio.seconds)}</span>` : ''}</p>
   <div class="row">${act === 'send' ? b('qsend', S.sending ? '送っています…' : '今すぐ送る', ' primary') : act === 'add' && x.body ? b('qadd', '足す', ' primary') : act === 'copy' && x.body ? b('qcopy', '文をコピー', ' primary') : ''}${x.day === localToday() && x.hold !== 'dup' ? b('qedit', '修正する') : ''}${x.hold ? b('qdel', S.delQ === x.id ? 'もう一度押すと削除されます' : '削除する') : ''}</div>`;
}
// 本日より前の分（と、本日の分がもう届いているのに残っているもの）
function boxHtml() {
  const l = S.box.filter((x) => x.day !== localToday() || todayReport()); if (!l.length) return '';
  return `<section class="card draftnote" aria-label="まだ届いていない報告">${l.map((x) => `<div class="boxi"><h2>${esc(dayTitle(x.day))} <span class="tag wait">まだ届いていません</span></h2>${boxItemHtml(x)}</div>`).join('')}</section>`;
}
async function keepBox() { S.boxLost = (await saveBox(boxNo(), S.box)) === false && S.box.length > 0; }
// 起動したとき：残っている報告と、書きかけを戻す
async function openBox() {
  if (DEMO) return;
  if (!S.boxLost) S.box = await loadBox(boxNo()); const d = await loadTyping(boxNo()); if (!d || !((d.text || '').trim() || d.result?.blob?.size)) return;
  const today = localToday();
  if (d.day === today) {
    if (todayReport() || S.box.some((x) => x.day === today)) { clearTyping(boxNo()); return; }
    if (S.rep.mode === 'idle') Object.assign(S.rep, { mode: d.result ? 'review' : 'text', text: d.text || '', result: d.result || null, url: d.result?.blob ? URL.createObjectURL(d.result.blob) : '', msg: '書きかけの報告を戻しました（まだ送っていません）。' });
    return;
  }
  const body = (d.text || '').trim();
  if (!S.box.some((x) => x.day === d.day) && !S.reports.some((r) => r.report_date === d.day)) { S.box = putItem(S.box, { ...makeItem({ day: d.day, body, isOff: isOffText(body), result: d.result, by: byOf(d.result, body) }, S.me.id), written_at: new Date(d.saved_at || Date.now()).toISOString(), hold: 'draft' }); await keepBox(); }
  clearTyping(boxNo());
}
const byOf = (result, body) => (result ? (result.textOk && body ? '端末の音声入力' : body ? '文字で入力' : '') : '文字で入力');
let typeT = null;
function keepTyping(now = false) {
  if (DEMO || !['text', 'review'].includes(S.rep.mode)) return; clearTimeout(typeT);
  const go = () => { const R = S.rep; if (!['text', 'review'].includes(R.mode)) return; const r = R.result; if (!R.text.trim() && !r?.blob?.size) { clearTyping(boxNo()); return; } saveTyping(boxNo(), { day: localToday(), text: R.text, result: r?.blob ? { blob: r.blob, mime: r.mime, ext: r.ext, seconds: r.seconds, textOk: !!r.textOk } : null }); };
  if (now) go(); else typeT = setTimeout(go, 500);
}
function dropTyping() { clearTimeout(typeT); if (!DEMO) clearTyping(boxNo()); }

// 1件を送る。返り値：{ st: 'done'|'wait'|'dup'|'old'|'ng', id }
async function sendItem(x) {
  let err = null, id = null; try { id = await api.sendReport(x); } catch (e) { err = e; }
  const st = after(err);
  if (st === 'done') S.box = S.box.filter((y) => y.id !== x.id); else { x.hold = st === 'wait' ? '' : st; x.err = err.message || ''; }
  await keepBox();
  if (st === 'done' && !S.reports.some((r) => r.report_date === x.day)) S.reports.unshift({ id, report_date: x.day, body: x.body, is_off: x.isOff, audio_path: x.path, created_at: new Date().toISOString() });   // 読み直しが失敗しても、送信済みと分かるように
  return { st, id };
}
const reload = async () => { try { await api.load(); rememberMe(); } catch { /* 送れているので、読み直しは次の機会に */ } };
const showRep = () => { if (S.offline) renderReport(); else viewHome(); };

async function sendNow() {
  const R = S.rep; const ta = $('#repText');
  const body = (ta ? ta.value : R.text).trim();
  if (!body && !R.result?.blob?.size) { setRep({ msg: '内容を話すか書いてください。' }); return; }
  if (S.sending) return;
  const x = makeItem({ day: localToday(), body, isOff: isOffText(body), result: R.result, by: byOf(R.result, body) }, S.me.id);
  setRep({ mode: 'sending', text: body, msg: '' });
  S.box = putItem(S.box, x); await keepBox(); dropTyping();   // 送る前に残す
  if (S.offline) { resetRep(); renderReport(); if (navigator.onLine) boot(true); return; }
  S.sending = true; const { st, id } = await sendItem(x); S.sending = false;
  resetRep();
  if (st !== 'done') { if (st === 'dup') await reload(); showRep(); if (st === 'wait') toast('電波が弱いため、このスマホに残しました。戻ると自動で送ります。'); return; }
  await reload();
  const d = draftTrip(body, localToday());
  if (d.isTrip) openTrip({ ...d, daily_report_id: id }, null, true);
  viewHome();
  const n = streak().n;
  celebrate({ title: '本日の活動報告を送信しました', text: d.isTrip ? '出張の話があったから、申請書の下書きを作っておいたよ。足りないところだけ入力してね。' : n >= 2 ? `続けて${n}日、報告できてるね。この調子！` : '受け取ったよ！今日もよろしくね。' });
}
// 残っている報告を送る。only＝ボタンで選んだ1件（自動では送らないものも送る）
async function flushBox(only = null) {
  if (!S.me || S.offline || S.sending || !S.box.length) return;
  const today = localToday(); for (const x of S.box) if (!x.hold && daysBetween(x.day, today) > KEEP_DAYS) x.hold = 'old';
  const l = only ? S.box.filter((x) => x.id === only) : S.box.filter((x) => canAuto(x, today)); if (!l.length) { renderReport(); return; }
  S.sending = true; if (only) renderReport(); const sent = []; let st = '';
  for (const x of l) { ({ st } = await sendItem(x)); if (st === 'done') sent.push(x); if (st === 'wait') break; }
  S.sending = false;
  if (!sent.length && st === 'dup') { await reload(); if (S.tab === 'home' && S.rep.mode === 'idle' && !S.trip && !document.querySelector('dialog[open]')) viewHome(); else renderReport(); return; }   // もう届いている報告を読み直して、足せるようにする
  if (!sent.length) { renderReport(); if (only) toast(st === 'wait' ? 'まだ電波が弱いようです。戻ると自動で送ります。' : '送れませんでした。'); return; }
  await reload(); toast(`${sent.map((x) => jdate(x.day)).join('・')}の報告を送りました。`);
  if (S.tab === 'home' && S.rep.mode === 'idle' && !S.trip && !document.querySelector('dialog[open]')) viewHome(); else renderReport();
}
// 電波が無いときに開いても、報告だけは書けるように覚えておく
const rememberMe = () => { if (!DEMO && S.me) saveMe(S.user?.id || '', S.me, S.reports.map((r) => r.report_date), { projects: S.projects, tasks: S.tasks }); };

async function onRep(e) {
  const b = e.target.closest('[data-rep]'); if (!b) return;
  const k = b.dataset.rep; const R = S.rep;
  if (k === 'start') {
    setRep({ msg: '' });
    try {
      const cap = await startCapture({
        onText: (t) => { S.rep.text = t; const el = $('#repLive'); if (el) el.textContent = t; },
        onTick: (n) => { S.rep.sec = n; const el = $('#repSec'); if (el) el.textContent = mmss(n); },
        onLimit: () => stopRec(false),
      });
      setRep({ mode: 'rec', cap, sec: 0, text: '' });
    } catch (err) { setRep({ msg: say(err.message) }); }
    return;
  }
  if (k === 'stopsend') { await stopRec(true); return; }
  if (k === 'stopcheck') { await stopRec(false); return; }
  if (k === 'send') { await sendNow(); return; }
  if (k[0] === 'q') {
    const x = S.box.find((y) => y.id === b.dataset.q); if (!x) return;
    if (k === 'qsend') { demo.weak = false; if (S.offline) { boot(); return; } await flushBox(x.id); return; }
    if (k === 'qcopy') { try { await navigator.clipboard.writeText(x.body); toast('コピーしました。'); } catch { toast('コピーできませんでした。文を長押しして選んでください。'); } return; }
    if (k === 'qdel' && S.delQ !== x.id) { S.delQ = x.id; renderReport(); return; }
    if (k === 'qadd') {
      const row = S.reports.find((r) => r.report_date === x.day); if (!row) { toast('その日の報告が見つかりません。開き直してください。'); return; }
      try { await api.editReport(row.id, `${row.body}\n${x.body}`.trim()); } catch (err) { toast(isNetErr(err) ? 'まだ電波が弱いようです。後でもう一度押してください。' : say(err.message)); return; }
    }
    S.delQ = ''; S.box = S.box.filter((y) => y.id !== x.id); await keepBox();
    if (k === 'qedit') { setRep({ mode: x.audio ? 'review' : 'text', text: x.body, result: x.audio, url: x.audio ? URL.createObjectURL(x.audio.blob) : '', msg: '' }); keepTyping(true); $('#repText')?.focus(); return; }
    if (k === 'qadd') { await reload(); toast('足しました。'); }
    showRep(); return;
  }
  if (k === 'redo' || k === 'cancel') dropTyping();
  if (k === 'redo') { resetRep(); renderReport(); return; }
  if (k === 'text') { setRep({ mode: 'text', result: null, text: '', msg: '' }); $('#repText')?.focus(); return; }
  if (k === 'off') { setRep({ result: null, text: '本日は休み' }); await sendNow(); return; }
  if (k === 'cancel') { resetRep(); renderReport(); return; }
  if (k === 'edit') { const d = todayReport(); setRep({ mode: 'edit', text: d?.body || '', msg: '' }); $('#repText')?.focus(); return; }
  if (k === 'save') {
    const body = $('#repText').value.trim(); const d = todayReport();
    if (!body && !d.audio_path) { setRep({ msg: '内容を書いてください。' }); return; }
    try { await api.editReport(d.id, body); resetRep(); await api.load(); viewHome(); toast('修正しました。'); }
    catch (err) { setRep({ msg: '保存できませんでした：' + say(err.message) }); }
  }
  void R;
}
async function stopRec(andSend) {
  const R = S.rep; if (R.mode !== 'rec' || !R.cap) return;
  const cap = R.cap; S.rep.cap = null;
  const result = await cap.stop();
  setRep({ mode: 'review', result, text: result.text || S.rep.text, url: URL.createObjectURL(result.blob) }); keepTyping(true);
  if (andSend) await sendNow();
}

function pastReports() {
  const past = S.reports.filter((r) => r.report_date !== localToday());
  if (!past.length) return '';
  return `<section class="card"><details class="mat"><summary>これまでの活動報告（${past.length}件）</summary><ul class="plain">${past.map((r) => `<li><b>${esc(jdate(r.report_date))}</b>${r.is_off ? ' <span class="tag">休み</span>' : ''}${r.audio_path ? ' <span class="note">録音あり</span>' : ''}<br>${esc(r.body.length > 160 ? r.body.slice(0, 160) + '…' : r.body)}</li>`).join('')}</ul></details></section>`;
}

// ---------------------------------------------------------------------------
// C-3 調査課題（順に進める。終えた課題が積み上がって見える）
// 運営から出た課題を選んでいるときは、その課題に記録を付ける（順番の外でも記録できる）
const currentTask = () => (S.forceTask && S.tasks.find((t) => t.task_key === S.forceTask)) || S.tasks.find((t) => t.is_current);
// 記録を付ける課題（v40）：順番（is_current）とは別に、学生が選ぶ。前提知識やまとめの間でも、どの課題の記録かが必ず付くようにする
// S.recTask＝学生が選んだ課題のキー。'none:企業のID'＝「分からない（運営が付ける）」
const isPlanTask = (t) => !!t && t.task_key !== 'learning' && !t.task_key.startsWith('summary:');
const planTasks = () => S.tasks.filter(isPlanTask);
const recNone = () => (String(S.recTask || '').startsWith('none:') ? S.recTask.slice(5) : '');
function recTask() {
  const f = (k) => k && planTasks().find((t) => t.task_key === k);
  if (f(S.forceTask)) return f(S.forceTask);
  if (recNone()) return null;
  const cur = S.tasks.find((t) => t.is_current);
  return f(S.recTask) || (isPlanTask(cur) ? cur : null);
}
const recTaskOpen = () => planTasks().length > 0 && !recTask() && !recNone();   // まだ選んでいない
const KIND_ORDER = ['店頭調査', 'インタビュー', '打ち合わせ', '机上調査'];
// 今週の目安（week.js）：計画の残りと帰国日から。学生を比べるためのものではないので、本人の画面にだけ出す
function weekHtml() {
  const at = (iso) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: S.me?.timezone || 'Asia/Bangkok' }).format(new Date(iso)); } catch { return String(iso).slice(0, 10); } };
  const logs = [...S.records.filter((r) => r.status !== '差し戻し'), ...S.photos].map((r) => ({ key: r.plan_item_id, day: at(r.created_at) }));
  const w = weekPlan({ tasks: planTasks(), logs, returnDate: S.me.return_date || '', day: localToday() });
  if (w.state === 'none' || w.state === 'over') return '';
  if (w.state === 'done') return '<section class="card week" aria-label="今週の現地の調査"><h2>今週の現地の調査</h2><p>計画の件数はすべて届きました。気づいたことがあれば、続けて記録してください。</p></section>';
  const li = w.rows.filter((r) => r.left || r.did).map((r) => `<li class="${r.todo === 0 ? 'on' : ''}"><div><b>${esc(r.kind)}</b><small>計画の残り ${r.left}${r.unit}</small></div>
      <span class="wk">${w.state === 'ok' ? (r.todo ? `あと<b>${r.todo}</b>${r.unit}` : '<b>✓</b> 今週の分は済み') : `残り<b>${r.left}</b>${r.unit}`}${w.state === 'ok' ? `<small>今週 ${r.did}／${r.target}${r.unit}</small>` : ''}</span>
      ${r.next ? `<button type="button" class="btn sm" data-recgo="${esc(r.next)}">記録する</button>` : ''}</li>`).join('');
  return `<section class="card week" aria-label="今週の現地の調査"><h2>今週の現地の調査</h2><ul>${li}</ul>
    <p class="note">${w.state === 'nodate' ? '帰国日が入っていないので、1週間の目安はまだ計算できません。運営に帰国日を伝えてください。' : `計画の残りを、${esc(jdate(w.last))}までの${w.weeks}週で分けた目安です（帰国前の1週間は、まとめのために空けています）。`}${w.heavy ? '<br><b>1人では多い量です。どれを優先するか、運営に相談してください。</b>' : ''}</p>
    <details class="mat"><summary>数え方</summary><p class="note">課題を選んで追加した記録と、値札の写真を数えます。同じ企業を2人で担当しているときは、2人で分けてください。</p></details></section>`;
}
function recTaskHtml() {
  const list = planTasks(); if (!list.length) return '';
  const sel = recTask()?.task_key || (recNone() ? S.recTask : ''); const many = new Set(list.map((t) => t.project_id)).size > 1;
  const kinds = [...new Set([...KIND_ORDER, ...list.map((t) => t.kind)])].filter((k) => list.some((t) => t.kind === k));
  const lbl = (t) => `${t.target ? `${t.target}：` : ''}${topicOf(t)}`.slice(0, 60);
  return `<label class="f" for="rTask">どの課題の記録ですか</label>
    <select id="rTask"><option value="">（選んでください）</option>${kinds.map((k) => `<optgroup label="${esc(k)}">${list.filter((t) => t.kind === k).map((t) => `<option value="${esc(t.task_key)}"${t.task_key === sel ? ' selected' : ''}>${many ? `［${esc(t.client_name)}］` : ''}${esc(lbl(t))}（${t.record_count}/${t.goal}件）</option>`).join('')}</optgroup>`).join('')}
      <optgroup label="決められないとき">${S.projects.filter((p) => list.some((t) => t.project_id === p.project_id)).map((p) => `<option value="none:${esc(p.project_id)}"${sel === `none:${p.project_id}` ? ' selected' : ''}>分からない（運営が付ける）${many ? `［${esc(p.client_name)}］` : ''}</option>`).join('')}</optgroup></select>
    ${recTask() ? `<details class="mat recguide"><summary>この課題で聞くこと・見ること</summary>${guideHtml(recTask()) || `<p>${esc(topicOf(recTask()))}</p>`}</details>` : ''}`;
}
const openAssigns = () => S.assigns.filter((a) => a.status === '出した');
const asDays = (a) => daysTo(a.due_on);
// 課題ごとの聞き方・まとめ方（調査の型・mkt_types.js）。まとめと前提知識には出さない
// 課題の文：型からそのまま作った文だけ、学生の言葉で見せる（運営が書いた文は変えない。データの値も変えない＝型との照合に使う）
const topicOf = (t) => (fromType(t) ? say(t.topic) : t?.topic || '');
function guideHtml(t) {
  if (!DEMO && !STUDENT_TEXT_OK) return '';   // 文の確認が済むまで、本番の学生には出さない（デモでは見られる）
  const g = guideFor(t); if (!g) return '';
  return `<details class="mat howto" open><summary>聞くこと・見ること</summary><ol>${g.ask.map((x) => `<li>${esc(say(x))}</li>`).join('')}</ol>${g.care ? `<p class="care"><b>${esc(say(g.care))}</b></p>` : ''}</details>
    <details class="mat howto"><summary>まとめ方</summary><p>${esc(say(g.sum))}</p></details>
    ${['インタビュー', '打ち合わせ'].includes(t.kind) ? `<details class="mat howto"><summary>聞くときの3つの約束</summary><ul>${TALK_RULES.map((x) => `<li>${esc(say(x))}</li>`).join('')}</ul></details>` : ''}`;
}
// この調査で決めること（v39）。何のために集めるかを、課題と記録の画面に出す
const purposeHtml = (t) => (t && S.purpose[t.project_id] ? `<p class="purpose"><b>この調査で決めること</b>${esc(S.purpose[t.project_id])}<small>企業の方がこれを決めるための情報を集めます。良い答えも、良くない答えも、そのまま書いてください。</small></p>` : '');
function tasksHtml() {
  if (!S.tasks.length) return '';
  const done = S.tasks.filter((t) => t.status === '確認済み');
  const cur = currentTask();
  const locked = S.tasks.filter((t) => t.status === '未開放');
  const name = (t) => `${esc(t.kind)}${t.target ? `（${esc(t.target)}）` : ''}`;
  let curHtml = '<p class="note">すべての調査課題が確認済みです。</p>';
  if (cur) {
    const isLearning = cur.task_key === 'learning', isSummary = cur.task_key.startsWith('summary:');
    const canSubmit = !isLearning && ['取り組み中', '差し戻し'].includes(cur.status) && (isSummary || cur.record_count > 0);
    curHtml = `<div class="task cur">
      <p class="tk">今取り組む課題 <span class="tag ${cur.status === '差し戻し' ? 'ng' : cur.status === '提出済み' ? 'ok' : ''}">${esc(say(cur.status))}</span></p>
      <p class="tt">${name(cur)}${cur.client_name ? `<span class="note">｜${esc(cur.client_name)}</span>` : ''}</p>
      <p>${esc(topicOf(cur))}</p>
      ${purposeHtml(cur)}
      ${isLearning ? '<p class="note">下の「要点を提出する」から提出してください。運営が確認すると、次の課題が開きます。調査の記録は、確認を待たずに今から追加できます。</p>'
        : isSummary ? '<p class="note">調査報告書の書式に沿ってまとめ、提出してください。</p>'
        : `<p class="note">記録 <b>${cur.record_count}</b>件／目標 ${cur.goal}件。「記録する」から追加した記録は、この課題に自動で付きます。</p>`}
      ${cur.status === '差し戻し' && cur.review_note ? `<p class="back"><b>再提出の理由：</b>${esc(cur.review_note)}</p>` : ''}
      ${cur.status === '提出済み' ? '<p class="note">提出済みです。運営が確認すると、次の課題が開きます。</p>' : ''}
      ${!isLearning && cur.status !== '提出済み' ? `<button type="button" class="btn primary" data-task="${esc(cur.task_key)}"${canSubmit ? '' : ' disabled'}>この課題を提出する</button>${canSubmit || isSummary ? '' : '<span class="note">記録を1件以上追加すると提出できます。</span>'}` : ''}
      ${guideHtml(cur)}
    </div>`;
  }
  return `<section class="card" id="taskCard">
    <p class="note">確認済み ${done.length}／全 ${S.tasks.length}件</p>
    ${done.length ? `<ol class="done">${done.map((t) => `<li><span class="tag ok">確認済み</span>${name(t)}</li>`).join('')}</ol>` : ''}
    ${curHtml}
    ${locked.length ? `<details class="mat"${isPlanTask(cur) ? '' : ' open'}><summary>この先の課題（${locked.length}件）</summary><p class="note">記録は、順番を待たずに追加できます。お店や聞き取りの機会があったら、先に記録してください。提出は上から順です。</p><ol class="locked">${locked.map((t) => (isPlanTask(t) ? `<li class="can"><div><b>${name(t)}</b>${t.client_name ? `<small>${esc(t.client_name)}</small>` : ''}<p>${esc(topicOf(t))}</p><button type="button" class="btn sm" data-recgo="${esc(t.task_key)}">この課題で記録する（${t.record_count}/${t.goal}件）</button></div></li>` : `<li>${name(t)}${t.client_name ? `｜${esc(t.client_name)}` : ''}</li>`)).join('')}</ol></details>` : ''}
    <p class="msg" id="taskMsg" role="status"></p>
  </section>`;
}

// ---------------------------------------------------------------------------
// C-7 記録する（1つの入口。種類はアプリが判定する）
const GEO_KEY = 'crossborder-geo-consent';
const geoPref = () => { try { return localStorage.getItem(GEO_KEY) || ''; } catch { return S.geo || ''; } };
const setGeoPref = (v) => { S.geo = v; try { localStorage.setItem(GEO_KEY, v); } catch { /* 保存できない環境 */ } };
function recordHtml() {
  const R = S.rc; const cur = recTask();
  const text = $('#rText')?.value ?? R.text ?? '';
  const type = recType(text);
  const recOk = canRecord();
  return `<div class="quick3" role="group" aria-label="何を記録するか">
      <label class="qbtn" for="rPhoto">${icon('camera', 'qic')}<b>写真</b><small>値札・売り場</small></label>
      ${recOk ? (R.cap ? `<button type="button" class="qbtn on" data-rc="stop" aria-pressed="true">${icon('mic', 'qic')}<b>止める</b><small id="rcSec">${mmss(R.sec)}</small></button>` : `<button type="button" class="qbtn" data-rc="rec">${icon('mic', 'qic')}<b>${R.result ? '録音し直す' : '録音'}</b><small>聞き取り</small></button>`) : ''}
      <button type="button" class="qbtn" data-rc="memo">${icon('pen', 'qic')}<b>メモ</b><small>文字・貼り付け</small></button>
    </div><input type="file" id="rPhoto" accept="image/*" multiple hidden>
    ${recTaskHtml()}
    <p class="note">写真か録音かメモかは、アプリが判定します。電波が無くても記録できます。送り終わるまで、このスマホに残ります。</p>
    ${S.forceTask && cur ? `<p class="asnow"><b>運営からの課題に付けます：</b>${esc((S.assigns.find((a) => a.plan_item_id === S.forceTask) || {}).title || topicOf(cur))} <button type="button" class="link" data-asstop>いつもの課題に戻す</button></p>` : ''}
    ${geoPref() ? '' : `<div class="consent"><p><b>位置情報について</b><br>記録した時点の位置だけを保存します。確認できるのは運営だけです（企業の方には表示されません）。</p>
      <div class="row"><button type="button" class="btn sm primary" data-geo="yes">位置を付ける</button><button type="button" class="btn sm" data-geo="no">付けない</button></div></div>`}
    <label class="f" for="rText">メモ・貼り付け・リンク</label>
    <textarea id="rText" rows="5" maxlength="8000" placeholder="例：スーパーで日本のみそは3種類だけでした。／ 企業とのメールをそのまま貼り付け ／ AIとの会話の共有リンク">${esc(text)}</textarea>
    ${cur?.kind === '打ち合わせ' ? meetingHtml() : `${respHtml('r', readResp('r') ?? R.resp ?? '', isPerson(cur), isPerson(cur) ? '会社員' : '輸入業者の購買担当')}${isPerson(cur) ? layerHtml(respList()) : ''}`}
    <p class="note pcaution">写真は、<b>人の顔を写さず</b>、お店の中では<b>お店の了解を取ってから</b>撮ってください。値札は商品名・容量・価格が読めるように。</p>
    ${R.files.length && type === 'photo' ? `<label class="f" for="rStore">お店の名前（値札を撮ったとき。価格表に使います）</label>
    <input id="rStore" maxlength="80" placeholder="例：Tops セントラルワールド店" value="${esc($('#rStore')?.value ?? R.store ?? '')}">` : ''}
    ${R.files.length ? `<p class="note">写真 ${R.files.length}枚${R.files.length > 3 ? '（最初の3枚を使います）' : ''} <button type="button" class="link" data-rc="clearphoto">写真を外す</button></p>` : ''}
    ${R.result ? `<p class="note">録音 ${mmss(R.result.seconds)}${R.result.text ? '・文字にした内容は「発言」として保存します' : ''}</p><audio controls src="${esc(R.url || '')}" class="repaudio"></audio>` : ''}
    ${R.cap ? `<p class="live" id="rcLive">${esc(R.live || '') || '<span class="note">話した内容が、ここに文字で表示されます。</span>'}</p>` : ''}
    <p class="judge" id="rJudge">${judgeHtml(type)}</p>
    <div id="rQual">${qualHtml(type, text)}</div>
    <button type="button" class="btn primary wide" data-rc="save"${R.busy || R.cap ? ' disabled' : ''}>${R.busy ? '記録しています' : '記録する'}</button>
    <p class="msg ${R.ok ? 'ok' : 'err'}" role="status">${esc(R.msg)}</p>`;
}
// 打ち合わせ（小売店・バイヤー）の課題のときだけ出す欄。相手の氏名は書かない（役職だけ）
function meetingHtml() {
  const m = S.rc.m || {}; const c = m.conditions || {}; const n = m.next_step || {}; const k = m.consent || {};
  return `<fieldset class="meet"><legend>打ち合わせの内容（相手の氏名は書かない）</legend>
    <div class="mgrid"><div><label class="f" for="mVen">売り場の種類</label><select id="mVen"><option value="">—</option>${VENUES.map((v) => `<option${v === m.venue_type ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
    <div><label class="f" for="mRole">相手の役職</label><input id="mRole" maxlength="60" placeholder="例：仕入れの担当・店長" value="${esc(m.counterpart_role || '')}"></div></div>
    <span class="f">取り扱いたい度合い</span><div class="mint" role="radiogroup" aria-label="取り扱いたい度合い">${INTEREST.map((v) => `<label><input type="radio" name="mInt" value="${v}"${v === m.interest ? ' checked' : ''}> ${v}<small>${esc(INTEREST_HINT[v])}</small></label>`).join('')}</div>
    <span class="f">条件（聞けたものだけ）</span><div class="mgrid">${COND.map(([key, lb]) => `<div><label class="f sm" for="mC_${key}">${lb}</label><input id="mC_${key}" maxlength="200" value="${esc(c[key] || '')}"></div>`).join('')}</div>
    <span class="f">次の一歩</span><div class="mgrid">${NEXT.map(([key, lb]) => `<div><label class="f sm" for="mN_${key}">${lb}</label><input id="mN_${key}" ${key === 'due' ? 'type="date"' : `maxlength="${key === 'who' ? 40 : 200}"`} placeholder="${key === 'who' ? '例：SBC・企業' : key === 'what' ? '例：見本を3本送る' : ''}" value="${esc(n[key] || '')}"></div>`).join('')}</div>
    <span class="f">相手に確認したこと</span><div class="mcons">${CONSENT.map(([key, lb]) => `<label><input type="checkbox" id="mS_${key}"${k[key] ? ' checked' : ''}> ${lb}</label>`).join('')}</div>
    <p class="note">録音するときは、先に相手に確認して「録音してよい」に印を付けてください。</p></fieldset>`;
}
function readMeeting() {
  if (!$('#mVen')) return S.rc.m || {};
  const val = (id) => $('#' + id)?.value ?? '';
  return { venue_type: val('mVen'), counterpart_role: val('mRole'), interest: document.querySelector('input[name="mInt"]:checked')?.value || '',
    conditions: Object.fromEntries(COND.map(([key]) => [key, val('mC_' + key)])), next_step: Object.fromEntries(NEXT.map(([key]) => [key, val('mN_' + key)])),
    consent: Object.fromEntries(CONSENT.map(([key]) => [key, !!$('#mS_' + key)?.checked])) };
}
// いま入っているものから種類を決める（画面の「判定」と保存で同じものを使う）
const recType = (text) => classify({ text, hasAudio: !!S.rc.result?.blob?.size, photoCount: S.rc.files.length, taskKind: recTask()?.kind, meetingFilled: hasMeeting(S.rc.m) });
const judgeHtml = (type) => (type === 'empty' ? '' : `判定：<b>${esc(LABEL[type])}</b>${type === 'meeting' && S.rc.files.length ? '（写真もこの記録に付きます）' : ''}`);
// そのまま使える記録か（quality.js）。足りないものを、その場で足せるうちに伝える。送るのは止めない
function qualOf(type, text) {
  if (type === 'empty' || S.rc.cap) return null;
  if (type === 'photo') { const ok = !!String($('#rStore')?.value ?? S.rc.store ?? '').trim(); return { items: [{ id: 'place', label: 'お店の名前', how: 'お店の名前を入力する', ok }], lack: ok ? [] : [{ id: 'place', label: 'お店の名前', how: 'お店の名前を入力する' }], usable: ok }; }
  const cur = recTask(); const rec = toResearchRecord(type, { text, transcript: S.rc.result?.text || '', respondent: String(readResp('r') ?? S.rc.resp ?? '').trim(), taskKind: cur?.kind, meeting: type === 'meeting' ? readMeeting() : null });
  return quality(rec);
}
function qualHtml(type, text) {
  const q = qualOf(type, text); if (!q) return '';
  const rep = type === 'memo' && looksReport(text) ? '<div class="qual"><b>今日の活動報告の内容かもしれません</b><p class="note">その日にしたことは、ホームの「本日の活動報告」に書きます。ここには、調べて分かったことを入力してください。</p><button type="button" class="btn sm" data-go="home">活動報告を開く</button></div>' : '';
  return `${rep}<div class="qual${q.usable ? ' ok' : ''}"><b>${q.usable ? 'そのまま報告書に使えます' : `あと${q.lack.length}つ足すと、そのまま使えます`}</b><ul>${q.items.map((x) => `<li class="${x.ok ? 'on' : ''}"><span aria-hidden="true">${x.ok ? '✓' : '○'}</span>${esc(say(x.label))}${x.ok ? '<span class="sr">（入っている）</span>' : `<small>${esc(say(x.how))}</small>`}</li>`).join('')}</ul></div>`;
}
function renderRecord() { const el = $('#recCard'); if (el) el.innerHTML = recordHtml(); }
function keepRecordInputs() { S.rc.text = $('#rText')?.value ?? S.rc.text; S.rc.resp = readResp('r') ?? S.rc.resp; S.rc.store = $('#rStore')?.value ?? S.rc.store; S.rc.m = readMeeting(); }
const draftKey = () => 'record:' + (S.me?.login_no || '');
let draftT = null;
// 入れた内容を少し待ってから下書きに残す（空になったら消す）
function keepDraft(now = false) {
  clearTimeout(draftT);
  const go = () => { const R = S.rc; if (!draftHasContent(R)) { clearDraft(draftKey()); return; } saveDraft(draftKey(), { text: R.text || '', resp: R.resp || '', store: R.store || '', m: R.m || {}, files: R.files || [], audio: R.result || null, task: S.forceTask || S.recTask || '', saved_at: Date.now() }); };
  if (now) go(); else draftT = setTimeout(go, 600);
}
// 記録の画面を開いたとき、送っていない下書きがあれば戻す（1回の起動で1回だけ）
async function restoreDraft() {
  if (S.draftChecked || draftHasContent(S.rc)) return;
  S.draftChecked = true;
  const d = await loadDraft(draftKey()); if (!d || !draftHasContent(d)) return;
  Object.assign(S.rc, { text: d.text || '', resp: d.resp || '', store: d.store || '', m: d.m || {}, files: d.files || [], result: d.audio || null, msg: '前回の下書きを戻しました（まだ送っていません）。', ok: true });
  if (d.audio?.blob) S.rc.url = URL.createObjectURL(d.audio.blob);
  if (d.task && !S.forceTask && !S.recTask) { if (S.assigns.some((a) => a.plan_item_id === d.task)) S.forceTask = d.task; else S.recTask = d.task; }
  const el = $('#recCard'); if (el) el.innerHTML = '';   // いまの空の入力欄より、下書きを優先して描き直す
  renderRecord();
}
function resetRecord(msg = '', ok = false) { const u = S.rc.url; S.rc = { cap: null, result: null, files: [], msg, ok, busy: false, sec: 0, text: '', resp: '', store: '', live: '', url: '', m: {} }; if (u) setTimeout(() => URL.revokeObjectURL(u), 3000); }

async function onRecord(e) {
  const b = e.target.closest('[data-rc],[data-geo]'); if (!b) return;
  keepRecordInputs();
  if (b.dataset.geo) { setGeoPref(b.dataset.geo); renderRecord(); return; }
  const k = b.dataset.rc; const R = S.rc;
  if (k === 'clearphoto') { R.files = []; renderRecord(); keepDraft(); return; }
  if (k === 'memo') { $('#rText')?.focus(); return; }
  if (k === 'rec') {
    R.msg = '';
    try {
      R.cap = await startCapture({
        onText: (t) => { S.rc.live = t; const el = $('#rcLive'); if (el) el.textContent = t; },
        onTick: (n) => { S.rc.sec = n; const el = $('#rcSec'); if (el) el.textContent = mmss(n); },
        onLimit: () => b.closest('#recCard')?.querySelector('[data-rc="stop"]')?.click(),
      });
      if (R.url) URL.revokeObjectURL(R.url);
      R.result = null; R.url = ''; R.sec = 0; R.live = '';
    } catch (err) { R.msg = say(err.message); R.ok = false; }
    renderRecord(); return;
  }
  if (k === 'stop') {
    const cap = R.cap; R.cap = null; const result = await cap.stop();
    R.result = result; R.url = URL.createObjectURL(result.blob); renderRecord(); keepDraft(true); return;
  }
  if (k === 'save') {
    const text = R.text || ''; const type = recType(text);
    if (type === 'empty') { R.msg = '写真・録音・メモのどれか1つを追加してください。'; R.ok = false; renderRecord(); return; }
    if (type === 'meeting' && R.result?.blob?.size && !R.m?.consent?.recording) { R.msg = '録音を残すときは、相手に確認して「録音してよい」に印を付けてください（確認していなければ、録音を外してメモで残します）。'; R.ok = false; renderRecord(); return; }
    // 足りないものがあれば、1回だけ止めて知らせる（もう一度押せば、そのまま送れる）
    const q = qualOf(type, text);
    const lack = [...(recTaskOpen() ? ['どの課題の記録か'] : []), ...(q?.lack || []).map((x) => x.label)];
    if (lack.length && !R.sure) { R.sure = true; R.ok = false; R.msg = `まだ入っていないもの：${lack.join('・')}。聞けていなければ、もう一度「記録する」を押すとこのまま送ります。`; renderRecord(); return; }
    R.busy = true; R.msg = ''; renderRecord(); let x;
    try {
      const pos = geoPref() === 'yes' ? await currentPosition() : null;
      x = await api.makeRecord({ type, text, respondent: R.resp || '', store: R.store || '', result: R.result, files: R.files, pos, meeting: type === 'meeting' ? R.m : null });
    } catch (err) { R.busy = false; R.ok = false; keepDraft(true); R.msg = say(err.message || '写真を開けませんでした。別の写真を選んでください。'); renderRecord(); return; }
    // 送る前に、この端末に残す。残せたら、下書きは消してよい
    S.recs.push(x); S.recLost = DEMO ? false : !(await saveRec(boxNo(), x, S.recs));
    resetRecord(); clearTimeout(draftT); if (!S.recLost) await clearDraft(draftKey()); S.hasDraft = false;
    if (S.offline) { renderRecord(); paintRecBox(); toast('このスマホに残しました。電波が戻ると、自動で送ります。'); if (navigator.onLine) boot(true); return; }
    S.recGo.add(x.id); viewHome(); window.scrollTo(0, 0); await flushRecs();
  }
}

// ---- 記録の送る箱（rec_box.js・画面は rec_ui.js）----
const b64Of = (blob) => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => ng(r.error); r.readAsDataURL(blob); });
const recThumb = (x) => { const b = x.photos[0]?.blob; if (!b) return ''; if (!S.recUrl.has(x.id)) S.recUrl.set(x.id, URL.createObjectURL(b)); return S.recUrl.get(x.id); };
const freeThumb = (id) => { const u = S.recUrl.get(id); if (u) { URL.revokeObjectURL(u); S.recUrl.delete(id); } };
const recBox = () => recBoxHtml(S.recs, { now: S.recNow, del: S.recDel, lost: S.recLost, thumb: recThumb, others: S.photos, hm, open: S.recOpen });
function paintRecBox(force = false) { const el = $('#recBox'); if (el && (force || !el.contains(document.activeElement) || document.activeElement.tagName === 'BUTTON')) el.innerHTML = recBox(); }
// 画面を描き直してよいか（入力している途中・録音中・申請書を書いている途中は、動かさない）
const quietNow = () => !S.trip && !S.rc.cap && !S.rep.cap && S.rep.mode === 'idle' && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
// 起動したとき：残っている記録を戻す。確認を待っていたもの・断られたものも、もう一度送ってみる
async function openRecs() { if (DEMO || S.recLoaded) return; S.recLoaded = true; S.recs = (await loadRecs(boxNo())).map((x) => ({ ...x, hold: '', ask: false })); const l = await loadDraft('layers:' + boxNo()); S.svResp = Array.isArray(l) ? l : []; }
/** 送れるものを、古い順に送る。S.recGo に入っているもの（本人が押したもの）は、止まっていても送る */
async function flushRecs() {
  if (!S.me || S.offline || S.recNow || !S.recs.length) { paintRecBox(); return; }
  const sent = []; let st = '', mine = false;
  for (;;) {
    const x = S.recs.find((y) => S.recGo.has(y.id)) || S.recs.find((y) => canSend(y, Date.now())); if (!x) break;
    const go = S.recGo.delete(x.id); mine ||= go; S.recNow = x.id; paintRecBox(go); let err = null; st = '';
    try { st = await api.pushRecord(x); } catch (e) { err = e; } st ||= resultOf(err); S.recNow = '';
    if (st === 'done') { S.recs = S.recs.filter((y) => y !== x); sent.push(x); freeThumb(x.id); if (!DEMO) await dropRec(boxNo(), x.id, S.recs); continue; }
    x.ask = false; x.hold = st === 'check' ? 'check' : st === 'ng' ? 'ng' : ''; x.checkAt = st === 'check' ? Date.now() : 0; x.err = err?.message || '';
    if (!DEMO) S.recLost = !(await saveRec(boxNo(), x, S.recs)); if (st === 'wait') { S.recGo.clear(); break; }
  }
  if (sent.length) { await reload(); toast(sent.length === 1 ? `記録しました（判定：${LABEL[sent[0].type]}）。` : `残っていた記録を${sent.length}件送りました。`); }
  else if (mine && st === 'wait') toast('電波が弱いため、このスマホに残しました。戻ると自動で送ります。');
  if (sent.length && ['home', 'record', 'tasks'].includes(S.tab) && quietNow()) { viewHome(); if (mine && S.tab === 'record') window.scrollTo(0, 0); } else paintRecBox(mine);
}
// 確認の欄・「今すぐ送る」・「削除する」
async function onRec(e) {
  const f = e.target.closest('[data-rbf]');
  if (e.type === 'toggle') { const d = e.target.closest('[data-rbo]'); if (d) S.recOpen[d.open ? 'add' : 'delete'](d.dataset.rbo); return; }
  if (e.type !== 'click') {
    const x = f && S.recs.find((y) => y.id === f.dataset.rbf); if (!x) return; const v = readFields(f); x.draft = v; const price = toPrice(v.price, v.currency);
    f.querySelector('.rbal').innerHTML = notesHtml(priceNotes({ price, currency: v.currency }, x.row.country, S.photos));
    if (x.hold === 'check') x.checkAt = Date.now();   // 入力しているあいだは、自動で送らない
    x.fix = { full: x.hold === 'check', product_name: maskContacts(v.product_name), price, currency: price == null ? '' : v.currency, store: maskContacts(v.store) }; clearTimeout(S.recT); S.recT = setTimeout(() => { if (!DEMO && S.recs.includes(x)) saveRec(boxNo(), x, S.recs); }, 500); return;
  }
  const b = e.target.closest('[data-rb]'); if (!b) return; const x = S.recs.find((y) => y.id === b.dataset.r); if (!x) return; const k = b.dataset.rb;
  if (k === 'del') {
    if (S.recDel !== x.id) { S.recDel = x.id; keepFields(x); paintRecBox(true); return; }
    S.recDel = ''; S.recs = S.recs.filter((y) => y !== x); freeThumb(x.id); if (!DEMO) await dropRec(boxNo(), x.id, S.recs); paintRecBox(true); return;
  }
  if (k === 'ok') { const v = keepFields(x); const price = toPrice(v.price, v.currency); x.fix = { full: true, product_name: maskContacts(v.product_name), price, currency: price == null ? '' : v.currency, store: maskContacts(v.store) }; if (!DEMO) await saveRec(boxNo(), x, S.recs); }
  demo.weak = false; x.hold = ''; S.recDel = ''; if (S.offline) { boot(); return; }
  if (S.recNow) { S.recGo.add(x.id); paintRecBox(true); return; } S.recGo.add(x.id); await flushRecs();
}
const keepFields = (x) => { const el = document.querySelector(`[data-rbf="${CSS.escape(x.id)}"]`); return (x.draft = el ? readFields(el) : x.draft || { product_name: '', price: '', currency: '', store: '' }); };
function wireRecord() {
  const rc = $('#recCard'); if (!rc) return;
  renderRecord();
  rc.addEventListener('click', onRecord);
  rc.addEventListener('input', (e) => { const ql = () => { $('#rQual').innerHTML = qualHtml(recType(S.rc.text), S.rc.text); }; if (e.target.id === 'rStore') { keepRecordInputs(); keepDraft(); ql(); return; } if (!['rText', 'rResp', 'rAge', 'rSex'].includes(e.target.id) && !e.target.closest('.meet')) return; keepRecordInputs(); keepDraft(); $('#rJudge').innerHTML = judgeHtml(recType(S.rc.text)); ql(); });
  rc.addEventListener('change', (e) => { if (e.target.id === 'rTask') { keepRecordInputs(); S.forceTask = ''; S.recTask = e.target.value; S.rc.sure = false; S.rc.msg = ''; renderRecord(); keepDraft(); return; } if (e.target.closest('.meet')) { keepRecordInputs(); keepDraft(); return; } if (e.target.id !== 'rPhoto') return; keepRecordInputs(); S.rc.files = [...S.rc.files, ...e.target.files].slice(0, 6); renderRecord(); keepDraft(true); });
  restoreDraft();
}
function wireRecBox() { const el = $('#recBox'); if (!el) return; paintRecBox(true); for (const ev of ['click', 'input', 'change']) el.addEventListener(ev, onRec); el.addEventListener('toggle', onRec, true); }
// 聞いた人の層：自分の聞き取り（直近30件）と、この端末で集めた聞き取り票の分
const respList = () => [...S.records.filter((r) => r.kind === 'インタビュー' && r.status !== '差し戻し').map((r) => r.respondent), ...S.recs.filter((x) => x.row.kind === 'インタビュー').map((x) => x.row.respondent), ...S.svResp];

function recordsHistory() {
  // 課題名（調査計画のどの課題に付いた記録か）
  const taskName = (key) => { const t = S.tasks.find((x) => x.task_key === key); return t ? `${t.kind}${t.target ? `（${t.target}）` : ''}` : ''; };
  const items = [...S.records.map((r) => ({ at: r.created_at, kind: String(r.findings || '').startsWith(MATERIAL_MARK) ? '資料・見本（机上調査）' : r.kind, task: taskName(r.plan_item_id), status: r.status, note: r.review_note, text: String(r.findings || r.quotes || '').replace(MATERIAL_MARK, '').trim() || '（写真だけ）' })),
    ...S.photos.map((o) => ({ at: o.created_at, kind: '現地の写真', task: taskName(o.plan_item_id), status: o.review_status || '未確認', note: o.review_note || '', text: [o.product_name, o.brand, o.price != null ? `${o.price} ${o.currency || ''}` : '', o.note].filter(Boolean).join('・') }))]
    .sort((a, b) => b.at.localeCompare(a.at));
  if (!items.length) return `<section class="card">${borderkunSays('まだ記録はないみたい。写真1枚からでも始められるよ。', { size: 64, mood: 'think' })}</section>`;
  return `<section class="card"><details class="mat"><summary>これまでの記録（${items.length}件）</summary><ul class="plain">${items.map((x) => `<li>${x.status ? `<span class="tag ${x.status === '確認済み' ? 'ok' : x.status === '差し戻し' ? 'ng' : ''}">${esc(say(x.status))}</span>` : ''}<b>${esc(x.kind)}</b> <span class="note">${esc(jdate(x.at.slice(0, 10)))}${x.task ? `・課題：${esc(x.task)}` : ''}</span>${x.status === '差し戻し' && x.note ? `<br><span class="back">理由：${esc(x.note)}</span>` : ''}<br>${esc((x.text || '').length > 140 ? x.text.slice(0, 140) + '…' : x.text || '')}</li>`).join('')}</ul></details></section>`;
}

// ---------------------------------------------------------------------------
// C-4 出張の申請（朝の報告から下書きを作り、足りない項目だけ尋ねる）／C-5 書式の一覧
const CURS = ['THB', 'VND', 'INR', 'JPY', 'USD', 'MYR', 'PHP', 'IDR'];
const COST_ITEMS = ['交通費', '宿泊費', '食費', '入場料・参加費', 'その他'];
const defaultCur = () => ({ タイ: 'THB', ベトナム: 'VND', インド: 'INR', マレーシア: 'MYR', フィリピン: 'PHP', インドネシア: 'IDR' }[S.projects[0]?.country] || 'JPY');
const money = (n, c) => `${Number(n || 0).toLocaleString('ja-JP')} ${c || ''}`.trim();
function taskLabel() { const t = currentTask(); return t ? `${t.kind}${t.client_name ? `（${t.client_name}）` : ''}` : ''; }

function openTrip(d, id = null, fromReport = false) {
  const cur = currentTask();
  S.trip = { id, fromReport, editAll: !fromReport, msg: '',
    d: { destination: d.destination || '', trip_date: d.trip_date || '', trip_date_end: d.trip_date_end || '',
      costs: (d.costs || []).map((c) => ({ item: c.item, amount: c.amount })), total: d.total ?? null, currency: d.currency || defaultCur(),
      purpose: d.purpose || '', daily_report_id: d.daily_report_id || null,
      task_key: d.task_key ?? cur?.task_key ?? '', task_label: d.task_label ?? taskLabel() } };
  S.trip.ask = new Set(fromReport ? missingOf(S.trip.d) : ['destination', 'trip_date', 'cost', 'purpose']);
}
function tripFieldHtml(k, d) {
  if (k === 'destination') return `<label class="f" for="tDest">行き先</label><input id="tDest" maxlength="100" value="${esc(d.destination)}" placeholder="例：チェンマイ（市場・展示会場などの名前）">`;
  if (k === 'trip_date') return `<div class="row"><div><label class="f" for="tDate">日付</label><input id="tDate" type="date" value="${esc(d.trip_date)}"></div><div><label class="f" for="tDateEnd">終わりの日（日帰りは空）</label><input id="tDateEnd" type="date" value="${esc(d.trip_date_end)}"></div></div>`;
  if (k === 'cost') {
    const rows = d.costs.length ? d.costs : [{ item: '交通費', amount: '' }];
    return `<label class="f">費用の見込み（内訳）</label>
      <div id="tCosts">${rows.map((c) => `<div class="row costrow"><select class="tItem" aria-label="費目">${[...new Set([...COST_ITEMS, c.item])].map((x) => `<option${x === c.item ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select><input class="tAmt" type="number" min="0" step="any" inputmode="decimal" value="${esc(c.amount ?? '')}" aria-label="金額" placeholder="金額"></div>`).join('')}</div>
      <div class="row"><button type="button" class="btn sm" data-trip="addcost">費目を足す</button><label class="f" for="tCur" style="margin:0">通貨</label><select id="tCur" style="width:auto">${CURS.map((c) => `<option${c === d.currency ? ' selected' : ''}>${c}</option>`).join('')}</select></div>`;
  }
  return `<label class="f" for="tPurpose">目的（誰に会うか・何を確認するか）</label><textarea id="tPurpose" rows="3" maxlength="1000" placeholder="例：輸入業者の購買担当に会い、取り扱いの条件を確認する">${esc(d.purpose)}</textarea>`;
}
function tripHtml() {
  const T = S.trip; if (!T) return '';
  const d = T.d; const keys = ['destination', 'trip_date', 'cost', 'purpose'];
  const ask = T.editAll ? keys : keys.filter((k) => T.ask.has(k));
  const shown = keys.filter((k) => !ask.includes(k));
  const val = { destination: esc(d.destination), trip_date: `${esc(jdate(d.trip_date))}${d.trip_date_end && d.trip_date_end !== d.trip_date ? `〜${esc(jdate(d.trip_date_end))}` : ''}`,
    cost: `${d.costs.map((c) => `${esc(c.item)} ${esc(money(c.amount, d.currency))}`).join('、')}${d.costs.length ? '／' : ''}合計 <b>${esc(money(d.total ?? d.costs.reduce((a, c) => a + Number(c.amount || 0), 0), d.currency))}</b>`, purpose: esc(d.purpose) };
  return `<h2>出張申請書${T.id ? '（再提出）' : T.fromReport ? '（朝の報告から作った下書き）' : ''}</h2>
    ${T.fromReport && ask.length ? `<p class="note">朝の報告から読み取りました。<b>${ask.map((k) => FIELD_LABEL[k]).join('・')}</b>だけ入力してください。</p>` : T.fromReport ? '<p class="note">朝の報告からすべて読み取りました。確認して「この内容で申請」を押してください。</p>' : ''}
    ${shown.length ? `<dl class="tripdl">${shown.map((k) => `<dt>${FIELD_LABEL[k].replace(/（.*）/, '')}</dt><dd>${val[k]}</dd>`).join('')}<dt>進む課題</dt><dd>${esc(d.task_label || '（今の課題はありません）')}</dd></dl>` : ''}
    ${ask.map((k) => tripFieldHtml(k, d)).join('')}
    ${!shown.length ? `<p class="note">進む課題：${esc(d.task_label || '（今の課題はありません）')}</p>` : ''}
    <div class="row" style="margin-top:10px"><button type="button" class="btn primary" data-trip="submit">この内容で申請</button>${T.editAll ? '' : '<button type="button" class="btn sm" data-trip="editall">内容を修正する</button>'}<button type="button" class="btn sm ghost" data-trip="cancel">今回は申請しない</button></div>
    <p class="msg err" role="status">${esc(T.msg)}</p>`;
}
function readTripInputs() {
  const T = S.trip; const d = T.d; const v = (id) => $(id)?.value;
  if ($('#tDest')) d.destination = v('#tDest').trim();
  if ($('#tDate')) { d.trip_date = v('#tDate'); d.trip_date_end = v('#tDateEnd'); }
  if ($('#tCosts')) {
    d.costs = [...document.querySelectorAll('#tCosts .costrow')].map((r) => ({ item: r.querySelector('.tItem').value, amount: r.querySelector('.tAmt').value === '' ? null : Number(r.querySelector('.tAmt').value) })).filter((c) => c.amount != null && c.amount >= 0);
    d.currency = v('#tCur'); d.total = d.costs.length ? d.costs.reduce((a, c) => a + c.amount, 0) : null;
  }
  if ($('#tPurpose')) d.purpose = v('#tPurpose').trim();
}
async function onTrip(e) {
  const b = e.target.closest('[data-trip]'); if (!b) return;
  const T = S.trip; readTripInputs(); const k = b.dataset.trip;
  if (k === 'addcost') { T.d.costs.push({ item: 'その他', amount: null }); if (!T.editAll) T.ask.add('cost'); renderTrip(); return; }
  if (k === 'editall') { T.editAll = true; renderTrip(); return; }
  if (k === 'cancel') { S.trip = null; renderTrip(); return; }
  if (k === 'submit') {
    const d = T.d; const miss = missingOf(d);
    if (d.trip_date && d.trip_date < localToday()) miss.push('trip_date');
    if (d.trip_date_end && d.trip_date_end < d.trip_date) miss.push('trip_date');
    if (miss.length) { miss.forEach((x) => T.ask.add(x)); T.msg = `${[...new Set(miss)].map((x) => FIELD_LABEL[x]).join('・')}を入力してください。${miss.includes('trip_date') && d.trip_date ? '（日付は本日以降、終わりの日は始まりの日以降）' : ''}`; renderTrip(); return; }
    const doc = { daily_report_id: d.daily_report_id, destination: d.destination, trip_date: d.trip_date, trip_date_end: d.trip_date_end || null,
      costs: d.costs, total: d.total, currency: d.currency, purpose: d.purpose, task_key: d.task_key || '', task_label: d.task_label || '' };
    if (T.id) delete doc.daily_report_id;
    b.disabled = true;
    try { await api.submitTrip(doc, T.id); S.trip = null; await api.load(); S.tab = 'home'; viewHome(); celebrate({ title: '出張申請を提出しました', text: '運営さんが確認するよ。結果はホームの一番上に出るからね。' }); }
    catch (err) { T.msg = '申請できませんでした：' + say(err.message); b.disabled = false; renderTrip(); }
  }
}
function renderTrip() { const el = $('#tripCard'); if (!el) return; el.hidden = !S.trip; el.innerHTML = tripHtml(); }

// 申請の結果（学生の画面の一番上に出す）
function tripResults() {
  const recent = S.trips.filter((t) => (t.status === '承認' || t.status === '差し戻し') && (t.trip_date_end || t.trip_date) >= localToday());
  const pending = S.trips.filter((t) => t.status === '申請中');
  return recent.map((t) => t.status === '承認'
    ? `<section class="card okcard" role="status"><h2>出張申請が承認されました</h2><p>${esc(jdate(t.trip_date))}${t.trip_date_end && t.trip_date_end !== t.trip_date ? `〜${esc(jdate(t.trip_date_end))}` : ''}・${esc(t.destination)}（${esc(money(t.total, t.currency))}）</p><p class="note">当日に追加した記録は、この出張に自動で付きます。</p></section>`
    : `<section class="card alert" role="alert"><h2>出張申請の再提出が必要です</h2><p>${esc(jdate(t.trip_date))}・${esc(t.destination)}</p><p><b>理由：</b>${esc(t.review_note)}</p><button type="button" class="btn primary" data-retrip="${esc(t.id)}">修正して再提出する</button></section>`).join('')
    + pending.map((t) => `<section class="card"><p class="note"><span class="tag">申請中</span> 出張申請（${esc(jdate(t.trip_date))}・${esc(t.destination)}）は運営が確認しています。</p></section>`).join('');
}

const REPORT_FORM = [
  ['表紙', '企業名・国・調査の期間・表示名（氏名は書かない）'],
  ['1. 調査の目的と確認したい仮説', '何を明らかにするために調べたか。仮説は「〜ではないか」の形で書く'],
  ['2. 調べ方', '机上調査・店頭調査・聞き取りの件数と、相手の属性（例：30代女性・会社員）'],
  ['3. 分かったこと', '定量・事実・意見・不明・矛盾に分け、確からしさを A・B・C で付ける'],
  ['4. 競合と価格', '店頭調査の表（商品・ブランド・価格・通貨・輸入者・売場）'],
  ['5. 販路と取り扱いの条件', '聞き取り・やり取りで分かった、量・価格・必要な書類'],
  ['6. 仮説の答えと、次に確認すること', '確認できたこと、まだ確認できていないことと、そのための問い'],
  ['7. 出典', '公式の資料・統計の名前とリンク（AIの回答は出典にしない）'],
];
function formsHtml() {
  return `<section class="card" id="formsCard"><h2>書式の一覧</h2>
    <p class="note">こういうときは、この書式を使います。書式の形は変えずに使ってください。</p>
    <ul class="plain forms">
     <li><b>出張して調べたいとき</b> → 出張申請書<br><span class="note">ふだんは朝の報告で話すだけで下書きができます。</span><br><button type="button" class="btn sm" data-form="trip">出張申請書を開く</button></li>
     <li><b>調査課題の「まとめ」を提出するとき</b> → 調査報告書<br><details class="mat"><summary>調査報告書の書式を開く</summary><ol class="rform">${REPORT_FORM.map(([h, n]) => `<li><b>${esc(h)}</b><br><span class="note">${esc(n)}</span></li>`).join('')}</ol></details></li>
    </ul>
    <p><a href="forms-a4.html" target="_blank" rel="noopener">紙1枚の版（A4）を開く</a>／<a href="starter-a4.html" target="_blank" rel="noopener">初めの設定（ホーム画面に追加・通知）</a></p>
  </section>`;
}

function countries() { return [...new Set(S.projects.map((p) => p.country).filter(Boolean))]; }

// ---------------------------------------------------------------------------
// 画面の骨組み：上に挨拶、下に5つのタブ（ホーム・課題・記録する・予定・学ぶ）
const ICON = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  tasks: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  learn: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  flame: '<path d="M12 22c4 0 7-2.7 7-7 0-3.5-2.5-6-4-8-.5 2-1.5 3-3 3 0-3-1-6-4-8 0 4-5 7-5 13 0 4.3 4 7 9 7z"/>',
  plane: '<path d="M2 16l20-8-20-8 4 8-4 8zM6 8h8"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
};
const icon = (k, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const TABS = [['home', 'ホーム', 'home'], ['tasks', '課題', 'tasks'], ['record', '記録する', 'plus'], ['plan', '予定', 'plan'], ['learn', '学ぶ', 'learn']];

function ring(pct, label, size = 120) {
  const r = 52, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="${esc(label)}">
    <circle cx="60" cy="60" r="${r}" class="ring-bg"/><circle cx="60" cy="60" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/>
    <text x="60" y="58" class="ring-num">${Math.round(p)}<tspan class="ring-pct">%</tspan></text><text x="60" y="80" class="ring-sub">${esc(label)}</text></svg>`;
}
// 続けて報告した日数（本日まだなら昨日から数える）と、直近7日の報告の有無
function streak() {
  const days = new Set(S.reports.map((r) => r.report_date));
  const today = localToday();
  const back = (n) => { const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let n = 0; let i = days.has(today) ? 0 : 1;
  while (days.has(back(i))) { n += 1; i += 1; }
  const week = [6, 5, 4, 3, 2, 1, 0].map((k) => { const d = back(k); return { d, done: days.has(d), wd: '日月火水木金土'[new Date(d + 'T00:00:00').getDay()], today: k === 0 }; });
  return { n, week };
}
function greet() {
  let h = 12; try { h = Number(new Intl.DateTimeFormat('en-US', { timeZone: S.me?.timezone || 'Asia/Bangkok', hour: 'numeric', hour12: false }).format(new Date())); } catch { /* 端末の時刻 */ }
  return h < 10 ? 'おはようございます' : h < 18 ? 'こんにちは' : 'こんばんは';
}
let toastTimer = null;
function toast(text) {
  let t = $('#toast'); if (!t) { t = document.createElement('p'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4200);
}

function alertsHtml() {
  const back = S.subs.filter((s) => s.status === '差し戻し');
  return `${tripResults()}
  ${back.map((s) => `<section class="card alert" role="alert"><h2>要点の再提出が必要です</h2><p class="note">${esc(jdate(s.created_at.slice(0, 10)))}に提出した要点（${esc(s.country || '国の指定なし')}）</p><p><b>理由：</b>${esc(s.review_note)}</p><button type="button" class="btn sm" data-go="learn">「学ぶ」で再提出する</button></section>`).join('')}
  ${S.records.filter((r) => r.status === '差し戻し').map((r) => `<section class="card alert" role="alert"><h2>記録の修正が必要です</h2><p class="note">${esc(jdate(r.created_at.slice(0, 10)))}の記録（${esc(r.kind)}）</p><p><b>理由：</b>${esc(r.review_note)}</p><button type="button" class="btn sm" data-go="record">記録し直す</button></section>`).join('')}`;
}

// ボーダーくんがホームで話すこと（いちばん大事なことを1つだけ）
function homeTalk() {
  const cur = currentTask(); const st = streak();
  const tail = st.n >= 3 ? `続けて${st.n}日、報告できてるね。すごい！` : '';
  const hi = greet() === 'おはようございます' ? 'おはよう' : greet();
  if (!todayReport() && S.box.some((x) => x.day === localToday() && !x.hold)) return { mood: 'normal', text: `${hi}！今日の報告は、このスマホで預かってるよ。電波が戻ったら、ボクが送っておくね。` };
  if (!todayReport()) return { mood: 'normal', text: `${hi}！今日の報告、まだだよ。赤いボタンを押して、1回で話してみてね。` };
  if (S.trips.some((t) => t.status === '差し戻し') || S.records.some((r) => r.status === '差し戻し') || S.subs.some((x) => x.status === '差し戻し') || cur?.status === '差し戻し')
    return { mood: 'think', text: '修正が必要なものがあるよ。理由を確認して、もう一回提出しよう。' };
  if (cur && cur.status === '提出済み') return { mood: 'happy', text: `提出ありがとう！運営さんの確認を待とうね。${tail}` };
  if (cur && cur.task_key !== 'learning' && !cur.task_key.startsWith('summary:')) {
    const left = cur.goal - cur.record_count;
    return left > 0
      ? { mood: 'normal', text: `今の課題は「${cur.kind}」だよ。記録はあと${left}件で目標！${tail}` }
      : { mood: 'happy', text: `記録が目標の${cur.goal}件に届いたよ！「課題」から提出できるよ。${tail}` };
  }
  if (cur && cur.task_key === 'learning') return { mood: 'normal', text: '最初の課題は前提知識だよ。「学ぶ」で資料を読んで、要点を話して提出してね。' };
  return { mood: 'happy', text: `今日もおつかれさま！気づいたことは「記録する」に残しておこう。${tail}` };
}

// 「報告」と「記録」のちがい（はじめて開いたときに1回だけ出す。閉じたら出さない）
const INTRO_KEY = 'crossborder-intro-record';
const introSeen = () => { try { return localStorage.getItem(INTRO_KEY) === '1'; } catch { return !!S.introSeen; } };
function introHtml() {
  return `<section class="card intro" id="introCard" aria-label="報告と記録の違い">
    <h2>「報告」と「記録」の違い</h2>
    <div class="intro2">
      <div><p class="ik">${icon('mic')}報告</p><p class="iv">1日1回・朝</p><p class="is">昨日の活動・本日の予定・行きたい場所（あれば）を、1分で話して送ります。</p></div>
      <div><p class="ik">${icon('doc')}記録</p><p class="iv">気づくたびに何回でも</p><p class="is">写真・録音・メモ・メールやAIとの会話の貼り付け。1件ずつが調査課題の材料になり、件数が課題の進み具合になります。</p></div>
    </div>
    <p class="note">迷ったら：その日のまとめは「報告」、見たもの・聞いたことは「記録」。</p>
    <button type="button" class="btn primary sm" data-intro="ok">分かった</button>
  </section>`;
}

// ---------------------------------------------------------------------------
// 運営から出た課題（期限つき）
function assignHtml() {
  const a = openAssigns(); if (!a.length) return '';
  return `<section class="card assign" aria-label="運営からの課題"><h2>運営からの課題 <span class="pill">${a.length}件</span></h2>
    ${a.map((x) => { const d = asDays(x); const got = x.rec_count > 0; const cls = got ? '' : d < 0 ? 'late' : d <= 1 ? 'soon' : '';   // 記録を入れてあれば、期限のあとでも赤くしない（運営が「済み」にすると消える）
      return `<div class="asitem ${cls}"><p class="asdue">${d < 0 ? (got ? '記録が届いています。運営が確認します' : `期限を${-d}日過ぎています`) : d === 0 ? '今日まで' : `あと${d}日`}<span>（${esc(jdate(x.due_on))}まで）</span>${x.seen_at ? '' : '<span class="tag ng">新着</span>'}</p>
        <p class="ast">${esc(x.title)}</p><p class="note">${esc(x.client_name || '')}</p>
        ${x.note ? `<p class="asnote">${esc(x.note)}</p>` : ''}
        <p class="note">この課題の記録 <b>${x.rec_count || 0}</b>件</p>
        <button type="button" class="btn primary sm" data-asgo="${esc(x.plan_item_id)}">この課題で記録する</button></div>`; }).join('')}</section>`;
}

// ---------------------------------------------------------------------------
// はじめの設定：ホーム画面に追加 → 通知を許可（課題が届いたことを知らせるため）
const PUSH_KEY = String(CFG.vapidPublicKey || '').trim();
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/.test(navigator.userAgent);
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const pushCapable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let installEv = null;
// Android の Chrome で「ホーム画面に追加」したことを覚えておく（ブラウザのタブのままでは、追加したかを見分けられないため）
const INSTALLED_KEY = 'cbs_installed';
let installedHere = (() => { try { return localStorage.getItem(INSTALLED_KEY) === '1'; } catch { return false; } })();
const setInstalled = (v) => { installedHere = v; try { if (v) localStorage.setItem(INSTALLED_KEY, '1'); else localStorage.removeItem(INSTALLED_KEY); } catch { /* 保存できない環境 */ } };
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; setInstalled(false); if (S.tab === 'home' && $('#setupCard')) viewHome(); });
window.addEventListener('appinstalled', () => { installEv = null; setInstalled(true); if (S.tab === 'home' && $('#setupCard')) viewHome(); });
// 先に登録しておくと、通知の許可のあとがすぐ済む（この sw.js は通知だけを受け持ち、ページの保存はしない）
if (pushCapable()) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => { /* 押したときにもう一度 */ });
const b64uToU8 = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4); return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
async function pushSub() { if (!pushCapable()) return null; const reg = await navigator.serviceWorker.getRegistration('./'); return reg ? reg.pushManager.getSubscription() : null; }
async function refreshPush() {
  let st = 'off';
  try {
    if (!pushCapable()) st = 'unsupported';
    else if (Notification.permission === 'denied') st = 'denied';
    else { const sub = await pushSub(); if (sub && Notification.permission === 'granted') { st = 'on'; await api.registerPush(sub).catch(() => { /* 次に開いたとき */ }); } }
  } catch { st = 'off'; }
  if (DEMO && S.push === 'on') st = 'on';
  if (st !== S.push) { S.push = st; if (S.tab === 'home' && S.me) viewHome(); }
}
async function pushOffOnLogout() { try { const sub = await pushSub(); if (sub) { await api.unregisterPush(sub.endpoint); await sub.unsubscribe(); } } catch { /* そのまま */ } S.push = 'unknown'; }
// 「ホーム画面に追加」の確認を出す。タップの直後でないとブラウザが出さないことがある＝そのときは null を返し、ボタンを残してもう1回押してもらう
async function promptInstall() {
  const ev = installEv; if (!ev) return null;
  try { await ev.prompt(); } catch { return null; }
  installEv = null;
  const r = await ev.userChoice.catch(() => null);
  if (r?.outcome === 'accepted') setInstalled(true);
  return r?.outcome || 'dismissed';
}
// Android のブラウザで、まだ追加していなくて、いまのタップがまだ効いているときだけ続けて出す
const canChainInstall = () => isAndroid() && !isStandalone() && !!installEv && !!navigator.userActivation?.isActive;
async function onPush(kind, btn) {
  if (kind === 'guide') { openSetupGuide({ os: 'ios', at: 'safari' }); return; }   // 「なぜ」のページを飛ばして、追加の手順から
  if (kind === 'install') {
    btn.disabled = true;
    const r = await promptInstall();
    if (r === 'accepted') toast('ホーム画面に追加しました。次からはホーム画面の調査アプリから開いてください。');
    else if (r == null) btn.disabled = false;
    viewHome(); return;
  }
  if (kind !== 'enable') return;
  // 1回のタップで「通知の許可」→（Android でまだなら）「ホーム画面に追加」まで続けて出す。通知を先にするのは、タップの直後に確実に出すため
  if (DEMO) {
    S.push = 'on';
    const r = canChainInstall() ? await promptInstall() : null;
    toast(r === 'accepted' ? 'デモなので通知は設定しません。ホーム画面には追加しました。' : 'デモなので通知は設定しません（本番では、ここで「許可」を押します）');
    viewHome(); return;
  }
  btn.disabled = true;
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { scope: './' });
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { S.push = perm === 'denied' ? 'denied' : 'off'; viewHome(); return; }
    const installing = canChainInstall() ? promptInstall() : null;   // 許可の直後のうちに出す（待つあいだに通知の登録を進める）
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(PUSH_KEY) }));
    await api.registerPush(sub);
    S.push = 'on';
    const r = installing ? await installing : null;
    toast(r === 'accepted' ? '通知をオンにして、ホーム画面にも追加しました。' : '通知をオンにしました。運営から課題が届くとお知らせします。');
    viewHome();
  } catch (err) { btn.disabled = false; toast('通知をオンにできませんでした：' + say(err.message)); }
}
// いま押すべきことを1つだけ大きいボタンにする（押すたびに次へ進む）
function setupNext({ homeDone, pushTodo }) {
  if (pushTodo) return { kind: 'enable', label: !homeDone && installEv ? '通知を許可する（ホーム画面にも追加）' : '通知を許可する',
    hint: !homeDone && installEv ? '押すと確認が2つ続けて表示されます。<b>「許可」</b>と<b>「インストール」</b>（または「追加」）を押してください。' : '押すと確認が表示されます。<b>「許可」</b>を押してください。' };
  if (!homeDone && installEv) return { kind: 'install', label: 'ホーム画面に追加する', hint: '押すと確認が表示されます。<b>「インストール」</b>（または「追加」）を押してください。' };
  if (!homeDone && isIOS()) return { kind: 'guide', label: 'ホーム画面への追加のしかたを見る', hint: 'iPhone は Safari の共有ボタンから追加します（ボタンでは追加できないしくみです）。絵で1つずつ案内します。' };
  return null;
}
function setupHtml() {
  const mobile = isIOS() || isAndroid();
  const homeDone = isStandalone() || !mobile || (isAndroid() && installedHere);   // パソコンは対象外
  const pushOn = !!(PUSH_KEY || DEMO);                                              // 通知のしくみが未設定のあいだは、ホーム画面に追加だけ
  const pushDone = !pushOn || S.push === 'on';
  if (homeDone && pushDone) return '';
  const pushTodo = pushOn && !['on', 'denied', 'unsupported'].includes(S.push) && !(isIOS() && !isStandalone());
  const next = setupNext({ homeDone, pushTodo });
  const step1 = !mobile ? '<li class="done"><b>ホーム画面に追加</b>：パソコンでは不要です（ふだん使うスマホでも、この設定をしてください）</li>'
    : isStandalone() ? '<li class="done"><b>ホーム画面に追加</b>：できています</li>'
    : homeDone ? '<li class="done"><b>ホーム画面に追加</b>：追加しました。次からはホーム画面の <b>調査アプリ</b> から開いてください</li>'
    : isIOS() ? `<li><b>ホーム画面に追加</b>（iPhone は必須。追加しないと通知が届きません）
        <ol><li>Safari で開く（このページ）</li><li>下の <b>共有ボタン</b>（四角から上向きの矢印）を押す</li><li><b>「ホーム画面に追加」</b>→ 右上の <b>「追加」</b></li><li>ホーム画面の <b>調査アプリ</b> のアイコンから開き、<b>もう一度ログイン</b>する</li></ol></li>`
    : installEv ? '<li><b>ホーム画面に追加</b>：下のボタンで追加できます</li>'
    : '<li><b>ホーム画面に追加</b><ol><li>Chrome の右上の <b>︙</b> を押す</li><li><b>「ホーム画面に追加」</b>（または「アプリをインストール」）を押す</li><li>ホーム画面の <b>調査アプリ</b> のアイコンから開く</li></ol></li>';
  const step2 = !pushOn ? '' : S.push === 'on' ? '<li class="done"><b>通知</b>：オンです</li>'
    : S.push === 'denied' ? `<li><b>通知が「許可しない」になっています</b>。${isIOS() ? 'iPhone の <b>設定 → 通知 → 調査アプリ</b> で「通知を許可」をオンにしてください。' : 'Chrome の <b>︙ → 設定 → サイトの設定 → 通知</b>（またはアプリ情報の「通知」）で許可にしてください。'}</li>`
    : isIOS() && !isStandalone() ? '<li><b>通知を許可</b>：1 が終わると、ここに「通知を許可する」が表示されます</li>'
    : S.push === 'unsupported' ? '<li><b>通知</b>：このブラウザは通知に対応していません。Chrome（Android）か、ホーム画面に追加した調査アプリ（iPhone）で開いてください。</li>'
    : '<li><b>通知を許可</b>：下のボタンで許可できます</li>';
  const go = next ? `<div class="setup-go"><button type="button" class="btn primary" data-push="${next.kind}">${next.label}</button><p class="note">${next.hint}</p></div>` : '';
  return `<section class="card setup" id="setupCard" aria-label="初めの設定"><h2>初めの設定（必ず）</h2>
    <p class="note">課題が届いたときに、スマホにお知らせが表示されるようにします。終わると、このカードは表示されなくなります。</p>
    ${go}<details class="steps-d"${next ? '' : ' open'}><summary>やり方と、今の状態を確認する</summary><ol class="steps">${step1}${step2}</ol></details>
    <p class="row">${next?.kind === 'guide' ? '' : '<button type="button" class="btn sm" data-sguide>絵で確認する（1分）</button>'}<a class="note" href="starter-a4.html" target="_blank" rel="noopener">紙1枚の説明</a></p></section>`;
}

function homeHtml() {
  const sent = !!todayReport();
  const ret = daysTo(S.me.return_date);
  const next = S.deadlines.find((d) => daysTo(d.due_on) >= 0);
  const st = streak();
  const done = S.tasks.filter((t) => t.status === '確認済み').length;
  const cur = currentTask();
  const pct = S.tasks.length ? Math.round((done / S.tasks.length) * 100) : 0;
  const recCount = S.records.length + S.photos.length;
  const repCard = `<section class="card rep${sent ? '' : ' pin'}" id="repCard" aria-label="本日の活動報告"></section>`; const boxCard = '<div id="repBox"></div>';
  const talk = homeTalk();
  return `
  ${borderkunSays(esc(talk.text), { mood: talk.mood, size: 76 })}
  <div id="draftNote"></div>
  ${setupHtml()}
  ${assignHtml()}
  ${alertsHtml()}
  ${expenseNote()}
  ${boxCard}<div id="recBox"></div>
  ${sent ? '' : repCard}
  ${weekHtml()}
  <section class="hero" aria-label="今取り組む調査課題">
    <p class="hero-k">今取り組む調査課題</p>
    ${cur ? `<p class="hero-t">${esc(cur.kind)}${cur.target ? `<span>（${esc(cur.target)}）</span>` : ''}</p><p class="hero-s">${esc(cur.client_name || topicOf(cur))}</p>
      <div class="bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      <p class="hero-p">課題 ${done}／${S.tasks.length} 確認済み・${pct}%</p>` : `<p class="hero-t">${S.tasks.length ? 'すべての課題が確認済みです' : '課題は準備中です'}</p>`}
    <button type="button" class="hero-go" data-go="tasks" aria-label="課題を開く">›</button>
  </section>
  <section class="card quickhome" aria-label="すぐ記録する"><h2>すぐ記録する</h2>
    <div class="quick3 sm">
      <button type="button" class="qbtn" data-quick="photo">${icon('camera', 'qic')}<b>写真</b></button>
      ${canRecord() ? `<button type="button" class="qbtn" data-quick="rec">${icon('mic', 'qic')}<b>録音</b></button>` : ''}
      <button type="button" class="qbtn" data-quick="memo">${icon('pen', 'qic')}<b>メモ</b></button>
    </div>${expenseEntry()}</section>
  <section class="card stats" aria-label="数字で見る">
    <div class="stats4">
      <div><p class="sv">${ret == null ? '—' : ret >= 0 ? `${ret}<small>日</small>` : '<small>帰国済み</small>'}</p><p class="sl">帰国まで</p></div>
      <div><p class="sv">${next ? `${daysTo(next.due_on)}<small>日</small>` : '—'}</p><p class="sl">${next ? esc(next.title) : '次の提出期限'}</p></div>
      <div><p class="sv">${st.n}<small>日</small></p><p class="sl">続けて報告</p></div>
      <div><p class="sv">${recCount}<small>件</small></p><p class="sl">追加した記録</p></div>
    </div>
    <ol class="days" aria-label="直近7日の報告">${st.week.map((w) => `<li class="${w.done ? 'on' : ''}${w.today ? ' now' : ''}"><span class="dot">${w.done ? '✓' : ''}</span><span class="wd">${w.today ? '今日' : w.wd}</span></li>`).join('')}</ol>
  </section>
  ${sent ? repCard : ''}
  ${noticesHtml()}`;
}

function tasksTabHtml() {
  const done = S.tasks.filter((t) => t.status === '確認済み').length;
  const pct = S.tasks.length ? (done / S.tasks.length) * 100 : 0;
  return `<h1 class="pt">調査課題</h1>
  ${S.tasks.length ? `<section class="card ringcard">${ring(pct, '確認済み')}
    <ul class="legend"><li><i class="lg-ok"></i>確認済み<b>${done}</b></li><li><i class="lg-cur"></i>取り組み中<b>${S.tasks.filter((t) => t.is_current).length}</b></li><li><i class="lg-lock"></i>この先<b>${S.tasks.filter((t) => t.status === '未開放').length}</b></li></ul></section>` : ''}
  ${tasksHtml() || '<section class="card"><p class="note">調査課題は運営が準備しています。</p></section>'}`;
}

function recordTabHtml() {
  return `<h1 class="pt">記録する</h1>
  <div id="recBox"></div>
  ${borderkunSays('どの課題の記録かだけ選んでね。写真・録音・メモの仕分けは、ボクがやるよ。', { size: 70 })}
  <p class="kind-hint" data-hint="record">記録は<b>気づくたびに何回でも</b>。1件ずつが調査課題の材料になります。その日のまとめは、ホームの「本日の活動報告」で1日1回送ります。</p>
  ${introSeen() ? '' : introHtml()}
  <section class="card" id="recCard" aria-label="記録する"></section>
  ${expenseEntry()}
  ${surveyListHtml(S.surveys)}
  ${recordsHistory()}`;
}

function planTabHtml() {
  const upcoming = S.deadlines.filter((d) => daysTo(d.due_on) >= 0);
  const ret = daysTo(S.me.return_date);
  return `<h1 class="pt">予定</h1>
  <section class="card">
    <h2>帰国と提出期限</h2>
    <ul class="tl-list">
      ${upcoming.map((d) => `<li><span class="tl-dot amber"></span><div><b>${esc(d.title)}</b><span class="note">${esc(jdate(d.due_on))}</span></div><span class="pill">あと${daysTo(d.due_on)}日</span></li>`).join('')}
      ${S.me.return_date ? `<li><span class="tl-dot blue"></span><div><b>帰国</b><span class="note">${esc(jdate(S.me.return_date))}</span></div><span class="pill">${ret >= 0 ? `あと${ret}日` : '帰国済み'}</span></li>` : ''}
      ${!upcoming.length && !S.me.return_date ? '<li><p class="note">帰国日と提出期限は運営が登録します。</p></li>' : ''}
    </ul>
    ${S.tasks.length ? `<p class="note">次の提出期限までに終える調査課題：残り <b>${S.tasks.filter((t) => t.status !== '確認済み').length}</b>件${currentTask() ? `（今：${esc(currentTask().kind)}）` : ''}</p>` : ''}
  </section>
  <section class="card">
    <h2>出張申請</h2>
    ${S.trips.length ? `<ul class="plain">${S.trips.slice(0, 6).map((t) => `<li><span class="tag ${t.status === '承認' ? 'ok' : t.status === '差し戻し' ? 'ng' : ''}">${esc(say(t.status))}</span><b>${esc(t.destination)}</b> <span class="note">${esc(jdate(t.trip_date))}${t.trip_date_end && t.trip_date_end !== t.trip_date ? `〜${esc(jdate(t.trip_date_end))}` : ''}</span></li>`).join('')}</ul>` : '<p class="note">朝の報告で行きたい場所を話すと、出張申請書の下書きができます。</p>'}
    <button type="button" class="btn sm" data-form="trip">出張申請書を開く</button>
  </section>
  <section class="card">
    <h2>担当企業</h2>
    ${S.projects.length ? `<ul class="plain">${S.projects.map((p) => `<li><b>${esc(p.client_name)}</b>${p.product_name ? `（${esc(p.product_name)}）` : ''}<br><span class="note">${esc([p.country, p.city].filter(Boolean).join('・'))}</span></li>`).join('')}</ul>` : '<p class="note">担当企業は運営が登録します。</p>'}
  </section>
  ${pastReports()}`;
}

// 文字の大きさ（端末ごと）
const FS_KEY = 'crossborder-font';
const fontSize = () => { try { return localStorage.getItem(FS_KEY) || ''; } catch { return ''; } };
const applyFont = () => { document.documentElement.dataset.fontsize = fontSize(); };
applyFont();
// 企業からのお知らせ（v26）：ホームのいちばん下。企業の案内は「PR」、運営（自社）のお知らせは「運営」と出す（v29）
function noticesHtml() {
  if (!S.notices.length) return '';
  return `<section class="card notices" aria-label="企業からのお知らせ"><h2>お知らせ</h2><p class="note">企業の案内には「PR」、運営からは「運営」と表示されます</p><style>${NOTICE_CSS}</style>
    <div class="nt-row">${S.notices.map((n) => noticeCard(n)).join('')}</div></section>`;
}
const PII_RE = /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+?\d[\d\s().-]{8,}\d)/;
// 振り返り：画面に打ちかけの文があればそれを使う（保存前でも書き出せる）
const readRefl = () => Object.fromEntries(REFL.map(([k]) => [k, ($('#rf_' + k)?.value ?? S.refl?.[k] ?? '').trim()]));
document.addEventListener('input', (e) => { const k = e.target.dataset?.rf; if (!k) return; const c = $(`[data-cnt="${k}"]`); if (c) c.textContent = `${e.target.value.length}/${e.target.maxLength}`; });

// アカウント：わたしの活動・振り返り・書き出し・通知の状態・ログアウト
function meTabHtml() {
  if (!S.act && !S.actLoading) { S.actLoading = true; api.activity().then(([a, l, r]) => { S.act = a || {}; S.alog = l; S.refl = r; }).catch((err) => { S.act = {}; toast('活動のまとめを読み込めませんでした：' + say(err.message)); }).finally(() => { S.actLoading = false; if (S.tab === 'me') viewHome(); }); }
  const pushLbl = { on: 'オン（この端末）', off: 'オフ', denied: '「許可しない」になっています', unsupported: 'このブラウザでは使えません', unknown: '確認しています' }[S.push] || 'オフ';
  const TZ = [['Asia/Bangkok', 'タイ（バンコク）'], ['Asia/Ho_Chi_Minh', 'ベトナム'], ['Asia/Kolkata', 'インド'], ['Asia/Tokyo', '日本']];
  return `<h1 class="pt">アカウント</h1>
  <section class="card"><h2>${esc(S.me.display_name || '')}</h2><p class="note">ログイン番号 ${esc(S.me.login_no || '')}</p>
    <p class="note">通知：${esc(pushLbl)}　<button type="button" class="link" data-sguide>初めの設定を見る</button></p>
    <p><button type="button" class="btn sm" data-mylogout>ログアウト</button></p></section>
  <section class="card set" aria-label="設定"><h2>設定</h2>
    <label class="f" for="stNick">アプリでの呼ばれ方（ニックネーム・20文字まで）</label><input id="stNick" maxlength="20" value="${esc(S.me.nickname || '')}" placeholder="${esc(S.me.display_name || '')}（空なら名前のまま）">
    <label class="f" for="stTz">いる国の時間帯（毎日の報告の「今日」に使います）</label><select id="stTz">${TZ.map(([v, l]) => `<option value="${v}"${(S.me.timezone || 'Asia/Bangkok') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <div class="row"><button type="button" class="btn primary sm" data-setsave>保存する</button><span class="msg" id="setMsg" role="status"></span></div>
    <p class="f">文字の大きさ（この端末だけ）</p><div class="seg" role="radiogroup" aria-label="文字の大きさ">${[['', '標準'], ['l', '大きい'], ['xl', 'とても大きい']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${fontSize() === v}" class="${fontSize() === v ? 'on' : ''}" data-fs="${v}">${l}</button>`).join('')}</div>
    <p class="note">画面の言葉（英語）は準備中です。</p></section>
  <details class="card offhelp"><summary>電波が無いときの使い方</summary>${offHelp()}</details>
  <section class="card set" aria-label="パスワードを変更する"><h2>パスワードを変更する</h2>
    <label class="f" for="pwCur">今のパスワード</label><input id="pwCur" type="password" autocomplete="current-password">
    <label class="f" for="pwNew">新しいパスワード（8文字以上）</label><input id="pwNew" type="password" minlength="8" autocomplete="new-password">
    <label class="f" for="pwNew2">新しいパスワード（もう一度）</label><input id="pwNew2" type="password" minlength="8" autocomplete="new-password">
    <div class="row"><button type="button" class="btn sm" data-pwsave>パスワードを変更する</button><span class="msg" id="pwMsg" role="status"></span></div>
    <p class="note">忘れたときは、留学アプリのチャットで、運営に初期化を頼んでください。</p></section>
  ${activityHtml(S.act, S.alog, S.refl)}`;
}

function learnTabHtml() {
  const cs = countries();
  const mats = S.materials.filter((m) => !m.country || cs.includes(m.country) || !cs.length);
  const countryOpts = (cs.length ? cs : ['']).map((c) => `<option value="${esc(c)}">${esc(c || '（国の指定なし）')}</option>`).join('');
  const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  return `<h1 class="pt">学ぶ</h1>
  <section class="card sgcard"><h2>初めの設定（ホーム画面に追加・通知）</h2><p class="note">渡航前に必ず。運営からの課題のお知らせを受け取るための設定です。</p>
    <button type="button" class="btn sm" data-sguide>絵で確認する</button> <a class="note" href="starter-a4.html" target="_blank" rel="noopener">紙1枚の説明</a></section>
  <section class="card">
   <h2>前提知識の学習キット</h2>
   <p class="note">渡航の前に読んでください。読んだら、下の「要点を提出する」から、分かったことを話すか書いて提出します。これが最初の調査課題です。</p>
   ${mats.map((m) => `<details class="mat"><summary><span class="mt">${esc(m.title)}${m.source ? `<small>出典：${esc(m.source)}</small>` : ''}</span></summary>
     ${m.summary ? `<p><b>運営の要点：</b>${esc(m.summary)}</p>` : ''}
     ${m.url ? `<p><a href="${esc(m.url)}" target="_blank" rel="noopener">公式のページを開く</a></p>` : ''}
   </details>`).join('') || '<p class="note">学習キットは運営が準備しています。</p>'}
   <details class="mat"><summary>調査の記録の決まり</summary>
    <ul class="rules">
     <li>情報は「定量・事実・意見・不明・矛盾」に分けて書きます。</li>
     <li>確からしさを「A（確認した）・B（ほぼ確か）・C（未確認）」で付けます。</li>
     <li>「思った」ことは仮説として書き、確認するための問いを添えます。</li>
     <li>AIの回答は出典にしません。確認できたものだけを「事実」とします。</li>
     <li>取材相手は属性で書きます（例：30代女性・会社員）。氏名・電話番号・メールアドレスは書きません。</li>
    </ul>
   </details>
  </section>
  <section class="card">
   <h2>要点を提出する</h2>
   <form id="fSub">
    ${cs.length > 1 ? `<label class="f" for="sCountry">国</label><select id="sCountry">${countryOpts}</select>` : `<input type="hidden" id="sCountry" value="${esc(cs[0] || '')}">`}
    <label class="f" for="sBody">分かったこと（話して入力するか、書いてください）</label>
    <textarea id="sBody" rows="6" maxlength="8000" placeholder="例：人口は約7000万人（ジェトロ・事実・A）。日本食の店が増えている（意見・C。確認する問い：店の数は何年で何倍か）"></textarea>
    <div class="row" style="margin-top:10px">
     ${speech ? `<button type="button" class="btn rec" id="sMic" aria-pressed="false">${icon('mic')}話して入力する</button>` : '<span class="note">この端末では音声入力が使えません。書いて提出してください。</span>'}
     <button class="btn primary">提出する</button>
    </div>
    <p class="msg" id="sMsg" role="status"></p>
   </form>
  </section>
  <section class="card">
   <h2>提出したもの</h2>
   ${S.subs.length ? `<ul class="plain">${S.subs.map((s) => `<li><span class="tag ${s.status === '確認済み' ? 'ok' : s.status === '差し戻し' ? 'ng' : ''}">${esc(say(s.status))}</span>${esc(jdate(s.created_at.slice(0, 10)))}・${esc(s.country || '国の指定なし')}${s.masked ? '<br><span class="note">連絡先らしい文字は自動で伏せました。</span>' : ''}<br>${esc(s.body.length > 140 ? s.body.slice(0, 140) + '…' : s.body)}</li>`).join('')}</ul>` : '<p class="note">まだ提出していません。</p>'}
  </section>
  ${formsHtml()}`;
}

function navHtml() {
  const badge = { home: !todayReport() || expenseAlert() || openAssigns().some((a) => !a.seen_at || (asDays(a) < 0 && !(a.rec_count > 0))), tasks: S.tasks.some((t) => t.is_current && t.status === '差し戻し'), plan: S.trips.some((t) => t.status === '差し戻し'), learn: S.subs.some((s) => s.status === '差し戻し') };
  return `<nav class="tabbar" aria-label="画面の切り替え">${TABS.map(([k, label, ic]) => k === 'record'
    ? `<button type="button" class="tab fab${S.tab === k ? ' on' : ''}" data-tab="${k}" aria-current="${S.tab === k ? 'page' : 'false'}"><span class="fab-in">${icon(ic)}</span><span class="tab-l">${label}</span></button>`
    : `<button type="button" class="tab${S.tab === k ? ' on' : ''}" data-tab="${k}" aria-current="${S.tab === k ? 'page' : 'false'}">${icon(ic)}<span class="tab-l">${label}</span>${badge[k] ? '<i class="badge" aria-label="お知らせあり"></i>' : ''}</button>`).join('')}</nav>`;
}

function viewHome() {
  setHeader();
  if (!S.tab) S.tab = 'home';
  const name = S.me.nickname || S.me.display_name || S.me.login_no;
  const tripCard = '<section class="card trip" id="tripCard" aria-label="出張申請書" hidden></section>';
  const body = { home: homeHtml, tasks: tasksTabHtml, record: recordTabHtml, plan: planTabHtml, learn: learnTabHtml, me: meTabHtml, exp: expenseHtml }[S.tab] || homeHtml;
  $('#main').innerHTML = `
  ${S.tab === 'home' ? `<header class="hello"><div><p class="hi">${esc(greet())}、${esc(name)}さん</p><p class="date">${esc(new Intl.DateTimeFormat('ja-JP', { timeZone: S.me.timezone || 'Asia/Bangkok', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date()))}</p></div><span class="avatar" aria-hidden="true">${esc(name.slice(-1))}</span></header>` : ''}
  ${tripCard}
  ${body()}`;
  let nav = $('#tabbar'); if (!nav) { nav = document.createElement('div'); nav.id = 'tabbar'; document.body.appendChild(nav); }
  nav.innerHTML = navHtml();

  renderTrip();
  $('#tripCard').addEventListener('click', onTrip);
  if (S.tab === 'home' && !S.seenSent && openAssigns().some((a) => !a.seen_at)) { S.seenSent = true; api.markSeen().catch(() => { /* 次に開いたとき */ }); }
  wireRep();
  if ($('#draftNote')) loadDraft(draftKey()).then((d) => { const el = $('#draftNote'); if (!el || !d || !draftHasContent(d)) return; el.innerHTML = `<section class="card draftnote" role="status"><p><b>送っていない記録の下書きがあります</b>（${esc(new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d.saved_at || Date.now())))}）</p><button type="button" class="btn sm primary" data-go="record">開いて送る</button></section>`; });
  if (!S.mainWired) {
    S.mainWired = true;
    for (const ev of ['change', 'submit']) $('#main').addEventListener(ev, (e) => { if (S.tab === 'exp') onExpense(e); });
    $('#main').addEventListener('click', async (e) => {
      if (S.tab === 'exp' && e.target.closest('[data-ex],[data-exk]')) { onExpense(e); return; }
      const f = e.target.closest('[data-form="trip"]'); const r = e.target.closest('[data-retrip]'); const g = e.target.closest('[data-go]');
      if (f) { openTrip({}, null, false); renderTrip(); $('#tripCard').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      if (r) { const t = S.trips.find((x) => x.id === r.dataset.retrip); openTrip({ ...t }, t.id, false); renderTrip(); $('#tripCard').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      if (g) { S.tab = g.dataset.go; viewHome(); window.scrollTo(0, 0); }
      const q = e.target.closest('[data-quick]');
      if (q) {
        S.tab = 'record'; viewHome(); window.scrollTo(0, 0);
        if (q.dataset.quick === 'photo') $('#rPhoto')?.click();
        else if (q.dataset.quick === 'memo') $('#rText')?.focus();
        else $('#recCard [data-rc="rec"]')?.click();
        return;
      }
      const ag = e.target.closest('[data-asgo]');
      if (ag) { S.forceTask = ag.dataset.asgo; S.tab = 'record'; viewHome(); window.scrollTo(0, 0); return; }
      const rg = e.target.closest('[data-recgo]'); if (rg) { S.forceTask = ''; S.recTask = rg.dataset.recgo; S.tab = 'record'; viewHome(); window.scrollTo(0, 0); return; }
      if (e.target.closest('[data-asstop]')) { S.forceTask = ''; viewHome(); return; }
      if (e.target.closest('[data-sguide]')) { openSetupGuide(); return; }
      if (e.target.closest('[data-mylogout]')) { $('#logout').click(); return; }
      const nc = e.target.closest('[data-ntclick]'); if (nc) { api.clickNotice(nc.dataset.ntclick); return; }
      const fs = e.target.closest("button[data-fs]");
      if (fs) { try { localStorage.setItem(FS_KEY, fs.dataset.fs); } catch { /* そのまま */ } applyFont(); viewHome(); return; }
      if (e.target.closest('[data-setsave]')) {
        const nick = $('#stNick').value.trim(), tz = $('#stTz').value;
        if (PII_RE.test(nick)) { $('#setMsg').textContent = 'メールアドレスや電話番号は入力しないでください。'; return; }
        try { const r = await api.saveSettings(nick, tz); Object.assign(S.me, { nickname: r.nickname ?? nick, timezone: r.timezone ?? tz }); setHeader(); $('#setMsg').textContent = '保存しました。'; } catch (err) { $('#setMsg').textContent = '保存できませんでした：' + say(err.message); }
        return;
      }
      const pws = e.target.closest('[data-pwsave]');
      if (pws) {
        const cur = $('#pwCur').value, a = $('#pwNew').value, b = $('#pwNew2').value; const msg = $('#pwMsg');
        if (!cur) { msg.textContent = '今のパスワードを入力してください。'; return; }
        if (a.length < 8) { msg.textContent = '新しいパスワードは8文字以上にしてください。'; return; }
        if (a !== b) { msg.textContent = '新しいパスワードが2回で違います。'; return; }
        if (a === cur) { msg.textContent = '今と同じパスワードは使えません。'; return; }
        pws.disabled = true;
        try { await api.changePassword(cur, a); ['#pwCur', '#pwNew', '#pwNew2'].forEach((x) => { $(x).value = ''; }); msg.textContent = DEMO ? 'デモなので変更していません（本番では変わります）。' : 'パスワードを変更しました。'; } catch (err) { msg.textContent = say(err.message); }
        pws.disabled = false; return;
      }
      const rfs = e.target.closest('[data-rfsave]');
      if (rfs) {
        const v = Object.fromEntries(REFL.map(([k]) => [k, ($('#rf_' + k)?.value || '').trim()]));
        if (Object.values(v).some(willMask)) { $('#rfMsg').textContent = 'メールアドレスか電話番号のようなものが入っています。外してください。'; return; }
        rfs.disabled = true;
        try { await api.saveReflection(v); S.refl = { ...(S.refl || {}), ...v }; $('#rfMsg').textContent = '保存しました。'; } catch (err) { $('#rfMsg').textContent = '保存できませんでした：' + say(err.message); }
        rfs.disabled = false; return;
      }
      if (e.target.closest('[data-myai]')) { try { await navigator.clipboard.writeText(aiMarkdown(S.act || {}, S.alog, readRefl(), S.me.display_name || '')); toast('AIに渡す文をコピーしました。使っている AI に貼り付けてください。'); } catch { toast('コピーできませんでした。「ファイルで保存」を使ってください。'); } return; }
      if (e.target.closest('[data-mymd]')) {
        const blob = new Blob([aiMarkdown(S.act || {}, S.alog, readRefl(), S.me.display_name || '')], { type: 'text/markdown' });
        const a2 = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `活動記録_${addDays(0)}.md` }); a2.click(); setTimeout(() => URL.revokeObjectURL(a2.href), 2000); return;
      }
      if (e.target.closest('[data-myprint]')) { if (!openPortfolio(S.act || {}, S.alog, readRefl(), S.me.display_name || '')) toast('新しいタブを開けませんでした。ポップアップの設定を確認してください。'); return; }
      if (e.target.closest('[data-mycopy]')) { const t = esText(S.act || {}, readRefl()); try { await navigator.clipboard.writeText(t); toast('エントリーシートに貼る文をコピーしました。'); } catch { toast('コピーできませんでした。'); } return; }
      const svt = e.target.closest('[data-svtake]');
      if (svt) {
        const sv = S.surveys.find((x) => x.id === svt.dataset.svtake); if (!sv) return;
        openSurveyTake(sv, { demo: DEMO, asked: respList, submit: async (ans, resp, place) => { await api.submitSurvey(sv.id, ans, resp, place); await api.load(); viewHome(); toast('聞き取り票の回答を送りました。'); } });
        return;
      }
      const ps = e.target.closest('[data-push]');
      if (ps) { onPush(ps.dataset.push, ps); return; }
      if (e.target.closest('[data-intro="ok"]')) { S.introSeen = true; try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* 保存できない環境 */ } $('#introCard')?.remove(); }
    });
    document.addEventListener('click', (e) => {
      const t = e.target.closest('#tabbar [data-tab]'); if (!t) return;
      if (S.rep.cap || S.rc.cap) { toast('録音中です。止めてから切り替えてください。'); return; }
      S.tab = t.dataset.tab; viewHome(); window.scrollTo(0, 0);
    });
  }
  wireRecBox(); wireRecord();
  $('#taskCard')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-task]'); if (!b) return;
    b.disabled = true;
    try { await api.submitTask(b.dataset.task); await api.load(); viewHome(); celebrate({ title: '課題を提出しました', text: 'おつかれさま！運営さんが確認したら、次の課題が開くよ。' }); }
    catch (err) { const m = $('#taskMsg'); m.textContent = '提出できませんでした：' + say(err.message); m.className = 'msg err'; b.disabled = false; }
  });
  $('#fSub')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = $('#sBody').value.trim(); const msg = $('#sMsg');
    if (!body) { msg.textContent = '内容を話すか書いてください。'; msg.className = 'msg err'; return; }
    try { await api.submit($('#sCountry').value, body); await api.load(); viewHome(); celebrate({ title: '要点を提出しました', text: 'ばっちり！運営さんが確認したら、次の調査課題が開くよ。' }); }
    catch (err) { msg.textContent = '提出できませんでした：' + say(err.message); msg.className = 'msg err'; }
  });
  const mic = $('#sMic'); const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (mic && speech) {
    let rec = null;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new speech(); rec.lang = 'ja-JP'; rec.continuous = true; rec.interimResults = false;
      const ta = $('#sBody');
      rec.onresult = (ev) => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) ta.value += (ta.value && !/\s$/.test(ta.value) ? '。' : '') + ev.results[i][0].transcript; };
      rec.onend = () => { rec = null; mic.setAttribute('aria-pressed', 'false'); mic.innerHTML = `${icon('mic')}話して入力する`; };
      rec.onerror = (ev) => { $('#sMsg').textContent = ev.error === 'not-allowed' ? 'マイクの使用が許可されていません。端末の設定をご確認ください。' : '音声入力が止まりました。'; };
      rec.start(); mic.setAttribute('aria-pressed', 'true'); mic.textContent = '止める';
    });
  }
}

// 通知から開いたとき：#tasks は課題、#report は本日の活動報告へ（アプリを開いたままでも動く）
const hashTab = () => (location.hash === '#tasks' && !openAssigns().length ? 'tasks' : 'home');
const toReport = () => { if (location.hash === '#report') $('#repCard')?.scrollIntoView({ block: 'start' }); };
window.addEventListener('hashchange', () => { if (!S.me || S.retry || !/^#(tasks|report)$/.test(location.hash) || S.rep.mode !== 'idle') return; S.tab = hashTab(); viewHome(); toReport(); });

async function route(quiet = false) {
  const u = S.user;
  if (!u) { viewLogin(); return; }
  if (u.user_metadata?.must_change_password) { viewSetPassword(); return; }
  try { await within(api.load(), 30000); S.offline = false; await openBox(); await openRecs(); rememberMe(); if (!S.tab) S.tab = hashTab(); viewHome(); toReport(); refreshPush(); keepShell(); flushBox(); flushRecs(); flushExpenses(); }
  catch (err) { if (!err.stopped) { viewRetry(err, quiet); return; } await api.signOut(); S.user = null; viewLogin(say(err.message)); }   // ログアウトさせるのは、使えないアカウントのときだけ
}

// 読み込めなかったとき：ログインはそのままにして、もう一度読む。電波が戻ったら自動で読む
function viewRetry(err, quiet = false) {
  const net = isNetErr(err); S.retry = true; if (quiet && $('#bRetry')) { renderReport(); return; }   // 自動でやり直したときは、書いている途中の画面を動かさない
  S.me = null; S.offline = false; setHeader(); $('#tabbar')?.remove();
  $('#main').innerHTML = `<section class="card login"><div class="bk-hero">${borderkun({ size: 132, mood: 'think' })}</div>
   <h1>${net ? '電波が弱いみたいです' : '読み込めませんでした'}</h1>
   <p role="status">${net ? '電波のよい所で、もう一度読み込んでください。電波が戻ると、自動で読み込みます。' : `少し待ってから、もう一度読み込んでください。直らないときは、運営にご連絡ください。（${esc(say(err.message))}）`}</p>
   <p class="note">ログインはそのままです。書きかけの記録も、このスマホに残っています。<span id="canRep" hidden><b>本日の活動報告と調査の記録は、今でも入力できます。</b></span></p>
   <button type="button" class="btn primary wide" id="bRetry">もう一度読み込む</button>${net ? '' : '<button type="button" class="btn sm" id="bRelogin">ログインし直す</button>'}</section>`;
  $('#bRelogin')?.addEventListener('click', async () => { await api.signOut().catch(() => {}); S.user = null; viewLogin(); });
  $('#bRetry').addEventListener('click', () => boot()); if (net && !DEMO) offlineReport();
}
// 電波がとても弱いと、返事が来ないまま待ち続ける。時間を切って「電波が弱い」にする
const within = (p, ms) => { let t; return Promise.race([p, new Promise((_, ng) => { t = setTimeout(() => ng(new Error(NET_MSG)), ms); })]).finally(() => clearTimeout(t)); };
// 端末に残っているログインの、だれか（通信しないで見る）
const storedUid = () => { try { return JSON.parse(localStorage.getItem('crossborder-student-auth') || 'null')?.user?.id || ''; } catch { return ''; } };
// 電波が無くても、本日の報告だけは書けるようにする（送るのは、電波が戻ってから）
async function offlineReport() {
  const m = await loadMe(); const uid = S.user?.id || storedUid(); if (!S.retry || !m?.me || !uid || m.uid !== uid || $('#repCard')) return;
  S.me = m.me; S.offline = true; S.reports = m.days.map((d) => ({ report_date: d, body: '' })); S.projects = m.rec?.projects || []; S.tasks = m.rec?.tasks || []; await openBox(); await openRecs();
  $('#main').insertAdjacentHTML('beforeend', '<div id="repBox"></div><section class="card rep pin" id="repCard" aria-label="本日の活動報告"></section><div id="recBox"></div>' + (S.projects.length ? '<section class="card" aria-label="調査の記録"><h2>調査の記録</h2><div id="recCard"></div></section>' : '')); wireRep(); wireRecBox(); wireRecord(); const c = $('#canRep'); if (c) c.hidden = false;
}
function wireRep() {
  if (!$('#repCard')) return; renderReport();
  for (const id of ['#repCard', '#repBox']) $(id)?.addEventListener('click', onRep);
  $('#repCard').addEventListener('input', (e) => { if (e.target.id === 'repText' && S.rep.mode !== 'edit') { S.rep.text = e.target.value; keepTyping(); } });
}
// 開けたときの画面のファイルを、通知の部品（sw.js）に覚えさせる。電波が無くても、アプリが開くようにする（半日に1回）
function keepShell() {
  if (DEMO || !('serviceWorker' in navigator)) return;
  const page = location.origin + location.pathname; const urls = [...new Set([page, ...performance.getEntriesByType('resource').map((e) => e.name)])].filter((u) => { const x = new URL(u); return x.origin === location.origin || x.host === 'cdn.jsdelivr.net'; }).map((u) => u.split('#')[0]);
  navigator.serviceWorker.register('sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage({ t: 'keep', page, urls })).catch(() => {});
}
let booting = false;
async function boot(quiet = false) {
  if (booting || S.rep.cap || S.rc.cap) return; booting = true; quiet = quiet === true; const b = quiet ? null : $('#bRetry'); if (b) { b.disabled = true; b.textContent = '読み込んでいます…'; }
  try {
    if (!DEMO) {
      // ログインの期限が切れていて、更新の通信に失敗したときは session が空で返る。ログイン画面に戻さない（ログインの情報は端末に残っている）
      const { data, error } = await within(S.sb.auth.getSession(), 9000); if (!data?.session && isNetErr(error)) throw new Error(NET_MSG);
      S.user = data.session?.user || null;
    }
    S.retry = false; await route(quiet);
  } catch (err) { viewRetry(err, quiet); } finally { booting = false; }
}

if (DEMO) { const b = document.createElement('p'); b.className = 'demobar'; b.textContent = 'デモ版：見本のデータだけで動きます。本番のデータには触れません（ログイン番号 2400001・パスワードは何でも可）。'; document.querySelector('.bar').after(b); }
$('#acct').addEventListener('click', () => { if (!S.me || S.retry) return; S.tab = 'me'; S.act = null; viewHome(); window.scrollTo(0, 0); });
$('#logout').addEventListener('click', async () => { S.act = null; S.refl = null; resetExpenses(); S.rep.cap?.cancel(); S.rc.cap?.cancel(); clearMe(); resetRep(); resetRecord(); const left = S.box.length, leftR = S.recs.length; S.box = []; S.boxLost = false; for (const x of S.recs) freeThumb(x.id); S.recs = []; S.recGo.clear(); S.recLoaded = false; S.recLost = false; S.svResp = []; await pushOffOnLogout(); await api.signOut(); S.user = null; viewLogin(); if (left || leftR) toast('まだ届いていない報告か記録が、このスマホに残っています。同じ番号でログインすると送れます。'); });

(async () => {
  if (!DEMO) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    // 社内ツールとログインを分ける（同じ端末でも混ざらないように、保存の名前を変える）
    S.sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { storageKey: 'crossborder-student-auth', persistSession: true, detectSessionInUrl: false } });
  }
  // 電波が戻ったら：開けていなければ読み直し、開けていれば残っている報告を送る。「戻った」の合図が来ない端末もあるので、ときどき自分でも試す
  const again = () => { if (document.hidden) return; if (S.retry) { if (['idle', 'text', 'review'].includes(S.rep.mode) && document.activeElement?.id !== 'repText' && !S.rc.cap && !S.rc.busy && !draftHasContent(S.rc) && !document.activeElement?.closest?.('#recCard,#recBox')) boot(true); } else { flushBox(); flushRecs(); flushExpenses(); } };
  window.addEventListener('online', again); document.addEventListener('visibilitychange', again); setInterval(() => { if (navigator.onLine && (S.retry || S.box.some((x) => !x.hold) || S.recs.some((x) => canSend(x, Date.now())))) again(); }, 45000);
  await boot();
  // 電波が戻ったら、送っていない下書きがあることを知らせる
  window.addEventListener('online', async () => { if (!S.me) return; const d = await loadDraft(draftKey()); if (d && draftHasContent(d)) toast('つながりました。送っていない記録があります。「記録する」から送れます。'); });
})();
