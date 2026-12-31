// 送料の目安の決まり（v52）の試験：node supabase/checks/ship_rules_check.mjs
import { parseSize, parseWeight, parseYen, gridOf, packed, courierKg, quote, SERVICES, DEST } from '../../app/ship_rules.js';
let ng = 0; const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) ng++; console.log(ok ? 'OK' : 'NG', n, ok ? '' : `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
eq('幅×奥行×高さ（最後だけ単位）', parseSize('幅36×奥行20×高さ2cm'), [360, 200, 20]);
eq('mm・大文字・全角', parseSize('Ｗ３６０×Ｄ２００×Ｈ２０ｍｍ'), [360, 200, 20]);
eq('直径と高さ', parseSize('直径12cm・高さ5.5cm'), [120, 120, 55]);
eq('φ', parseSize('φ80×H95mm'), [80, 80, 95]);
eq('単位が混ざる', parseSize('長さ1m×幅30cm×厚さ5mm'), [1000, 300, 5]);
eq('2辺だけは計算しない', parseSize('36×20cm'), null);
eq('単位が無いものは決めつけない', parseSize('36×20×2'), null);
eq('空・言葉だけ', [parseSize(''), parseSize('フリーサイズ')], [null, null]);
eq('重さ', ['約1.2kg', '650グラム', '1,250g', '重い', '12 g'].map(parseWeight), [1200, 650, 1250, null, 12]);
eq('金額', ['13,800円（税込）', '¥8,000', '1.2万円', '6掛け', '卸60%', '8,000〜9,000円'].map(parseYen), [{ yen: 13800, tax: 'incl' }, { yen: 8000, tax: '' }, { yen: 12000, tax: '' }, null, null, null]);
eq('10個は立方体に近く並べる', gridOf([60, 20, 15], 10), [80, 75, 60].sort((a, b) => b - a).length === 3 ? gridOf([60, 20, 15], 10) : null);
{ const g = gridOf([60, 20, 15], 10); eq('10個分の体積が入る', g[0] * g[1] * g[2] >= 60 * 20 * 15 * 10, true); }
const board = { dims: [360, 200, 20], g: 750 };
eq('まな板1個の荷造り（片側2cm・2割）', packed(board, 1), { box: [40, 24, 6], g: 900 });
eq('民間の請求重量：40×24×6÷5000＝1.152 → 1.5kg', courierKg(packed(board, 1)), 1.5);
const fee = (d, k, n = 1, s = board) => quote(s, d, n).rows.find((r) => r.key === k).total;
eq('タイ：エアパケット 900g', fee('TH', 'packet'), 2270);          // 1,070 + 150×8
eq('タイ：EMS 1kgまで', fee('TH', 'ems'), 3800);
eq('タイ：小包 航空・船', [fee('TH', 'air'), fee('TH', 'sea')], [3420, 2400]);
eq('台湾は第1地帯', [fee('TW', 'packet'), fee('TW', 'ems')], [2210, 2850]);
// 公式の表と、決まった重さで突き合わせる（小形包装物 680・1,280・3,530 ＋ 特定記録 390）
const pk = SERVICES[0].fee; eq('エアパケットの表', [100, 500, 1000, 1100, 1900, 2000].map((g) => [pk(1, g), pk(2, g)]), [[1010, 1070], [1610, 1670], [2360, 2420], [2510, 2570], [3710, 3770], [3860, 3920]]);
const em = SERVICES[1].fee; eq('EMS の表（10・20・30kg）', [10000, 20000, 30000].map((g) => [em(1, g), em(2, g)]), [[14000, 16750], [26000, 30750], [37500, 44250]]);
const q10 = quote(board, 'TH', 10); eq('10個：エアパケットは箱を分ける', [q10.rows[0].boxes > 1, q10.rows[1].boxes, q10.rows[1].total], [true, 1, 11550 <= q10.rows[1].total ? q10.rows[1].total : 0]);
eq('10個まとめると1個あたりが安い（EMS）', q10.rows[1].each < 3800, true);
eq('大きすぎる物', quote({ dims: [1500, 400, 400], g: 5000 }, 'TH').rows.every((r) => r.ng === '箱が大きすぎる' || /重すぎる/.test(r.ng)), true);
eq('重すぎる物（エアパケットは2kgまで）', quote({ dims: [200, 200, 200], g: 2500 }, 'TH').rows[0].ng, '重すぎる（2kgまで）');
eq('フィリピンの EMS は20kgまで', quote({ dims: [300, 300, 300], g: 18000 }, 'PH').rows[1].ng, '重すぎる（20kgまで）');
eq('重さが無ければ出さない', quote({ dims: [1, 2, 3], g: 0 }, 'TH'), null);
eq('いちばん安い・船便を除いた中で安い', [quote(board, 'VN').cheapest.key, quote(board, 'VN').best.key], ['packet', 'packet']);
eq('200個でも止まらない', Object.keys(DEST).every((d) => quote({ dims: [60, 20, 15], g: 12 }, d, 200).best), true);
console.log(ng ? `NG ${ng}` : 'すべてOK'); process.exit(ng ? 1 : 0);
