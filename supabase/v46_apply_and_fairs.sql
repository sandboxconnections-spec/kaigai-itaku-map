-- v46：申し込みのときに聞くこと（計画と経験）と、合う展示会を選ぶための展示会9件（2026-12-29）
-- なぜ：2026-12-28 の日本エージェンシーとの打ち合わせ。申し込みで「何年計画か」まで聞く。1年目は営業資料、2年目は展示会。タイ・ベトナム・インドの食品と雑貨の展示会が一覧に少なかった
-- 見せる相手は v42 のまま（admin と partner）。権限は変えない。v45 のあとに流す。何度流しても同じになる。今ある行の中身は変えない
begin;
alter table public.project_intake add column if not exists years text not null default '';                -- 何年で進めるか
alter table public.project_intake add column if not exists exp text not null default '';                  -- 海外の経験
alter table public.project_intake add column if not exists fair_wish text not null default '';            -- 展示会への関心
alter table public.project_intake add column if not exists road jsonb not null default '{}'::jsonb;       -- 各段階の目安（fair＝展示会に出る・deal＝最初の取引・grow＝続けて売る）
alter table public.project_intake drop constraint if exists project_intake_plan_check;
alter table public.project_intake add constraint project_intake_plan_check check (
  years in ('', '1年', '2年', '3年', '4年より長い', 'まだ') and exp in ('', 'はじめて', '調べたことがある', '展示会に出た', '輸出している') and fair_wish in ('', '出たい', '見に行きたい', '考えていない')
  and jsonb_typeof(road) = 'object' and road - array['fair', 'deal', 'grow'] = '{}'::jsonb
  and coalesce(road->>'fair', 'まだ') in ('1年目', '2年目', '3年目', '4年目より後', 'まだ') and coalesce(road->>'deal', 'まだ') in ('1年目', '2年目', '3年目', '4年目より後', 'まだ') and coalesce(road->>'grow', 'まだ') in ('1年目', '2年目', '3年目', '4年目より後', 'まだ'));

insert into public.fairs (id, name, kind, cats, country, city, region, iso, lat, lng, start_date, end_date, url, tags, note, src) values
  ('m_fhv27','Food & Hospitality Vietnam 2027','展示会',array['農林水産物・食品'],'ベトナム','ホーチミン','ASEAN',704,10.73,106.72,'2027-03-24','2027-03-26','https://www.foodnhospitalityvietnam.com/',array['食品全般','加工食品','調味料','酒類','茶','外食'],'食品・飲料とホテル・飲食店向けの展示会','主催者のサイト（2026年12月29日に確認）'),
  ('m_vfb27','Vietfood & Beverage - ProPack 2027','展示会',array['農林水産物・食品'],'ベトナム','ホーチミン','ASEAN',704,10.73,106.72,'2027-08-12','2027-08-14','',array['食品全般','加工食品','調味料','菓子','酒類','茶','水産物'],'食品・飲料と食品包装の展示会。会期は案内サイトの情報なので、主催者（VINEXAD）に確かめる','展示会の案内サイト（2026年12月29日に確認）'),
  ('m_lsv27','LifeStyle Vietnam 2027','展示会',array['デザイン（日用品）','消費財・ライフスタイル'],'ベトナム','ハノイ','ASEAN',704,21.03,105.85,'2027-04-18','2027-04-21','https://lifestyle-vietnam.com/',array['工芸','雑貨・インテリア','ギフト','食器','日用品','文具','玩具','繊維'],'工芸品・家の飾り・ギフト・文具の展示会（業者向け）','主催者のサイト（2026年12月29日に確認）'),
  ('m_hsv27','Home Show Vietnam 2027','展示会',array['デザイン（日用品）','消費財・ライフスタイル'],'ベトナム','ホーチミン','ASEAN',704,10.73,106.72,'2027-05-12','2027-05-14','https://vifafair.com/',array['雑貨・インテリア','日用品','ギフト'],'家庭用品・インテリア・ギフトの展示会','主催者のサイト（2026年12月29日に確認）'),
  ('m_stb27','Design Select by STYLE Bangkok 2027','展示会',array['デザイン（日用品）','ファッション・繊維','消費財・ライフスタイル'],'タイ','バンコク','ASEAN',764,13.72,100.56,'2027-06-02','2027-06-06','https://www.stylebangkokfair.com/',array['雑貨・インテリア','工芸','ギフト','食器','日用品','繊維'],'2027年は、タイの約200社を選んで見せる特別版。日本の企業が出られるかは主催者に確かめる。視察向き','主催者のサイト（2026年12月29日に確認）'),
  ('m_cba27','Cosmoprof CBE ASEAN 2027','展示会',array['デザイン（日用品）'],'タイ','バンコク','ASEAN',764,13.72,100.56,'2027-06-23','2027-06-25','https://www.cosmoprofcbeasean.com/',array['化粧品・美容'],'化粧品・美容の業者向け展示会','主催者のサイト（2026年12月29日に確認）'),
  ('m_pwm27','Paperworld Mumbai 2027','展示会',array['デザイン（日用品）','消費財・ライフスタイル'],'インド','ムンバイ','南アジア',356,19.15,72.85,'2027-02-25','2027-02-27','https://paperworldmumbai.in.messefrankfurt.com/mumbai/en.html',array['文具','ギフト'],'文具・紙製品・画材の業者向け展示会。ギフトの展示会も同じ会場で開く','主催者のサイト（2026年12月29日に確認）'),
  ('m_aah27','AAHAR 2027','展示会',array['農林水産物・食品'],'インド','ニューデリー','南アジア',356,28.62,77.24,'2027-03-02','2027-03-06','',array['食品全般','加工食品','調味料','菓子','茶','外食'],'食品とホテル・飲食店向けの展示会。会期は 3/2〜3/6 と 2/25〜3/7 の2つの情報があるので、主催者（ITPO）に確かめる','展示会の案内サイト（2026年12月29日に確認）'),
  ('m_asi27','Anuga Select India 2027','展示会',array['農林水産物・食品'],'インド','ムンバイ','南アジア',356,19.15,72.85,'2027-11-26','2027-11-28','https://www.koelnmesse-india.com/',array['食品全般','加工食品','調味料','菓子','酒類','茶','冷凍食品','健康志向'],'食品・飲料の展示会（小売り・飲食店向け）','主催者のサイト（2026年12月29日に確認）')
on conflict (id) do update set name = excluded.name, cats = excluded.cats, country = excluded.country, city = excluded.city, region = excluded.region, iso = excluded.iso, lat = excluded.lat, lng = excluded.lng, start_date = excluded.start_date, end_date = excluded.end_date, url = excluded.url, tags = excluded.tags, note = excluded.note, src = excluded.src, updated_at = now();
commit;
notify pgrst, 'reload schema';
