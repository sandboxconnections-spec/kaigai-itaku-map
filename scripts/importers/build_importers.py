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
 'SM27': ('ジェトロ食品輸出商談会 at SMTS 2027 参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afb/SMTS2027/buyerprofile_261029.pdf'),
 'KS26': ('ジェトロ食品輸出商談会 in関西（2027年3月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/osa/2026/buyerprofile.pdf'),
 'TH26': ('ジェトロ食品輸出商談会 in東海（2027年2月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/gif/buyerlist_tokai.pdf'),
 'HR26': ('ジェトロ食品輸出商談会 in広島（2026年11月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/hir/hir26buyerlist.pdf'),
 'SK26': ('日本酒海外バイヤー招へい商談会 in九州（2026年11月）バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/fuk/2026/buyerslist_sake_kyushu.pdf'),
 'SN26': ('海外酒類バイヤー招へい商談会 in 山陰（2027年3月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afg/2026sakebuyerinvitation/buyerlist_Sanin.pdf'),
 'SG26': ('日本産酒類海外バイヤー招へい商談会 in 奈良・滋賀（2026年11月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/afg/2026sakebuyerinvitation/buyerlist.pdf'),
 'BR26': ('ブラジル向け食品輸出商談会 in 仙台（2026年12月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/sen/buyerprofile_brazil_1204.pdf'),
 'TW26': ('台湾食品バイヤー招へい商談会（仙台、2026年10月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/sen/126915115738.pdf'),
 'AS26': ('海外バイヤー招聘商談会（ASEAN）久留米（2026年11月）参加バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/fuk/2026/buyers_fsj2026.pdf'),
 'IB27': ('タイ業務向け食品バイヤー招へい商談会 in茨城（2027年1月）バイヤー概要', 'https://www.jetro.go.jp/ext_images/_Events/ibr/26012728_kobe-ya.pdf'),
 'SH26': ('ジェトロ 中国（上海）引き合い情報一覧（2026年10月2日）', 'https://www.jetro.go.jp/ext_images/_Events/aff/Trade_Inquiry_List_Shanghai.pdf'),
 'CE27': ('日本産陶磁器 海外バイヤー招へい商談会（美濃焼新春見本市・佐賀、2027年1月）参加バイヤー一覧', 'https://www5.jetro.go.jp/newsletter/gif/2026/buyerlist_gif.pdf'),
 'TX26': ('バイヤー招へい型テキスタイル商談会 in神戸（2026年12月）参加予定バイヤー', 'https://www.jetro.go.jp/ext_images/_Events/kob/2026Textile/Textile_invitation26_buyer_r.pdf'),
 'CT26': ('コンテンツ オンライン商談会2026 バイヤー一覧（86社）', 'https://www.jetro.go.jp/ext_images/_Events/dnf/content_buyerlist2026.pdf'),
 'H226': ('水素・燃料電池分野 バイヤー招へい商談会 2026（大阪）バイヤー一覧', 'https://www.jetro.go.jp/ext_images/_Events/osa/2026/buyerprofile-2.pdf'),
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
 'ブエナパーク': (33.87, -117.99, '米国', '北米'), 'ボンドゥフル': (48.61, 2.38, 'フランス', '欧州'), 'ホーフトドルプ': (52.30, 4.69, 'オランダ', '欧州'),
 'タリン': (59.44, 24.75, 'エストニア', '欧州'), 'バレンシア': (39.47, -0.38, 'スペイン', '欧州'), 'マカティ': (14.55, 121.02, 'フィリピン', 'ASEAN'),
 'オークランド': (-36.85, 174.76, 'ニュージーランド', 'オセアニア'), 'クアラルンプール': (3.14, 101.69, 'マレーシア', 'ASEAN'),
 'ビルバオ': (43.26, -2.93, 'スペイン', '欧州'), 'ニーダーエースターライヒ州': (48.20, 15.63, 'オーストリア', '欧州'),
 'ブリティッシュコロンビア州': (49.28, -123.12, 'カナダ', '北米'), 'アムステルダム': (52.37, 4.90, 'オランダ', '欧州'),
 'ベトナム': (10.82, 106.63, 'ベトナム', 'ASEAN'), 'ジャカルタ北': (-6.14, 106.86, 'インドネシア', 'ASEAN'), 'マニラ首都圏': (14.60, 121.03, 'フィリピン', 'ASEAN'),
 'ニュージーランド': (-36.85, 174.76, 'ニュージーランド', 'オセアニア'), '新北': (25.01, 121.47, '台湾', '東アジア'), '台北': (25.03, 121.56, '台湾', '東アジア'),
 '桃園': (24.99, 121.30, '台湾', '東アジア'), '許昌': (34.04, 113.85, '中国', '東アジア'), 'サンフランシスコ': (37.77, -122.42, '米国', '北米'),
 'トロント': (43.65, -79.38, 'カナダ', '北米'),
 'ロサンゼルス': (34.05, -118.24, '米国', '北米'), 'カラチ': (24.86, 67.01, 'パキスタン', '南アジア'), '香港': (22.32, 114.17, '香港', '東アジア'),
 'テルアビブ': (32.09, 34.78, 'イスラエル', '中東・アフリカ'), 'ヨハネスブルグ': (-26.20, 28.05, '南アフリカ', '中東・アフリカ'),
 'マドリード': (40.42, -3.70, 'スペイン', '欧州'), 'ワルシャワ': (52.23, 21.01, 'ポーランド', '欧州'), 'ベルリン': (52.52, 13.40, 'ドイツ', '欧州'), 'ヘルシンキ': (60.17, 24.94, 'フィンランド', '欧州'), 'ミラノ': (45.46, 9.19, 'イタリア', '欧州'), 'ボローニャ': (44.49, 11.34, 'イタリア', '欧州'),
}

