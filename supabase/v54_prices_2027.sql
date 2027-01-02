-- v54：2027-01-01 に決まった料金に合わせる（社長決定・岡本さんの連絡）
--   展示会：200万円（税別）＋実費（サンプル・備品など）
--   企業からのお知らせ：年間30万円（税別）・同じ時期に30社まで（前は10社）
--   インテリジェンス：年間30万円（税別）の1つだけ。参加企業は無料。参加企業以外とも契約できる（前は月10万・30万・50万円の3段階で、参加企業とだけ）
-- 前の3段階は消さずに「停止」にする（契約の記録が残っていても困らないように）。何度流しても同じ

-- 1. 料金表（人が先に展示会の値段を入れていたら変えない）
update public.service_menu set price_yen = 2000000,
  note = '海外調査とは別にかかる。サンプル・備品などの実費は別（2027-01-01 社長決定）。出展は、海外調査に参加し営業資料を作った企業の2年目から'
 where id = 'fair' and price_yen is null;
update public.service_menu set summary = replace(summary, '同じ時期に10社まで', '同じ時期に30社まで') where id = 'notice' and summary like '%同じ時期に10社まで%';
insert into public.service_menu (id, family, name, price_yen, unit, min_months, summary, items, crisis_hours, status, sort, note) values
  ('intel', 'インテリジェンス', 'インテリジェンス（年間契約）', 300000, '年額', null, '海外の情勢などの情報提供。参加企業は無料。参加企業以外は年間契約で見られる', '[]', null, '販売中', 49, '中身（勉強会の回数・報告書の有無）は要確認')
on conflict (id) do nothing;
update public.service_menu set status = '停止' where id in ('intel10', 'intel30', 'intel50') and status <> '停止';

-- 2. 企業からのお知らせ：30社まで（数え方は前と同じ＝準備中も1枠）
create or replace function public.notice_contracts_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  new.ends_on := (new.starts_on + interval '1 year' - interval '1 day')::date;   -- 掲載は1年間（終了日は開始日から決まる）
  if new.status = '契約中' and new.signed_on is null then raise exception '契約書を締結した日を入れてから「契約中」にしてください'; end if;
  if new.status in ('準備中', '契約中') then
    select count(*) into n from public.notice_contracts c
    where c.id <> new.id and c.status in ('準備中', '契約中') and c.starts_on <= new.ends_on and c.ends_on >= new.starts_on;
    if n >= 30 then raise exception '同じ時期の年間契約は30社までです（いま % 社）', n; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 3. インテリジェンスの契約：参加企業以外も。年額で持つ
alter table public.intel_contracts alter column project_id drop not null;
alter table public.intel_contracts alter column monthly_yen set default 0;
alter table public.intel_contracts add column if not exists company_name text not null default '' check (char_length(company_name) <= 60);   -- 参加企業以外のときの企業名（個人の名前は書かない）
alter table public.intel_contracts add column if not exists yearly_yen int check (yearly_yen is null or yearly_yen between 0 and 100000000);  -- 年額（税別）。空＝前の月額の契約
alter table public.intel_contracts drop constraint if exists intel_contracts_who;
alter table public.intel_contracts add constraint intel_contracts_who check ((project_id is not null and company_name = '') or (project_id is null and btrim(company_name) <> ''));
create or replace function public.intel_contracts_check() returns trigger
language plpgsql set search_path = public as $$
begin
  new.ends_on := (new.starts_on + interval '1 year' - interval '1 day')::date;
  -- 無料（参加企業）のときは契約書が無いので、締結した日を求めない
  if new.status = '契約中' and new.signed_on is null and coalesce(new.yearly_yen, new.monthly_yen * 12) > 0 then raise exception '契約書を締結した日を入れてから「契約中」にしてください'; end if;
  if not exists (select 1 from public.service_menu m where m.id = new.menu_id and m.family = 'インテリジェンス') then
    raise exception 'インテリジェンスのメニューを選んでください';
  end if;
  new.updated_at := now();
  return new;
end $$;
