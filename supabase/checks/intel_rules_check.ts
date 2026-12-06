// インテリジェンスの計算（app/intel_rules.js）の確かめ：deno test supabase/checks/intel_rules_check.ts
// 外部の取り込みなしで比べる（ネットにつながらない環境でも動く）
const assertEquals = (a: unknown, b: unknown) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`違う\n 実際：${x}\n 期待：${y}`); };
import { addMonths, oneYear, schedule, progress, crisisUsage, expenses, expenseCsv, revenue, reportPeriod, reportDraft, annualYen, itemTimes, pagesOf } from "../../app/intel_rules.js";

const ITEMS30 = [
  { kind: "アドバイス", label: "松島先生のアドバイス", per_year: 1 },
  { kind: "講演会", label: "社内講演会", per_year: 1, cost_yen: 250000 },
  { kind: "報告", label: "概況報告＋個別レポート（5ページ）", per_year: 2 },
  { kind: "ヒアリング", label: "ヒアリング", every_months: 3 },
];
const C = { id: "ic1", starts_on: "2027-01-31", ends_on: "2028-01-30", crisis_cap_hours: 100, crisis_cap_mode: "月ごと", countries: ["タイ"], watch_items: "ゆず果汁の容器" };

Deno.test("月を足す：月末はその月の末日にそろえる・1年は開始日の前日まで", () => {
  assertEquals(addMonths("2027-01-31", 1), "2027-02-28");
  assertEquals(addMonths("2028-01-31", 1), "2028-02-29");
  assertEquals(addMonths("2027-11-15", 3), "2028-02-15");
  assertEquals(oneYear("2027-04-01"), "2028-03-31");
  assertEquals(oneYear("2028-02-29"), "2029-02-27");
});

Deno.test("納品の予定：月30万円は 1+1+2+4=8件・期限の順・1年の中", () => {
  const s = schedule({ starts_on: "2027-04-01" }, { items: ITEMS30 });
  assertEquals(s.length, 8);
  assertEquals(s.map((x) => `${x.due_on} ${x.kind}`), [
    "2027-06-30 ヒアリング", "2027-09-30 報告", "2027-09-30 ヒアリング", "2027-12-31 ヒアリング",
    "2028-03-31 アドバイス", "2028-03-31 報告", "2028-03-31 ヒアリング", "2028-03-31 講演会",
  ]);
  assertEquals(s.find((x) => x.kind === "講演会")?.cost_yen, 250000);
  assertEquals(s.filter((x) => x.kind === "報告").map((x) => x.label), ["概況報告＋個別レポート（5ページ）（1/2）", "概況報告＋個別レポート（5ページ）（2/2）"]);
});

Deno.test("納品の予定：月50万円（アドバイス年3回・2か月ごと）は 3+1+2+6+1=13件", () => {
  const s = schedule({ starts_on: "2027-04-01" }, { items: [{ kind: "アドバイス", label: "A", per_year: 3 }, { kind: "講演会", label: "L", per_year: 1 }, { kind: "報告", label: "R", per_year: 2 }, { kind: "ヒアリング", label: "H", every_months: 2 }, { kind: "視察ミッション", label: "M", per_year: 1 }] });
  assertEquals(s.length, 13);
  assertEquals(s.filter((x) => x.kind === "アドバイス").map((x) => x.due_on), ["2027-07-31", "2027-11-30", "2028-03-31"]);
  assertEquals(s.filter((x) => x.kind === "ヒアリング").map((x) => x.due_on)[0], "2027-05-31");
});

Deno.test("進み具合：済み・期限切れ・30日以内・次", () => {
  const d = [{ id: "a", due_on: "2027-03-01", done_on: "2027-02-20" }, { id: "b", due_on: "2027-03-10", done_on: null }, { id: "c", due_on: "2027-04-05", done_on: null }, { id: "d", due_on: "2027-09-01", done_on: null }];
  const p = progress(d, "2027-03-20");
  assertEquals([p.total, p.done, p.late.length, p.soon.length, p.next?.id], [4, 1, 1, 1, "b"]);
});

