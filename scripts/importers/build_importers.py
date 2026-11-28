# 海外インポーター（ジェトロ食品輸出商談会などの「参加バイヤー一覧」から作成）→ supabase/importers_seed.sql, dev-data/importers.json
# 使い方：python3 scripts/importers/build_importers.py
import json, pathlib, re, hashlib

ROOT = pathlib.Path(__file__).resolve().parents[2]

S = {  # 出典
 'FX27': ('ジェトロ食品輸出商談会 at FOODEX JAPAN 2027 参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afb/buyerlist_foodex2027.pdf'),
 'TK26': ('2026年度 ジェトロ食品輸出商談会（東京）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afb/buyerlisttokyo26re2.pdf'),
 'SM26': ('ジェトロ食品輸出商談会 at SMTS 2026 参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afb/SMTS2026/buyerlist1.pdf'),
 'FX26': ('ジェトロ食品輸出商談会 at FOODEX JAPAN 2026 参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afb/buyerprofile1030.pdf'),
 'SM25': ('ジェトロ食品輸出商談会 at SMTS 2025 参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afb/SMTS2025/buyerlist.pdf'),
}

# 都市：緯度, 経度, 国, 地域
C = {
 'ニューヨーク': (40.71, -74.01, '米国', '北米'), 'レッドウッドシティー': (37.49, -122.24, '米国', '北米'),
 'サンパウロ': (-23.55, -46.63, 'ブラジル', '中南米'), 'サンティアゴ': (-33.45, -70.67, 'チリ', '中南米'), 'ボゴタ': (4.71, -74.07, 'コロンビア', '中南米'),
 'パナマ': (8.98, -79.52, 'パナマ', '中南米'), 'ブエノスアイレス': (-34.60, -58.38, 'アルゼンチン', '中南米'), 'キト': (-0.18, -78.47, 'エクアドル', '中南米'),
 'ヌエボレオン': (25.69, -100.32, 'メキシコ', '中南米'), 'メキシコシティ': (19.43, -99.13, 'メキシコ', '中南米'), 'リマ': (-12.05, -77.04, 'ペルー', '中南米'),
 'シェフィールド': (53.38, -1.47, '英国', '欧州'), 'ロンドン': (51.51, -0.13, '英国', '欧州'), 'ブダペスト': (47.50, 19.04, 'ハンガリー', '欧州'),
 'ポルヴォー': (60.39, 25.66, 'フィンランド', '欧州'), 'プラハ': (50.08, 14.44, 'チェコ', '欧州'), 'ブカレスト': (44.43, 26.10, 'ルーマニア', '欧州'),
 'ソフィア': (42.70, 23.32, 'ブルガリア', '欧州'), 'メンドリシオ': (45.87, 8.98, 'スイス', '欧州'), 'ミュンヘンシュタイン': (47.52, 7.62, 'スイス', '欧州'),
 'ギプスコア': (43.32, -1.98, 'スペイン', '欧州'), 'パリ': (48.86, 2.35, 'フランス', '欧州'), 'キーウ': (50.45, 30.52, 'ウクライナ', '欧州'),
 'ブレンビー': (55.66, 12.40, 'デンマーク', '欧州'), 'ローマ': (41.90, 12.50, 'イタリア', '欧州'), 'キンローイ': (51.17, 5.75, 'ベルギー', '欧州'),
 'グレーヴェンブローホ': (51.09, 6.59, 'ドイツ', '欧州'), 'イスタンブール': (41.01, 28.98, 'トルコ', '欧州'),
 'タシケント': (41.30, 69.24, 'ウズベキスタン', '中央アジア'),
 '北京': (39.90, 116.41, '中国', '東アジア'), '大連': (38.91, 121.61, '中国', '東アジア'), '瀋陽': (41.81, 123.43, '中国', '東アジア'),
 '上海': (31.23, 121.47, '中国', '東アジア'), 'ソウル': (37.57, 126.98, '韓国', '東アジア'),
 'バンコク': (13.75, 100.50, 'タイ', 'ASEAN'), 'ジャカルタ': (-6.21, 106.85, 'インドネシア', 'ASEAN'), 'スラバヤ': (-7.25, 112.75, 'インドネシア', 'ASEAN'),
 'シンガポール': (1.35, 103.82, 'シンガポール', 'ASEAN'), 'ハノイ': (21.03, 105.85, 'ベトナム', 'ASEAN'), 'ホーチミン': (10.82, 106.63, 'ベトナム', 'ASEAN'),
 'プノンペン': (11.56, 104.92, 'カンボジア', 'ASEAN'), 'ケソン': (14.68, 121.04, 'フィリピン', 'ASEAN'), 'パラニャケ': (14.48, 121.02, 'フィリピン', 'ASEAN'),
 'セランゴール': (3.07, 101.52, 'マレーシア', 'ASEAN'),
 'ダッカ': (23.81, 90.41, 'バングラデシュ', '南アジア'), 'ムンバイ': (19.08, 72.88, 'インド', '南アジア'), 'コッテ': (6.89, 79.90, 'スリランカ', '南アジア'),
 'シドニー': (-33.87, 151.21, 'オーストラリア', 'オセアニア'), 'メルボルン': (-37.81, 144.96, 'オーストラリア', 'オセアニア'),
 'ドバイ': (25.20, 55.27, 'UAE', '中東・アフリカ'), 'リヤド': (24.71, 46.68, 'サウジアラビア', '中東・アフリカ'),
 'ロッシュ・ハアイン': (32.10, 34.96, 'イスラエル', '中東・アフリカ'), 'カサブランカ': (33.57, -7.59, 'モロッコ', '中東・アフリカ'),
 'アディスアベバ': (9.03, 38.74, 'エチオピア', '中東・アフリカ'),
}