# 都市｜企業名｜業種｜関心品目（1位,2位,3位）｜具体品目｜URL｜出典
R = '''
ニューヨーク|FOOD MAISON|商社・卸売業|調味料,冷凍食品,菓子類|味噌・酢・醤油、デザート・惣菜|https://food-maison.com/|FX27,KS26
サンパウロ|Shiki Food Service|商社・卸売業,食品加工業|健康食品,菓子類,米・雑穀・麺類|塩味スナック、インスタント飯・麺|https://www.shiki.com.br|FX27
サンティアゴ|COMARSA SPA|商社・卸売業|調味料,飲料,レトルト食品|醤油・ソース、茶系・炭酸水|http://www.comarsa.cl|FX27,KS26
ボゴタ|Grupo Zona K|商社・卸売業,小売業,食品加工業,外食|魚介類,精肉,米・雑穀・麺類||https://zonak.com.co/|FX27,KS26
パナマ|CM FOOD CO|商社・卸売業,外食|酒類,調味料,冷凍食品|ワイン・日本酒、醤油・みりん・ポン酢、寿司用マグロ・サーモン|https://www.cmfoodco.com/|FX27
シェフィールド|SushiSushi Limited|商社・卸売業,小売業,EC|調味料,酒類,米・雑穀・麺類|醤油・味噌・だし、日本酒・焼酎、日本米・そば|https://www.sushisushi.co.uk|FX27,FX26,KS26
ブダペスト|Dynamit Kft|商社・卸売業|菓子類,飲料,製菓・製パン材料|餅・チョコ・グミ・煎餅、お茶・ラムネ、どら焼き材料・きな粉|https://www.dynamit.hu|FX27,KS26
ポルヴォー|Agrica Ab / Porvoon Peruna|商社・卸売業|調味料,酒類,米・雑穀・麺類|醤油・酢、ノンアルコール含む|https://www.porvoonperuna.fi/yhteystiedot|FX27,KS26
タシケント|FE LLC Balton Trading (Asia)|商社・卸売業|冷凍食品,缶詰・瓶詰・粉類・乾物,米・雑穀・麺類|水産品・水産加工品|https://www.baltontrading.com/en/|FX27
北京|北京潤東誠泰貿易有限公司|商社・卸売業|酒類,飲料,米・雑穀・麺類|日本酒、果汁、米||FX27
バンコク|Daisho (Thailand) Co., Ltd.|商社・卸売業|菓子類,冷凍食品,水産加工品|スイーツ・スナック、小売・業務用・EC向け冷凍|https://daishothai.com/|FX27
ジャカルタ|PT Indosps Bogatama Sukses|商社・卸売業|冷凍食品,調味料,魚介類|ハラールうどん・ラーメン、ハラル調味料・ドレッシング、ホタテ・いくら|https://indosps.co.id/|FX27
シンガポール|Compass Group Singapore Pte Ltd|外食|缶詰・瓶詰・粉類・乾物,菓子類,健康食品|和食調理用食材|https://www.compass-group.com/en/index.html|FX27
ハノイ|AMISU SERVICES SUPPLYING COMPANY LIMITED|商社・卸売業|ベビー・マタニティ食品,製菓・製パン材料,冷凍食品|アイスクリーム・ピザ|http://amisu.com.vn/home/|FX27
ダッカ|Unimart Ltd.|小売業|米・雑穀・麺類,菓子類,飲料|コシヒカリ・うどん・ラーメン、チョコ・せんべい|https://www.unimart.online|FX27,KS26
シドニー|Fino Foods Pty Ltd|商社・卸売業|米・雑穀・麺類,調味料,精肉|コシヒカリ米、味噌、牛肉|https://www.finofoods.com.au|FX27
ドバイ|BIDFOOD MIDDLE EAST|商社・卸売業,外食|米・雑穀・麺類,水産加工品,調味料|カニ風味かまぼこ・ホタテ・いくら|https://www.bidfoodme.com/|FX27,KS26
イスタンブール|Bonservis|商社・卸売業,小売業|缶詰・瓶詰・粉類・乾物,米・雑穀・麺類,冷凍食品|ソース類・醤油、ラーメン麺・抹茶、水産物・マッシュルーム|https://www.bonservis.com/|FX27,KS26
サンパウロ|TRADBRAS IMPORTAÇÃO E EXPORTAÇÃO LTDA (JFC BRASIL)|商社・卸売業|冷凍食品,菓子類,調味料||https://jfctradbras.com.br/|TK26,HR26
ブエノスアイレス|TOA SHOJI SRL|商社・卸売業|調味料,酒類,飲料||https://toashoji.com.ar/|TK26
キト|Datu Gourmet|商社・卸売業,小売業,外食|魚介類,缶詰・瓶詰・粉類・乾物,菓子類||https://www.datugourmet.com|TK26,HR26
ヌエボレオン|TOTS GLOBAL (GMG TOTS SA DE CV)|商社・卸売業,食品加工業|飲料,冷凍食品,米・雑穀・麺類||https://www.totsglobal.com|TK26,HR26
ロンドン|Longdan Ltd|商社・卸売業,小売業|菓子類,飲料,米・雑穀・麺類||https://longdan.co.uk/|TK26
プラハ|HANA TRADING s.r.o. (SUSI.CZ)|商社・卸売業,小売業|米・雑穀・麺類,調味料,野菜・フルーツ||https://www.susi.cz/|TK26,HR26
ブカレスト|JAPANOS FRIENDS SA|外食|調味料,米・雑穀・麺類,缶詰・瓶詰・粉類・乾物|コンテンツ商談会にもアニメショップ・キャラクターグッズ小売として参加|https://www.japanos.ro|TK26,CT26
ソフィア|LA DOSE ORGANIC LTD.|商社・卸売業,食品加工業|健康食品,製菓・製パン材料,調味料||https://ladoseorganic.com|TK26
メンドリシオ|Kitsune Trading SAGL|商社・卸売業,小売業|酒類,調味料,飲料||https://kitsunetrading.ch|TK26,HR26
ギプスコア|EUSKALASIA S.L.|商社・卸売業,小売業,外食|調味料,米・雑穀・麺類,飲料||https://www.euskalasia.com|TK26
大連|桐澤商貿(大連)有限公司|商社・卸売業|調味料,飲料,冷凍食品,酒類|||TK26,FX26,SM25,HR26
ムンバイ|Land Craft Retail Pvt Ltd (Food Square)|商社・卸売業,小売業,外食|菓子類,飲料,魚介類||https://foodsquare.co.in/|TK26,HR26
ジャカルタ|PT Sumber Mutu Utama (Djarum Group)|商社・卸売業,小売業,外食|菓子類,飲料,調味料||https://sumbermutu.com/|TK26
コッテ|Doopatha Foods (Pvt) Ltd|商社・卸売業,外食|飲料,レトルト食品,米・雑穀・麺類||https://www.doopathafoods.com|TK26
ホーチミン|LOTUS FOOD GROUP JSC|商社・卸売業,小売業,食品加工業,外食|飲料,パン・シリアル・ジャム・はちみつ,米・雑穀・麺類||https://www.lotusgroup.com.vn|TK26,HR26
ロッシュ・ハアイン|worldwidewonders Ltd|商社・卸売業|菓子類,飲料,酒類||https://www.worldwidewonders.co.il/|TK26
リヤド|WASL WAY TRADING CO.|商社・卸売業,小売業|調味料,冷凍食品,菓子類||http://www.waslway.com/|TK26,HR26
レッドウッドシティー|Hell Ya Foods, LLC|商社・卸売業|米・雑穀・麺類,菓子類|麺類|https://www.hellyafoods.com/|SM26
サンパウロ|COMERCIAL MARUKAI LTDA.|商社・卸売業,小売業,食品加工業,外食|製菓・製パン材料,調味料||https://www.marukai.com.br/|SM26
メキシコシティ|KUME IMPORTACIONES, SA DE CV|商社・卸売業|缶詰・瓶詰・粉類・乾物,米・雑穀・麺類,飲料||https://www.kume.com.mx/|SM26
ロンドン|Japan Food Express UK & Germany|商社・卸売業,小売業,食品加工業,外食|米・雑穀・麺類,冷凍食品,酒類||http://www.japanfoodexpress.com/|SM26,SM27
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
ジャカルタ|CV. LIBRA FOOD SERVICE|商社・卸売業,小売業,外食|菓子類,レトルト食品,調味料||https://www.libra-food.com/id/|FX26,SM27
セランゴール|Daisho Food (M) Sdn Bhd|商社・卸売業,小売業,外食|冷凍食品,酒類,水産加工品,調味料,缶詰・瓶詰・粉類・乾物,菓子類|和牛・シーフード・Ready to Eat|https://shojikiya.com.my/|FX26,SM25
パラニャケ|Hightower Inc|商社・卸売業,小売業,外食|冷凍食品,菓子類,調味料,酒類||https://www.hightower.com.ph/|FX26,SG26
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
バンコク|PRAIRIE MARKETING LIMITED|商社・卸売業|菓子類,米・雑穀・麺類,調味料||https://www.prairiem.com|SM25,SM27
プノンペン|Chip Mong Retail Co., Ltd|商社・卸売業,小売業,食品加工業,外食|菓子類,酒類,飲料||https://www.chipmong.com/en/chip-mong-retail/|SM25
スラバヤ|PT Yobo Food Indonesia|商社・卸売業,食品加工業|菓子類,魚介類,飲料|||SM25
ホーチミン|PHAN THANH AKURUHI CO. LTD.|商社・卸売業,小売業,外食|酒類|日本酒・リキュール・焼酎・ウイスキー・ジン|https://www.akuruhi.com|SN26
バンコク|Shibataya (Thailand) Co., Ltd.|商社・卸売業|酒類|日本酒・リキュール・焼酎・泡盛・ウイスキー・ジン|https://shibataya-th-web.jimdosite.com/|SN26
クアラルンプール|Spirited Sdn Bhd|商社・卸売業|酒類|日本酒・リキュール・焼酎・泡盛・ウイスキー・ジン|https://www.spirited.com.my|SN26
シンガポール|The Wine Distribution Company Pte. Ltd.|商社・卸売業,小売業,外食|酒類|日本酒・リキュール・梅酒|https://twdc.com.sg/|SN26
マニラ首都圏|Estate Wine|商社・卸売業,小売業|酒類|日本酒|https://www.estatewine.com.ph|SN26
ジャカルタ|PT Pantja Artha Niaga|商社・卸売業|酒類|日本酒・リキュール・焼酎・泡盛・ウイスキー・ジン|http://www.paniaga.com/|SN26
シドニー|Cellar Mates|商社・卸売業|酒類|日本酒・ワイン|https://cellarmates.au/|SN26
ニュージーランド|Somm Cellars Ltd|商社・卸売業,小売業|酒類|日本酒・リキュール・焼酎・ウイスキー・ジン|https://www.sommcellars.co.nz/|SN26
ベトナム|TAKAHIRO CORPORATION|商社・卸売業,外食|酒類|日本酒・ウイスキー（寿司店も運営）|https://sushihokkaidosachi.com.vn/ja/|SG26
ジャカルタ|PT Jaddi Internasional|商社・卸売業|酒類|日本酒・リキュール・焼酎|https://jaddiinternasional.com/|SG26
サンパウロ|O REI DAS OVAS COMERCIO DE PESCADOS LTDA|商社・卸売業|魚介類,精肉,調味料|ハマチ・しめさば・鰹節・ホタテ・クラゲ・海苔・鰻、和牛、マヨネーズ・わさび・米||BR26
サンパウロ|Zendai Ltda|商社・卸売業|水産加工品,米・雑穀・麺類,健康食品|干物（とろさば・ホッケ）、日本米、グルテンフリー食品||BR26
新北|京奇貿易有限公司|商社・卸売業|菓子類,冷凍食品,調味料|小売用、レンジアップ商品・スイーツ||TW26
台北|忠信國際開發事業有限公司|商社・卸売業|米・雑穀・麺類,飲料,パン・シリアル・ジャム・はちみつ|業務用・小売用||TW26
桃園|逢泰企業股份有限公司|商社・卸売業|精肉,水産加工品|業務用||TW26
ジャカルタ北|PT. Arum Nirwana Global|商社・卸売業|健康食品,調味料,菓子類,飲料|麺類・チーズ・ヨーグルト・和洋菓子・スナック・清涼飲料・コーヒー・紅茶・健康飲料|https://ang.co.id/|AS26
セランゴール|Xenka Trading (M) Sdn Bhd|商社・卸売業|魚介類,水産加工品,調味料,菓子類,飲料|明太子など冷凍水産品・寿司ネタ・麺類・乾物・カレー・味噌・醤油・柚子胡椒・だし・日本茶、ハラル認証品の拡充に関心|https://www.xenkatrading.com.my/|AS26
ホーチミン|VIET HA CHI CO., LTD (Hachi Hachi)|小売業,EC|健康食品,菓子類,調味料,飲料|低糖質プロテイン・グラノーラ・機能性オートミール・フリーズドライスープ・高たんぱく麺・ケト対応スナック|https://hachihachi.com.vn/|AS26
バンコク|KOBE-YA SHOKUHIN KOGYO Co., Ltd|商社・卸売業|冷凍食品,菓子類,酒類,米・雑穀・麺類|業務用加工品（常温・冷蔵・冷凍）、和菓子・スイーツ、日本酒・焼酎、米（2kg・5kg）。FSSC22000以上の認証||IB27
上海|ALDI（中国）投資有限公司|小売業|冷凍食品,菓子類,酒類|冷凍点心・アイス・納豆・豆腐・麺、キャンディー・ビスケット、ビール。OEM・PB生産も||SH26
上海|上海壹佰米ネットワーク科技有限公司（叮咚買菜）|小売業,EC|菓子類,冷凍食品,調味料,酒類|スナック、アイス、日本産ビール。OEM・PBも検討||SH26
上海|上海本来生活信息科技有限公司|小売業,EC|菓子類|日本国内で製造された食品、ギフト商品、キャンディー・ビスケット・チョコレート||SH26
許昌|許昌市胖東来商貿集団有限公司|小売業|調味料,酒類,冷凍食品|納豆・調味料・中華調味料・生ビール・アイス・レモンシャーベット||SH26
ブエナパーク|99 RANCH MARKET|商社・卸売業,小売業|冷凍食品,菓子類,健康食品|冷凍うどん・餃子・アイス、チップス・ビスケット、サプリメント|https://www.99ranch.com/|SM27
サンパウロ|URIZUN COMERCIAL LTDA.|商社・卸売業,小売業|菓子類,米・雑穀・麺類,飲料|米菓、うどん・素麺・ラーメン、ジュース・緑茶・缶コーヒー|https://www.urizun.com.br|SM27
ブエノスアイレス|NUEVA CASA JAPONESA / KOMETO|商社・卸売業,小売業,外食|菓子類,調味料,飲料|スナック菓子、ノンアルコール飲料|https://casajaponesa.com.ar/|SM27,TH26
サンティアゴ|Halosur|商社・卸売業|冷凍食品,冷蔵食品,魚介類|かにかま・稲荷ずし・わさび・抹茶・柚子果汁|https://halosur.cl/|SM27
ボンドゥフル|S.A.S ACE FOOD|商社・卸売業,小売業,外食|冷凍食品,菓子類,健康食品|和スイーツ・アイス・冷凍うどん、豆乳・醤油・納豆|https://www.acemartmall.com|SM27
ホーフトドルプ|Oriental Holding Europe|商社・卸売業,小売業,食品加工業|菓子類,魚介類,米・雑穀・麺類|冷凍帆立・冷凍牡蠣、米・インスタント麺|https://www.orientalwebshop.nl/en/|SM27,TH26
タリン|Falcon Japan OÜ|商社・卸売業,食品加工業,外食|調味料,酒類,製菓・製パン材料|カレー粉、梅酒・日本酒・リキュール|https://www.tokumaru.ee/|SM27,TH26
バレンシア|XOUWA|商社・卸売業|飲料,調味料,米・雑穀・麺類|日本酒・焼酎・お茶、醤油・味噌・みりん、日本米・そば・うどん|https://www.xouwa.com/|SM27,TH26
大連|大連翰哲国際貿易有限公司|商社・卸売業|菓子類,調味料,米・雑穀・麺類|クッキー・チョコ、わさび・醤油、素麺・うどん・ラーメン||SM27,TH26
ムンバイ|Istore Direct Trading Pvt Ltd (Urban Platter)|商社・卸売業,小売業,EC|調味料,菓子類|七味・ふりかけ・味噌・梅干し、酢・醤油・カレー・ゆずパウダー、米菓|https://www.urbanplatter.com|SM27,TH26
セランゴール|MAMAMI SHOPPE (M) SDN BHD|商社・卸売業|健康食品,製菓・製パン材料,缶詰・瓶詰・粉類・乾物|大豆パウダー・大豆たんぱく・プロテインスナック、低グルテン小麦粉|https://www.mamami4u.com/|SM27,TH26
マカティ|FUDFASH INC.|商社・卸売業|菓子類,飲料|チョコレート・ビスケット・クッキー、ジュース|https://www.fudfash.com|SM27
オークランド|TOKYO FOOD CO., LTD.|商社・卸売業,小売業|冷蔵食品,菓子類,調味料|寿司ネタ・魚介類の冷凍、付加価値の高い菓子|https://tokyofood.co.nz/|SM27,TH26
ドバイ|QKO FOODSTUFF TRADING LLC|商社・卸売業,小売業|菓子類,冷凍食品|チョコ・ビスケット・米菓・せんべい・あられ、冷凍麺・餃子|https://www.qkoasianmarket.com/|SM27
イスタンブール|GURI ICECEK SANAYI TICARET ANONIM SIRKETI|商社・卸売業|酒類,飲料,調味料|日本酒・焼酎、柚子ソーダ・抹茶、醤油・ぽん酢・味噌|https://guri.com.tr/|SM27,TH26
バンコク|S.K. Liquor Limited Partnership|商社・卸売業|酒類|日本酒・リキュール・焼酎|https://www.skliquor.com|SK26,SG26
クアラルンプール|Dajin Beverages Sdn Bhd|商社・卸売業,小売業,外食|酒類|日本酒・焼酎・リキュール|https://dajin.com.my/|SK26,SG26
シンガポール|Seven Grains Pte Ltd|外食|酒類|日本酒・リキュール・焼酎（店舗：tanoke、tachinomiya）|https://www.tanoke.sg/|SK26,SG26
メルボルン|Gojin Enterprise Pty Ltd|商社・卸売業,小売業,外食|酒類|日本酒・リキュール・ウイスキー|https://www.sakedokoronamara.com.au|SK26,SG26
'''

