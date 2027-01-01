// メニュー表（v27・service_menu）を画面どうしで共有する
//   参加企業の「プラン」は、メニュー表の値段を初期の金額にする（契約済みの金額は変えない）
//   デモでは、この見本の配列を両方の画面が同じものとして使う（メニュー表で直すと、参加企業の画面にも出る）
//   見本の中身は supabase/v27_intel.sql の初期値と同じにしておく

// 参加企業のプラン（projects.plan の決まった値）→ メニューの記号
export const PLAN_MENU = { 海外調査: 'survey', 展示会パッケージ: 'fair', ビーガン商品づくり: 'vegan', アリババ掲載のみ: 'alibaba', その他: '' };
export const PLAN_NAMES = Object.keys(PLAN_MENU);
// メニュー表が読めないときの値段（万円・税別）
const FALLBACK = { 海外調査: 100, 展示会パッケージ: 200, ビーガン商品づくり: 500, アリババ掲載のみ: null, その他: null };

export const DEMO_MENU = [
  { id: 'survey', family: '海外調査', name: '海外調査（2×2インターン）', price_yen: 1000000, unit: '一式', min_months: null, summary: '国を1つ決め、STEP1〜5で仮説を現地で確かめる。学生が調査し、報告書と企業向けの進捗ページで納品する', items: [], crisis_hours: null, status: '販売中', sort: 10, note: '' },
  { id: 'fair', family: '展示会', name: '展示会パッケージ', price_yen: 2000000, unit: '一式', min_months: null, summary: '海外の展示会・商談会への出展を、準備から商談のあとまで支える', items: [], crisis_hours: null, status: '準備中', sort: 20, note: '海外調査とは別にかかる。サンプル・備品などの実費は別（2027-01-01 社長決定）。出展は、海外調査に参加し営業資料を作った企業の2年目から' },
  { id: 'vegan', family: '商品づくり', name: 'ビーガン商品づくり', price_yen: 5000000, unit: '一式', min_months: null, summary: 'ビーガン・健康食品向けの商品を作り、越境ECで売るところまで', items: [], crisis_hours: null, status: '販売中', sort: 30, note: '' },
  { id: 'alibaba', family: 'その他', name: 'アリババ掲載のみ', price_yen: null, unit: '一式', min_months: null, summary: 'アリババへの掲載だけを支える', items: [], crisis_hours: null, status: '販売中', sort: 40, note: '値段は見積もり' },
  { id: 'intel', family: 'インテリジェンス', name: 'インテリジェンス（年間契約）', price_yen: 300000, unit: '年額', min_months: null, summary: '海外の情勢などの情報提供。参加企業は無料。参加企業以外は年間契約で見られる', items: [{ kind: 'その他', label: '勉強会（案）', every_months: 3 }, { kind: '報告', label: '概況報告（2ページ・案）', per_year: 2 }], crisis_hours: null, status: '販売中', sort: 49, note: '中身（勉強会の回数・報告書の有無）は要確認' },
  { id: 'intel10', family: 'インテリジェンス', name: 'インテリジェンス 月10万円', price_yen: 100000, unit: '月額', min_months: 12, summary: '海外情勢とサプライチェーンのリスクを見張る（年間120万円）。2×2海外調査に参加した企業の上位メニュー', items: [{ kind: 'アドバイス', label: '松島先生のアドバイス', per_year: 1 }, { kind: '報告', label: '概況報告＋個別レポート（2ページ）', per_year: 2 }, { kind: 'ヒアリング', label: 'ヒアリング', every_months: 3 }], crisis_hours: 0, status: '停止', sort: 50, note: '対象国の数は要確認' },
  { id: 'intel30', family: 'インテリジェンス', name: 'インテリジェンス 月30万円', price_yen: 300000, unit: '月額', min_months: 12, summary: '月10万円の中身に、専門家の社内講演会と有事対応（月100時間まで）を足す（年間360万円）', items: [{ kind: 'アドバイス', label: '松島先生のアドバイス', per_year: 1 }, { kind: '講演会', label: '連携パートナー（専門家）の社内講演会', per_year: 1, cost_yen: 250000 }, { kind: '報告', label: '概況報告＋個別レポート（5ページ）', per_year: 2 }, { kind: 'ヒアリング', label: 'ヒアリング', every_months: 3 }], crisis_hours: 100, status: '停止', sort: 51, note: '講演会の原価は20〜30万円。有事対応＝仕入先の視察・当該国と周辺国の調査渡航・大使館などへの連絡・代わりの手立ての提案。時間の上限と原価・対象国の数は要確認' },
  { id: 'intel50', family: 'インテリジェンス', name: 'インテリジェンス 月50万円', price_yen: 500000, unit: '月額', min_months: 12, summary: '松島先生のアドバイスを年3回、ヒアリングを2か月ごと、企業の視察ミッションの企画と海外視察のアテンド、有事対応（月300時間まで）（年間600万円）', items: [{ kind: 'アドバイス', label: '松島先生のアドバイス', per_year: 3 }, { kind: '講演会', label: '連携パートナー（専門家）の社内講演会', per_year: 1, cost_yen: 250000 }, { kind: '報告', label: '概況報告＋個別レポート（5ページ）', per_year: 2 }, { kind: 'ヒアリング', label: 'ヒアリング', every_months: 2 }, { kind: '視察ミッション', label: '企業の視察ミッションの企画＋海外視察のアテンド', per_year: 1 }], crisis_hours: 300, status: '停止', sort: 52, note: '講演会の原価は20〜30万円。渡航費などの実費は別に請求。時間の上限と原価・対象国の数は要確認' },
  { id: 'notice', family: 'お知らせ', name: '企業からのお知らせ（年間契約）', price_yen: 300000, unit: '年額', min_months: null, summary: '学生アプリに採用・イベント・企業の紹介を載せる。参加企業以外が対象で、1年間・同じ時期に30社まで（参加企業は参加している年度だけ無料）', items: [], crisis_hours: null, status: '販売中', sort: 60, note: '契約書は法務が作って締結してから公開' },
];

// プランの値段（万円・税別）。見積もり・メニューなしは null
export function planPriceMan(menu, plan) {
  const id = PLAN_MENU[plan]; if (!id) return null;
  const m = (menu || []).find((x) => x.id === id);
  if (!m) return FALLBACK[plan] ?? null;
  return m.price_yen == null ? null : Math.round(m.price_yen / 10000);
}
export const planLabel = (menu, plan) => { const v = planPriceMan(menu, plan); return PLAN_MENU[plan] ? `${plan}（${v == null ? '見積もり' : `${v}万円`}）` : plan; };

let cache = null;
// メニュー表を読む（デモは見本。本番は service_menu。v27 が無ければ空 → 予備の値段を使う）
export async function loadMenu(ctx, force = false) {
  if (ctx.demo) return DEMO_MENU;
  if (cache && !force) return cache;
  const { data, error } = await ctx.sb.from('service_menu').select('*').order('sort');
  if (error) return []; cache = data; return cache;   // 失敗した空の表は覚えない（次に開いたときに読み直す）
}
export function setMenuCache(list) { cache = list; }
