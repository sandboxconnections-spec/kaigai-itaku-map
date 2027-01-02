// 棚で見つけた輸入者（app/importer_found.js）：node supabase/checks/importer_found_check.mjs
// 会社名・店名・番号はすべて架空
import assert from 'node:assert/strict';
import { regKey, regText, groups, toImporter, foundHtml, seenOf, officialLink } from '../../app/importer_found.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const O = (o) => ({ id: 'o' + Math.random().toString(36).slice(2), importer_name: 'Mihon Foods (Thailand) Co., Ltd.', importer_country: 'タイ', importer_address: '', country: 'タイ', city: 'バンコク', store: '見本スーパー1号店', product_name: '見本の米菓', brand: '', manufacturer_name: '見本製菓株式会社', captured_at: '2027-02-10T03:00:00Z', importer_id: null, status: '自動分類', review_status: '未確認', reg: '', ...o });
const IMP = [{ id: 'i1', name: 'MIHON FOODS (THAILAND) CO.,LTD', country: 'タイ', region: 'ASEAN' }, { id: 'i2', name: 'Kasoku Trading Limited', country: 'タイ', region: 'ASEAN' }, { id: 'i3', name: 'Mihon Foods', country: 'ベトナム', region: 'ASEAN' }];

t('番号：タイの13けたは、前の8けた（県・輸入の区分・許可の番号）が会社の印になる。間の線や空白があってもよい', () => {
  assert.equal(regKey('10-3-04556-5-0001', 'タイ'), 'TH10304556'); assert.equal(regKey('1030455650092', 'タイ'), 'TH10304556'); assert.equal(regKey('อย. 10-3-04556-5-0001', 'タイ'), 'TH10304556');
  assert.equal(regKey('10-1-04556-5-0001', 'タイ'), '', '3けた目が1・2は国内の製造所なので、輸入者の印にしない');
});
t('番号：インドは14けた。けた数が違うもの・ベトナム・空は使わない', () => { assert.equal(regKey('10012022000123', 'インド'), 'IN10012022000123'); assert.equal(regKey('1001202200012', 'インド'), ''); assert.equal(regKey('10-3-04556-5-0001', 'ベトナム'), ''); assert.equal(regKey('', 'タイ'), ''); assert.equal(regText('1030455650001', 'タイ'), '10-3-04556-5-0001'); });
t('まとめる：会社名の書き方（大文字・Co., Ltd.・空白）が違っても1社。店・商品・写真の数と、最後に見た日を数える', () => {
  const g = groups([O({}), O({ importer_name: 'MIHON FOODS (THAILAND)  CO.,LTD.', store: '見本スーパー2号店', product_name: '見本の味噌', captured_at: '2027-02-12T03:00:00Z' }), O({ store: '見本スーパー1号店' })], [], []);
  assert.equal(g.length, 1); assert.equal(g[0].n, 3); assert.equal(g[0].stores.length, 2); assert.equal(g[0].products.length, 2); assert.equal(g[0].last, '2027-02-12'); assert.equal(g[0].state, 'new'); assert.equal(g[0].name, 'Mihon Foods (Thailand) Co., Ltd.');
});
t('まとめる：名前の書き方がまるで違っても（タイ語と英語）、番号が同じなら1社', () => {
  const g = groups([O({ reg: '10-3-04556-5-0001' }), O({ importer_name: 'บริษัท มิฮอน ฟู้ดส์ จำกัด', reg: '1030455650092', store: 'B店' })], [], []);
  assert.equal(g.length, 1); assert.equal(g[0].names.length, 2); assert.deepEqual(g[0].regs, ['10-3-04556-5-0001', '10-3-04556-5-0092']);
});
t('まとめる：同じ名前でも、国が違えば別の会社として出す', () => { assert.equal(groups([O({}), O({ importer_country: 'ベトナム', country: 'ベトナム' })], [], []).length, 2); });
t('外す：名前が無い・差し戻した記録・対象外・作った会社と同じ名前', () => { assert.equal(groups([O({ importer_name: ' ' }), O({ review_status: '差し戻し' }), O({ status: '対象外' }), O({ importer_name: '見本製菓株式会社' })], [], []).length, 0); });
t('名簿：同じ名前が同じ国にあれば「名簿にある」。つないでいない写真の数も出す', () => { const g = groups([O({}), O({ importer_id: 'i1' })], IMP, [])[0]; assert.equal(g.state, 'listed'); assert.equal(g.hit.id, 'i1'); assert.equal(g.open.length, 1); });
t('名簿：よく似た名前は、同じ会社かを人に聞く。別の国の同じ名前は候補に出さない', () => { const g = groups([O({ importer_name: 'Kasoku Tradings Ltd' })], IMP, [])[0]; assert.equal(g.state, 'near'); assert.deepEqual(g.near.map((x) => x.id), ['i2']); assert.equal(groups([O({ importer_name: 'Mihon Foods', importer_country: 'タイ' })], [IMP[2]], [])[0].state, 'new'); });
t('対象外にした会社は、次に写真が増えても「確かめる待ち」に戻らない', () => { const g = groups([O({}), O({ store: 'B店' })], [], [{ key: 'タイ|mihonfoodsthailand' }])[0]; assert.equal(g.state, 'skip'); });
t('並び：棚にある店の数が多い順 → 商品の数 → 新しい順', () => { const g = groups([O({ importer_name: 'Aoba Co', store: '1' }), O({ importer_name: 'Botan Co', store: '1' }), O({ importer_name: 'Botan Co', store: '2' })], [], []); assert.deepEqual(g.map((x) => x.name), ['Botan Co', 'Aoba Co']); });
t('日本の会社の名前が輸入者の欄にあるときは、読み違いかもしれないと知らせる', () => { assert.ok(groups([O({ importer_name: '株式会社見本商事' })], [], [])[0].warn.includes('日本の会社')); assert.equal(groups([O({})], [], [])[0].warn, ''); });
t('名簿に入れる行：元は「店頭のラベル」。品目は棚の商品から。関心の中身は、聞くまで空のまま', () => {
  const g = groups([O({ product_name: '見本の味噌', reg: '10-3-04556-5-0001', importer_address: 'Bangkok 10110' }), O({ product_name: '見本の醤油', store: 'B' }), O({ product_name: 'せんべい', store: 'B' })], [], [])[0]; const r = toImporter(g, IMP);
  assert.equal(r.origin, 'ラベル'); assert.equal(r.country, 'タイ'); assert.equal(r.region, 'ASEAN'); assert.equal(r.interests[0], '調味料・食用油・ドレッシング・スパイス'); assert.ok(r.interests.includes('菓子類')); assert.equal(r.detail, ''); assert.equal(r.address, 'Bangkok 10110'); assert.deepEqual(r.reg_nos, ['10-3-04556-5-0001']); assert.match(r.source, /店頭のラベル（2店・3品/); assert.equal(r.name_norm, 'mihonfoodsthailand');
});
t('インポーターのカードに出す1行：棚で見た店・商品・最後の日', () => { assert.equal(seenOf([O({ importer_id: 'i1' }), O({ importer_id: 'i1', store: 'B', product_name: '味噌' }), O({ importer_id: 'i2' })]).get('i1').text, '棚で確認：2店・2品（最後 2027-02-10）'); });
t('確かめる先：タイは番号で食品局、インドは FoSCoS。会社名で検索する入口も出す', () => { const g = groups([O({ reg: '10-3-04556-5-0001' })], [], [])[0]; const h = foundHtml([g], { view: 'wait', can: true, open: g.key }); assert.match(h, /oryor\.com/); assert.ok(officialLink('インド').includes('foscos.fssai.gov.in')); assert.match(h, /google\.com\/search/); });
t('画面：記号は文字で出る。見るだけの人には、決めるボタンを出さない。写真がまだのときは、次にすることを出す', () => {
  const g = groups([O({ importer_name: '<img src=x> Trading', store: '<b>x' })], [], []); const h = foundHtml(g, { view: 'wait', can: true }); assert.ok(!h.includes('<img') && !h.includes('<b>x')); assert.match(h, /名簿に入れる/); assert.ok(!foundHtml(g, { view: 'wait', can: false }).includes('名簿に入れる')); assert.match(foundHtml([], { view: 'wait', can: true }), /ラベルの裏/);
});
console.log(`${n}本すべて通った`);