# 食品以外：水素・燃料電池分野（大阪の商談会）
H2 = """ビルバオ|IDOM Consulting, Engineering, Architecture, S.A.U.|エンジニアリング|水電解装置,高圧コンプレッサー,大容量貯蔵システム|PEM・アルカリ・SOE型の水電解装置|https://www.idom.com|H226
ニーダーエースターライヒ州|HydroSolid GmbH|水素貯蔵・エネルギー|水電解装置,パワーエレクトロニクス機器,水素ハンドリング・安全機器||https://hydrosolid.com/|H226
ブリティッシュコロンビア州|Hydra Energy Canada Corporation|水素供給・車両改造|水素製造装置,水素貯蔵,圧力機器|圧力容器・コンプレッサー・バルブ|https://www.hydraenergy.com/|H226
ブリティッシュコロンビア州|Quantum Technology Corp.|水素精製・液化装置メーカー|コンプレッサー,水素燃焼機器,バルブ|ポンプ・液面センサー等も含む|https://quantum-technology.com/|H226
アムステルダム|ECOLOG EOS B.V.|液化水素輸送・ターミナル|水素の輸送・貯蔵向け部品・機器||https://www.ecolog.earth/|H226"""

# 食品以外：陶磁器・テキスタイル
OTHER = """ニューヨーク|Korin, Inc.|商社・卸売業|陶磁器,食器,包丁・調理道具|業務用和食器（レストラン向け）|https://www.korin.com/|CE27|陶磁器・生活用品
サンフランシスコ|1-81 Agency|商社・卸売業,小売業|陶磁器,食器,生活用品||https://www.1-81agency.com|CE27|陶磁器・生活用品
トロント|Object of Living|小売業|陶磁器,食器,生活用品||https://www.objectofliving.com|CE27|陶磁器・生活用品
ブカレスト|CS SALES AND MARKETING SRL (Japanese Essence)|商社・卸売業|陶磁器,食器,生活用品|コンテンツ商談会にもキャラクターグッズ小売として参加|https://japanese-essence.com/|CE27,CT26|陶磁器・生活用品
シドニー|Seifuu Living Pty Ltd|小売業|陶磁器,食器,生活用品||https://seifuucreations.com.au/|CE27|陶磁器・生活用品
ミラノ|Giorgio Armani|アパレルブランド|生地（織物・編物）|メインラインのデザイナー兼コーディネーター（織物担当）が来日||TX26|ファッション・繊維
ボローニャ|CP Company / Tristate International SA|アパレルブランド|生地（織物・編物）|R&D素材調達チーム||TX26|ファッション・繊維
ロンドン|Perfect Moment|アパレルブランド|生地（織物・編物）|素材開発マネージャー||TX26|ファッション・繊維
ロンドン|STUDIO NICHOLSON|アパレルブランド|生地（織物・編物）|素材開発者兼バイヤー||TX26|ファッション・繊維"""