# 都市｜企業名｜業種｜関心品目（1位,2位,3位）｜具体品目｜URL｜出典
R = '''
ニューヨーク|FOOD MAISON|商社・卸売業|調味料,冷凍食品,菓子類|味噌・酢・醤油、デザート・惣菜|https://food-maison.com/|FX27
サンパウロ|Shiki Food Service|商社・卸売業,食品加工業|健康食品,菓子類,米・雑穀・麺類|塩味スナック、インスタント飯・麺|https://www.shiki.com.br|FX27
サンティアゴ|COMARSA SPA|商社・卸売業|調味料,飲料,レトルト食品|醤油・ソース、茶系・炭酸水|http://www.comarsa.cl|FX27
ボゴタ|Grupo Zona K|商社・卸売業,小売業,食品加工業,外食|魚介類,精肉,米・雑穀・麺類||https://zonak.com.co/|FX27
パナマ|CM FOOD CO|商社・卸売業,外食|酒類,調味料,冷凍食品|ワイン・日本酒、醤油・みりん・ポン酢、寿司用マグロ・サーモン|https://www.cmfoodco.com/|FX27
シェフィールド|SushiSushi Limited|商社・卸売業,小売業,EC|調味料,酒類,米・雑穀・麺類|醤油・味噌・だし、日本酒・焼酎、日本米・そば|https://www.sushisushi.co.uk|FX27,FX26
ブダペスト|Dynamit Kft|商社・卸売業|菓子類,飲料,製菓・製パン材料|餅・チョコ・グミ・煎餅、お茶・ラムネ、どら焼き材料・きな粉|https://www.dynamit.hu|FX27
ポルヴォー|Agrica Ab / Porvoon Peruna|商社・卸売業|調味料,酒類,米・雑穀・麺類|醤油・酢、ノンアルコール含む|https://www.porvoonperuna.fi/yhteystiedot|FX27
タシケント|FE LLC Balton Trading (Asia)|商社・卸売業|冷凍食品,缶詰・瓶詰・粉類・乾物,米・雑穀・麺類|水産品・水産加工品|https://www.baltontrading.com/en/|FX27
北京|北京潤東誠泰貿易有限公司|商社・卸売業|酒類,飲料,米・雑穀・麺類|日本酒、果汁、米||FX27
バンコク|Daisho (Thailand) Co., Ltd.|商社・卸売業|菓子類,冷凍食品,水産加工品|スイーツ・スナック、小売・業務用・EC向け冷凍|https://daishothai.com/|FX27
ジャカルタ|PT Indosps Bogatama Sukses|商社・卸売業|冷凍食品,調味料,魚介類|ハラールうどん・ラーメン、ハラル調味料・ドレッシング、ホタテ・いくら|https://indosps.co.id/|FX27
シンガポール|Compass Group Singapore Pte Ltd|外食|缶詰・瓶詰・粉類・乾物,菓子類,健康食品|和食調理用食材|https://www.compass-group.com/en/index.html|FX27
ハノイ|AMISU SERVICES SUPPLYING COMPANY LIMITED|商社・卸売業|ベビー・マタニティ食品,製菓・製パン材料,冷凍食品|アイスクリーム・ピザ|http://amisu.com.vn/home/|FX27
ダッカ|Unimart Ltd.|小売業|米・雑穀・麺類,菓子類,飲料|コシヒカリ・うどん・ラーメン、チョコ・せんべい|https://www.unimart.online|FX27
シドニー|Fino Foods Pty Ltd|商社・卸売業|米・雑穀・麺類,調味料,精肉|コシヒカリ米、味噌、牛肉|https://www.finofoods.com.au|FX27
ドバイ|BIDFOOD MIDDLE EAST|商社・卸売業,外食|米・雑穀・麺類,水産加工品,調味料|カニ風味かまぼこ・ホタテ・いくら|https://www.bidfoodme.com/|FX27
イスタンブール|Bonservis|商社・卸売業,小売業|缶詰・瓶詰・粉類・乾物,米・雑穀・麺類,冷凍食品|ソース類・醤油、ラーメン麺・抹茶、水産物・マッシュルーム|https://www.bonservis.com/|FX27
サンパウロ|TRADBRAS IMPORTAÇÃO E EXPORTAÇÃO LTDA (JFC BRASIL)|商社・卸売業|冷凍食品,菓子類,調味料||https://jfctradbras.com.br/|TK26
ブエノスアイレス|TOA SHOJI SRL|商社・卸売業|調味料,酒類,飲料||https://toashoji.com.ar/|TK26
キト|Datu Gourmet|商社・卸売業,小売業,外食|魚介類,缶詰・瓶詰・粉類・乾物,菓子類||https://www.datugourmet.com|TK26
ヌエボレオン|TOTS GLOBAL (GMG TOTS SA DE CV)|商社・卸売業,食品加工業|飲料,冷凍食品,米・雑穀・麺類||https://www.totsglobal.com|TK26
ロンドン|Longdan Ltd|商社・卸売業,小売業|菓子類,飲料,米・雑穀・麺類||https://longdan.co.uk/|TK26
プラハ|HANA TRADING s.r.o. (SUSI.CZ)|商社・卸売業,小売業|米・雑穀・麺類,調味料,野菜・フルーツ||https://www.susi.cz/|TK26
ブカレスト|JAPANOS FRIENDS SA|外食|調味料,米・雑穀・麺類,缶詰・瓶詰・粉類・乾物||https://www.japanos.ro|TK26
ソフィア|LA DOSE ORGANIC LTD.|商社・卸売業,食品加工業|健康食品,製菓・製パン材料,調味料||https://ladoseorganic.com|TK26
メンドリシオ|Kitsune Trading SAGL|商社・卸売業,小売業|酒類,調味料,飲料||https://kitsunetrading.ch|TK26
ギプスコア|EUSKALASIA S.L.|商社・卸売業,小売業,外食|調味料,米・雑穀・麺類,飲料||https://www.euskalasia.com|TK26
大連|桐澤商貿(大連)有限公司|商社・卸売業|調味料,飲料,冷凍食品,酒類|||TK26,FX26,SM25
ムンバイ|Land Craft Retail Pvt Ltd (Food Square)|商社・卸売業,小売業,外食|菓子類,飲料,魚介類||https://foodsquare.co.in/|TK26
ジャカルタ|PT Sumber Mutu Utama (Djarum Group)|商社・卸売業,小売業,外食|菓子類,飲料,調味料||https://sumbermutu.com/|TK26
コッテ|Doopatha Foods (Pvt) Ltd|商社・卸売業,外食|飲料,レトルト食品,米・雑穀・麺類||https://www.doopathafoods.com|TK26
ホーチミン|LOTUS FOOD GROUP JSC|商社・卸売業,小売業,食品加工業,外食|飲料,パン・シリアル・ジャム・はちみつ,米・雑穀・麺類||https://www.lotusgroup.com.vn|TK26
ロッシュ・ハアイン|worldwidewonders Ltd|商社・卸売業|菓子類,飲料,酒類||https://www.worldwidewonders.co.il/|TK26
リヤド|WASL WAY TRADING CO.|商社・卸売業,小売業|調味料,冷凍食品,菓子類||http://www.waslway.com/|TK26
レッドウッドシティー|Hell Ya Foods, LLC|商社・卸売業|米・雑穀・麺類,菓子類|麺類|https://www.hellyafoods.com/|SM26
サンパウロ|COMERCIAL MARUKAI LTDA.|商社・卸売業,小売業,食品加工業,外食|製菓・製パン材料,調味料||https://www.marukai.com.br/|SM26
メキシコシティ|KUME IMPORTACIONES, SA DE CV|商社・卸売業|缶詰・瓶詰・粉類・乾物,米・雑穀・麺類,飲料||https://www.kume.com.mx/|SM26
ロンドン|Japan Food Express UK & Germany|商社・卸売業,小売業,食品加工業,外食|米・雑穀・麺類,冷凍食品,酒類||http://www.japanfoodexpress.com/|SM26
パリ|FOODEX SAS|商社・卸売業|魚介類,調味料,水産加工品,菓子類,飲料||https://www.foodex-group.eu/|SM26,SM25
キーウ|FOZZY COMMERCE|商社・卸売業,小売業,食品加工業,外食|米・雑穀・麺類,菓子類,酒類||https://www.fozzy.ua/|SM26
ブレンビー|Janax A/S|商社・卸売業,小売業|飲料,調味料,菓子類||https://janax.eu/|SM26
瀋陽|遼寧豫信商貿有限公司|商社・卸売業|冷凍食品,冷蔵食品,菓子類|||SM26
ソウル|GS Retail|商社・卸売業,小売業|菓子類,製菓・製パン材料,飲料||https://www.gsretail.com/|SM26
バンコク|FOOD PROJECT (SIAM) CO., LTD.|商社・卸売業,小売業,外食|菓子類,水産加工品,米・雑穀・麺類||https://www.foodproject.co.th/th/landing|SM26
プノンペン|THAI HUOT TRADING CO.,LTD|商社・卸売業,小売業|缶詰・瓶詰・粉類・乾物,パン・シリアル・ジャム・はちみつ,米・雑穀・麺類||https://www.thaihuot.com/|SM26
ムンバイ|Bombay Gourmet Market (BGMS Retail Pvt. Ltd.)|商社・卸売業,小売業|菓子類,米・雑穀・麺類,調味料||https://www.bombaygourmetmarket.com/|SM26
ムンバイ|Tajir Private Limited|商社・卸売業,食品加工業,外食|調味料,菓子類,野菜・フルーツ||https://www.tajir.com/|SM26
ケソン|DOUGH & GROCER CORP|商社・卸売業,小売業,食品加工業,外食|肉加工品,水産加工品,野菜・フルーツ||https://www.doughandgrocer.com/|SM26
シドニー|DH Promise Pty Ltd|商社・卸売業,EC|製菓・製パン材料,飲料,冷凍食品||https://www.dhpromise.com.au/|SM26
シドニー|HBC Trading|商社・卸売業|缶詰・瓶詰・粉類・乾物,調味料,米・雑穀・麺類||https://hbctrading.com.au/|SM26
ドバイ|1004 Gourmet|商社・卸売業,小売業,食品加工業,外食|製菓・製パン材料,健康食品,野菜・フルーツ||https://www.1004gourmet.com/|SM26
カサブランカ|ACHIBEST FOOD|商社・卸売業,小売業,外食|缶詰・瓶詰・粉類・乾物,調味料,米・雑穀・麺類|||SM26
サンパウロ|MAC / TOKYO FOODS|商社・卸売業,小売業,外食|菓子類,米・雑穀・麺類,魚介類||https://tokyofoods.com.br|FX26
メキシコシティ|HANSEATIK SA DE CV|商社・卸売業,小売業,外食|調味料,米・雑穀・麺類,水産加工品|長期保存のソース・ドレッシング、日本米・小売用乾麺|https://www.hanseatik.com|FX26
リマ|FUKU TRADING COMPANY|商社・卸売業,小売業|菓子類,調味料,酒類||https://www.fuku.pe|FX26
ロンドン|Japan Centre Group Ltd|商社・卸売業,小売業,外食|調味料,飲料,菓子類||https://www.japancentre.com/en|FX26
ローマ|Nipponia srl|商社・卸売業|米・雑穀・麺類,水産加工品,菓子類||https://www.nipponia.it|FX26
ミュンヘンシュタイン|The Asia Company S.A|商社・卸売業|調味料,飲料,酒類||https://theasiacompany.ch/|FX26
ダッカ|NOOR TRADE HOUSE|商社・卸売業|魚介類,調味料,菓子類||https://www.noortradebd.com/|FX26
ジャカルタ|CV. LIBRA FOOD SERVICE|商社・卸売業,小売業,外食|菓子類,レトルト食品,調味料||https://www.libra-food.com/id/|FX26
セランゴール|Daisho Food (M) Sdn Bhd|商社・卸売業,小売業,外食|冷凍食品,酒類,水産加工品,調味料,缶詰・瓶詰・粉類・乾物,菓子類|和牛・シーフード・Ready to Eat|https://shojikiya.com.my/|FX26,SM25
パラニャケ|Hightower Inc|商社・卸売業,小売業,外食|冷凍食品,菓子類,調味料||https://www.hightower.com.ph/|FX26
ホーチミン|Gourmet Distribution Co.,LTD (Annam Gourmet Market)|小売業|健康食品,菓子類,魚介類||https://shop.annam-gourmet.com/|FX26
メルボルン|Lam Brothers Pty Ltd|商社・卸売業|飲料,菓子類,米・雑穀・麺類||https://www.lambrothers.com.au/|FX26
シドニー|NIPPON FOOD SUPPLIES|商社・卸売業|菓子類,冷凍食品,調味料||https://www.nipponfoodsupplies.com.au/|FX26
ドバイ|GOLDEN GRAINS FOODSTUFF Trading LLC Food Service|商社・卸売業,小売業|調味料,魚介類,製菓・製パン材料||https://www.ggft.ae/|FX26
イスタンブール|Bimak Gıda Maddeleri İç ve Dış Ticaret A.Ş.|商社・卸売業,外食|水産加工品,米・雑穀・麺類,魚介類|||FX26
アディスアベバ|Ethiopian Airlines|外食,航空会社|精肉,酒類,菓子類||https://www.ethiopianairlines.com/|FX26
パリ|HANGARI ACE OPERA|商社・卸売業,小売業|冷凍食品,冷蔵食品,菓子類||https://aceopera.com/|SM25
キンローイ|Kanpai|商社・卸売業|酒類,調味料||https://www.kanpai.eu/index-en.asp|SM25
プラハ|Tako Foods s.r.o.|商社・卸売業|菓子類,米・雑穀・麺類,野菜・フルーツ||https://www.takofoods.cz/en/|SM25
グレーヴェンブローホ|Kim's Asia Import - Export GmbH|商社・卸売業,小売業,外食|菓子類,レトルト食品,調味料||https://www.kimsasia.de/|SM25
上海|上海施狄貿易有限公司（City Super Shanghai）|小売業|菓子類,調味料,酒類|||SM25
バンコク|PRAIRIE MARKETING LIMITED|商社・卸売業|菓子類,米・雑穀・麺類,調味料||https://www.prairiem.com|SM25
プノンペン|Chip Mong Retail Co., Ltd|商社・卸売業,小売業,食品加工業,外食|菓子類,酒類,飲料||https://www.chipmong.com/en/chip-mong-retail/|SM25
スラバヤ|PT Yobo Food Indonesia|商社・卸売業,食品加工業|菓子類,魚介類,飲料|||SM25
'''