Deno.test("有事対応：月ごとはその月だけ・年間は1年まとめて（上限×12）", () => {
  const logs = [{ contract_id: "ic1", worked_on: "2027-02-03", hours: 60 }, { contract_id: "ic1", worked_on: "2027-03-01", hours: 70.5 }, { contract_id: "ic1", worked_on: "2027-03-20", hours: 40 }, { contract_id: "other", worked_on: "2027-03-02", hours: 99 }];
  const m = crisisUsage(C, logs, "2027-03-25");
  assertEquals([m.mode, m.cap, m.used, m.left, m.over], ["月ごと", 100, 110.5, -10.5, true]);
  const y = crisisUsage({ ...C, crisis_cap_mode: "年間" }, logs, "2027-03-25");
  assertEquals([y.mode, y.cap, y.used, y.left, y.over], ["年間", 1200, 170.5, 1029.5, false]);
  assertEquals(m.months.length, 13);
  assertEquals(m.months.find((x) => x.ym === "2027-03")?.hours, 110.5);
  const none = crisisUsage({ ...C, crisis_cap_hours: 0 }, logs, "2027-03-25");
  assertEquals(none.over, true);   // 上限0（月10万円）で対応したら超え
});

Deno.test("実費：未請求の合計と、請求に使うCSV", () => {
  const logs = [{ contract_id: "ic1", worked_on: "2027-03-01", hours: 8, what: "渡航, 調査", expense_yen: 180000, expense_note: "航空券", billed_on: null }, { contract_id: "ic1", worked_on: "2027-02-01", hours: 2, what: "電話", expense_yen: 0 }, { contract_id: "ic1", worked_on: "2027-01-31", hours: 3, what: "x", expense_yen: 20000, billed_on: "2027-02-28" }];
  const e = expenses(logs);
  assertEquals([e.total, e.unbilled, e.unbilledRows.length], [200000, 180000, 1]);
  const csv = expenseCsv(e.unbilledRows, () => "見本食品（架空）");
  assertEquals(csv.split("\r\n")[1], '"見本食品（架空）","2027-03-01","8","渡航, 調査","180000","航空券",""');
});

Deno.test("売上・年額・回数の言葉・ページ数", () => {
  assertEquals(revenue([{ status: "契約中", monthly_yen: 300000 }, { status: "準備中", monthly_yen: 100000 }, { status: "契約中", monthly_yen: 500000 }]), { count: 2, monthly: 800000, yearly: 9600000 });
  assertEquals(annualYen({ price_yen: 300000, unit: "月額", min_months: 12 }), 3600000);
  assertEquals(annualYen({ price_yen: null, unit: "一式" }), null);
  assertEquals(itemTimes({ every_months: 3 }), "3か月ごと（年4回）");
  assertEquals(pagesOf("概況報告＋個別レポート（5ページ）（1/2）"), 5);
});

Deno.test("概況報告の下書き：期間の中の材料だけ・国ごと・有事対応の表", () => {
  const dels = [{ id: "r1", kind: "報告", label: "概況報告＋個別レポート（2ページ）（1/2）", due_on: "2027-07-30" }, { id: "r2", kind: "報告", label: "（2/2）", due_on: "2028-01-30" }, { id: "h1", kind: "ヒアリング", label: "ヒアリング（1/4）", due_on: "2027-04-30", done_on: "2027-04-20", note: "港の混雑が心配" }];
  assertEquals(reportPeriod(C, dels, dels[1]), ["2027-07-31", "2028-01-30"]);
  // deno-lint-ignore no-explicit-any
  const md = reportDraft(({
    contract: C, project: { client_name: "見本食品（架空）", country: "タイ" }, menu: { name: "インテリジェンス 月10万円" }, period: reportPeriod(C, dels, dels[0]), del: dels[0], dels,
    records: [{ country: "タイ", recorded_on: "2027-03-01", place: "店頭", findings: "減塩の棚が広がった", status: "確認済み" }, { country: "タイ", recorded_on: "2026-01-01", findings: "期間の外", status: "確認済み" }],
    overviews: [{ country: "タイ", industry: "調味料", body: "都市部で伸びている。2行目", source: "見本の統計" }],
    briefs: [{ country: "タイ", subject: "物流", text: "【概況ブリーフ】\n\n## 要点\n- 港のストが続く[1]\n\n出典\n[1] x" }],
    logs: [{ contract_id: "ic1", worked_on: "2027-05-01", hours: 4.5, what: "代わりの港を提案" }],
  }) as any);
  assertEquals(md.includes("# 見本食品（架空） 様　概況報告（2027-01-31 〜 2027-07-30）"), true);
  assertEquals(md.includes("減塩の棚が広がった"), true);
  assertEquals(md.includes("期間の外"), false);
  assertEquals(md.includes("- 業界の概況（調味料）：都市部で伸びている（出典：見本の統計）"), true);
  assertEquals(md.includes("  - 港のストが続く[1]"), true);
  assertEquals(md.includes("| 2027-05-01 | 4.5 | 代わりの港を提案 |"), true);
  assertEquals(md.includes("2027-04-20 ヒアリング（1/4）：港の混雑が心配"), true);
  assertEquals(md.includes("## 6. 個別レポート（2ページ）"), true);
});