# コンテンツ分野（コンテンツ オンライン商談会2026）：国｜企業名｜カテゴリー｜URL（都市は一覧に無いので国の代表点に置く）
CONTENT = """米国|Patencio Development|LA|
米国|Ripple Junction Design Co.|RT|https://ripplejunction.com/
米国|JOYNTY HOLDINGS LLC|AG|
ブラジル|Tesaki Licensing|LA|https://tesaki.com.br/
ブラジル|Box Brazil Media Group|BC|https://boxbrazil.tv.br/
ブラジル|Watch TV|OT|https://descubra.watch.tv.br/
ブラジル|Sato Company|CI|https://sato.tv.br/
ブラジル|Pikaboom Ltd|AG|https://pikaboom.gg/
メキシコ|Cinemex|CI|https://cinemex.com/
メキシコ|Arcade Media SA de CV|OT|https://arcademedia.mx/
オーストラリア|SMASH! Inc.|EV|https://smash.org.au/
インド|Green Gold Animation|PR|https://greengold.tv/
インド|Animation Xpress.com|EV|https://animationxpress.com/
インド|Reliance Animation Studios Pvt. Ltd.|BC|https://relianceanimation.com/
インド|GRAPHITI MULTIMEDIA PRIVATE LIMITED|PR|https://graphiti.net/
インドネシア|RTV|BC|https://rtv.co.id/
韓国|GRAFIZIX Co., Ltd|PR|https://grafizix.com/
韓国|RITERA PICTURES Co., Ltd.|PR|https://riterapictures.com/
韓国|Stella& Inc.|PR|https://stelland.io/
カンボジア|Westec Media Limited|CI|https://westecmedia.com/
中国|Fun Way Brands (Beijing) Co., Ltd.|LA|
中国|Animation International (Shanghai) Ltd.|PR|https://ai-china.com.cn/
中国|Muse Animation (Shanghai) Co.,Ltd.|LA|https://e-muse.com/en/
台湾|66cc Company Limited|CI|https://www.facebook.com/66cc.films/
香港|Wang Fai Company Limited|LA|
パキスタン|Strategic Alliances|AG|
フィリピン|ABS-CBN Global Ltd.|BC|https://mytfc.com/
フィリピン|Empire Multimedia Corporation|CI|https://empiremultimedia.com/
タイ|Sahamongkolfilm International|CI|https://sahamongkolfilm.com/
タイ|GMM TV CO., LTD.|PR|https://gmm-tv.com/
タイ|EFF Company Limited|BC|https://www.facebook.com/CartoonClubChannel
タイ|GDH 559 Co., Ltd.|PR|https://gdh559.com/
タイ|Index Creative Village|EV|https://indexcreativevillage.com/
タイ|Marano Business Solutions|CI|https://maranobusiness.com/
タイ|Carnival Supply Co., Ltd.|RT|https://carnivalbkk.com/
タイ|FANFANS CAFE CO., LTD|RT|https://www.facebook.com/FanfanscafeTH
タイ|K.A.BRAND CO.,LTD.|RT|https://ka-brand.com/
タイ|kidz and kitz co., ltd|DI|https://kidzandkai.com/
タイ|New Game Entertainment Pte. Ltd.|LA|https://newgame-entertainment.com/
タイ|Wish Network Co., Ltd.|LC|https://wishnetworkgroup.com/
タイ|FKCorporation (Thailand) Co.,Ltd|LC|https://fkcorpo.com/
タイ|LIVE VIEWING ENTERTAINMENT PTE. LTD.|CI|https://liveviewing.com/about-us/
タイ|BeBlock Bangkok Co.,Ltd.|LA|https://beblock-bangkok.co.th/en/index.html
タイ|BRAVE GROUP APAC (THAILAND) CO., LTD.|RT|https://bravegroupapac.co.th/ja/about
ベトナム|MCV CORPORATION|CI|https://mcv.com.vn/
ベトナム|ADD COMMUNICATION CO. LTD|CI|https://addmedia.vn/
ベトナム|Sun Wolf Animation Company Limited|PR|https://sunwolfstudio.com/english
ベトナム|Galaxy Studio JSC|OT|https://galaxycine.vn/
ベトナム|MOCKINGBIRD PICTURES CO.,LTD|CI|https://mockingbird.vn/
ベトナム|Lucky Star Media Company Ltd|OT|
ベトナム|B Plus Joint Stock Company|BC|https://bplusvn.com/en
マレーシア|M&M CREATIONS HOLDINGS SDN. BHD.|CI|https://mmcreations.com.my/
マレーシア|JUNBOKU EVENT PLANNING|AG|https://junbokuevent.com/
マレーシア|Zensekai Holding Sdn Bhd|PR|https://zensekai.asia/
マレーシア|MYTV Broadcasting Sdn Bhd|OT|https://mana2.my/
マレーシア|Promo Synergy Works|LC|https://promosynergyworks.com/
マレーシア|Pipapo Sdn Bhd|PR|https://pipapo.my/
マレーシア|Rakugaki Projects Sdn Bhd|EV|https://animangaki.com/
マレーシア|DBS Asia Management Sdn Bhd|CI|https://cos-mic.com/
イスラエル|LDI|CI|https://ldi.co.il/
イスラエル|Particula LTD|LC|https://particula-tech.com/
イスラエル|Jerusalem film festival - Jerusalem Cinematheque|CI|https://jer-cin.org.il/en
トルコ|FILMARTI FILM SAN TIC LTD|CI|https://filmarti.com.tr/
トルコ|ermoda tekstil konfeksiyon|LC|https://ermoda.com.tr/
南アフリカ|Xvolve (PTY) LTD|LA|https://spoonkie.com/
南アフリカ|Comic Con Africa|EV|https://comicconafrica.co.za/
南アフリカ|STER KINEKOR THEATRES|CI|https://sterkinekor.com/
南アフリカ|Toys R Us (South Africa)|RT|https://toysrus.co.za/
英国|Trinity Film CineAsia|CI|https://trinitycineasia.com/
スペイン|JONU PLAY|OT|
ドイツ|Plaion Pictures|CI|https://plaionpictures.com/
ドイツ|heo GmbH|RT|https://heo.com/de/en
ドイツ|Figuya GmbH|DI|https://figuya.com/en
ドイツ|AKV Events GmbH|DI|https://animemesse.de/
ハンガリー|SzimplaFilm|CI|https://anilogue.eu/2026
フランス|EUROZOOM|CI|https://eurozoom.fr/
フランス|PJB Entertainment|BC|
ポーランド|TVP Telewizja Polska|BC|https://tvp.pl/
ルーマニア|Anime Culture Club|CI|https://www.facebook.com/AnimeCultureClubCluj/
ルーマニア|Saroafilm Global Distribution|PR|https://saroafilm.com/
ルーマニア|CU VÂNĂ SRL|PR|https://vana.ro/
ブルガリア|NAKAMA NGO|EV|https://aniventure.net/
ブルガリア|PRO FILMS OOD|BC|https://profilms.bg/
フィンランド|Helsinki Cine Aasia|CI|https://helsinkicineaasia.fi/en/"""
CT_TYPE = {'LA': ('ライセンスエージェント・IPエージェント', ['キャラクターIP・ライセンス', '作品の商品化']),
           'RT': ('小売（アニメショップ・キャラクターグッズ・アパレル）', ['キャラクターグッズ', 'キャラクターIP・ライセンス']),
           'AG': ('エージェント・アグリゲーター', ['作品・IPの仲介']),
           'BC': ('放送局・プラットフォーム', ['映像作品（放送・配信）']),
           'OT': ('OTT配信サービス', ['映像作品（配信）']),
           'CI': ('映画館・配給会社・映画祭', ['映画・アニメ作品（上映・配給）']),
           'EV': ('コンベンション・イベント企画', ['イベント出展・コラボ']),
           'PR': ('制作会社（共同制作・フォーマット・書籍の映像化）', ['共同制作・フォーマット', '書籍の映像化']),
           'LC': ('ライセンシー', ['キャラクターIP・ライセンス']),
           'DI': ('ディストリビューター', ['キャラクターグッズ（卸）'])}