out = []
for line in R.strip().splitlines():
    city, name, types, ints, detail, url, srcs = line.split('|')
    lat, lng, country, region = C[city]
    ints = [('調味料・食用油・ドレッシング・スパイス' if x == '調味料' else x) for x in ints.split(',')]
    src = [S[k] for k in srcs.split(',')]
    iid = 'i_' + hashlib.md5(name.lower().encode()).hexdigest()[:10]
    out.append(dict(id=iid, name=name, country=country, city=city, region=region, lat=lat, lng=lng, category='食品・飲料',
                    buyer_types=types.split(','), interests=ints, detail=detail, url=url if url.startswith('http') else '',
                    source='、'.join(s[0] for s in src), source_url=src[0][1]))
ids = [o['id'] for o in out]; assert len(ids) == len(set(ids)), 'duplicate'

(ROOT / 'dev-data').mkdir(exist_ok=True)
(ROOT / 'dev-data/importers.json').write_text(json.dumps(dict(asOf='2026-11-28', importers=out), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

def q(v):
    if v is None: return 'null'
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, list): return "array[" + ",".join(q(x) for x in v) + "]::text[]" if v else "'{}'::text[]"
    return "'" + str(v).replace("'", "''") + "'"
cols = ['id', 'name', 'country', 'city', 'region', 'lat', 'lng', 'category', 'buyer_types', 'interests', 'detail', 'url', 'source', 'source_url']
sql = ('-- 海外インポーター（ジェトロ食品輸出商談会の参加バイヤー一覧、2026-11-28）。importers_schema のあとに実行\n'
       'insert into public.importers (' + ','.join(cols) + ", origin) values\n" +
       ',\n'.join('(' + ','.join(q(o[c]) for c in cols) + ",'ジェトロ')" for o in out) +
       '\non conflict (id) do update set ' + ','.join(f'{c}=excluded.{c}' for c in cols[1:]) + ', updated_at=now();\n')
(ROOT / 'supabase/importers_seed.sql').write_text(sql, encoding='utf-8')
import collections
print(len(out), 'importers;', collections.Counter(o['region'] for o in out).most_common())