CT_PLACE = {'米国': 'ロサンゼルス', 'ブラジル': 'サンパウロ', 'メキシコ': 'メキシコシティ', 'オーストラリア': 'シドニー', 'インド': 'ムンバイ',
            'インドネシア': 'ジャカルタ', '韓国': 'ソウル', 'カンボジア': 'プノンペン', '中国': '上海', '台湾': '台北', '香港': '香港', 'パキスタン': 'カラチ',
            'フィリピン': 'マニラ首都圏', 'タイ': 'バンコク', 'ベトナム': 'ホーチミン', 'マレーシア': 'クアラルンプール', 'イスラエル': 'テルアビブ',
            'トルコ': 'イスタンブール', '南アフリカ': 'ヨハネスブルグ', '英国': 'ロンドン', 'スペイン': 'マドリード', 'ドイツ': 'ベルリン',
            'ハンガリー': 'ブダペスト', 'フランス': 'パリ', 'ポーランド': 'ワルシャワ', 'ルーマニア': 'ブカレスト', 'ブルガリア': 'ソフィア', 'フィンランド': 'ヘルシンキ'}

out = []
for line in R.strip().splitlines() + ['@'+x for x in H2.splitlines()] + ['#'+x for x in OTHER.splitlines()]:
    cat = '食品・飲料'
    if line.startswith('@'): line = line[1:]; cat = '水素・エネルギー'
    if line.startswith('#'): line, cat = line[1:].rsplit('|', 1)
    city, name, types, ints, detail, url, srcs = line.split('|')
    lat, lng, country, region = C[city]
    ints = [('調味料・食用油・ドレッシング・スパイス' if x == '調味料' else x) for x in ints.split(',')]
    src = [S[k] for k in srcs.split(',')]
    iid = 'i_' + hashlib.md5(name.lower().encode()).hexdigest()[:10]
    out.append(dict(id=iid, name=name, country=country, city=city, region=region, lat=lat, lng=lng, category=cat,
                    buyer_types=types.split(','), interests=ints, detail=detail, url=url if url.startswith('http') else '',
                    source='、'.join(s[0] for s in src), source_url=src[0][1]))
for line in CONTENT.splitlines():
    country, name, code, url = line.split('|')
    lat, lng, _, region = C[CT_PLACE[country]]
    typ, ints = CT_TYPE[code]
    out.append(dict(id='i_' + hashlib.md5(name.lower().encode()).hexdigest()[:10], name=name, country=country, city='', region=region,
                    lat=lat, lng=lng, category='コンテンツ', buyer_types=[typ], interests=ints, detail='', url=url,
                    source=S['CT26'][0], source_url=S['CT26'][1]))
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
