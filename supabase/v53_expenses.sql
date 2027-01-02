-- v53：現地の立替経費（受付表 No.231・232）。学生がレシートを撮って送る → 運営が確かめ、だれが持つかを決める → 支払い済みにする
--   ・学生は自分の分だけを読める。金額と用途は、運営が確かめるまで直せる。だれが持つか・円の額・支払いは運営だけ
--   ・協力会社（partner）には見えない。振込先の口座は持たない
--   ・円の額は、運営が確かめたときに、その月の為替で決めて残す（あとで為替を直しても、確かめた分は変わらない）
--   ・レシートの写真は、非公開の置き場 student-photos の「学生のid/receipts/」。開けるのは運営だけ（v14 の決まりのまま）
-- v52 のあとに流す。何度流しても同じになる。今ある表は変えない
begin;
create table if not exists public.fx_monthly (
  month      text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  currency   text not null check (currency in ('THB', 'VND', 'INR', 'USD', 'MYR', 'PHP', 'IDR')),
  rate_jpy   numeric not null check (rate_jpy > 0 and rate_jpy < 100000),   -- 1単位が何円か
  updated_by text not null default '',
  updated_at timestamptz not null default now(),
  primary key (month, currency)
);
create table if not exists public.student_expenses (
  id                text primary key default ('ex' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 14)) check (char_length(id) between 8 and 40),
  student_id        text not null references public.students(id) on delete restrict,   -- お金の記録なので、学生の行だけを消せないようにする
  project_id        text references public.projects(id) on delete set null,
  spent_on          date not null,
  kind              text not null default 'その他' check (kind in ('交通費', 'サンプルの購入', '聞き取りの謝礼', 'その他')),
  amount            numeric check (amount > 0 and amount < 1000000000),
  currency          text not null check (currency in ('JPY', 'THB', 'VND', 'INR', 'USD', 'MYR', 'PHP', 'IDR')),
  note              text not null default '' check (char_length(note) <= 80),
  no_receipt_reason text not null default '' check (char_length(no_receipt_reason) <= 80),
  photo_path        text not null default '',
  ai_read           jsonb not null default '{}'::jsonb check (jsonb_typeof(ai_read) = 'object'),   -- AI が読んだ金額・通貨・日付・種類（直したかを見るため）
  status            text not null default '確認待ち' check (status in ('未入力', '確認待ち', '再提出', 'SBC', '企業', '取り消し')),
  review_note       text not null default '' check (char_length(review_note) <= 200),
  reviewed_by       text not null default '',
  reviewed_at       timestamptz,
  yen               integer check (yen >= 0),
  paid_on           date,
  paid_by           text not null default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint student_expenses_proof check (photo_path <> '' or no_receipt_reason <> ''),
  constraint student_expenses_amount check (amount is not null or status in ('未入力', '取り消し')),
  constraint student_expenses_decided check ((status in ('SBC', '企業')) = (yen is not null)),
  constraint student_expenses_paid check (paid_on is null or status in ('SBC', '企業'))
);
create index if not exists student_expenses_student_idx on public.student_expenses(student_id, spent_on desc);
create index if not exists student_expenses_open_idx on public.student_expenses(status) where paid_on is null;

create or replace function public.student_expenses_guard() returns trigger
language plpgsql set search_path = public as $$
declare d date; stu boolean := public.is_student(); r numeric;
begin
  if stu then
    d := public.student_local_date(new.student_id);
    if tg_op = 'UPDATE' then
      if old.status not in ('未入力', '確認待ち', '再提出') then raise exception '運営が確かめた立替は、直せません' using errcode = 'P0001'; end if;
      new.id := old.id; new.student_id := old.student_id; new.created_at := old.created_at; new.ai_read := old.ai_read; new.review_note := old.review_note;
    else
      new.created_at := now(); new.review_note := '';
    end if;
    if new.spent_on > d then new.spent_on := d; end if;
    if new.spent_on < d - 120 then raise exception '120日より前の立替は送れません。運営にご連絡ください' using errcode = 'P0001'; end if;
    if new.photo_path <> '' and new.photo_path not like new.student_id || '/receipts/%' then raise exception '写真の置き場が正しくありません' using errcode = 'P0001'; end if;
    if new.project_id is not null and not exists (select 1 from public.project_students p where p.project_id = new.project_id and p.student_id = new.student_id) then new.project_id := null; end if;
    -- 状態は学生が選べない（取り消しだけ）
    new.status := case when new.status = '取り消し' and tg_op = 'UPDATE' then '取り消し' when new.amount is null then '未入力' else '確認待ち' end;
    new.yen := null; new.paid_on := null; new.paid_by := ''; new.reviewed_by := ''; new.reviewed_at := null;
  elsif tg_op = 'UPDATE' then
    if old.paid_on is not null and new.paid_on is not null and (new.status, new.amount, new.currency, new.spent_on, new.yen) is distinct from (old.status, old.amount, old.currency, old.spent_on, old.yen) then
      raise exception '支払い済みの立替は変えられない。先に支払いを取り消す' using errcode = 'P0001'; end if;
    new.student_id := old.student_id; new.created_at := old.created_at;
    if new.status in ('SBC', '企業') and (old.yen is null or (new.amount, new.currency, new.spent_on) is distinct from (old.amount, old.currency, old.spent_on)) then
      if new.currency = 'JPY' then r := 1;
      else select f.rate_jpy into r from public.fx_monthly f where f.month = to_char(new.spent_on, 'YYYY-MM') and f.currency = new.currency; end if;
      if r is null then raise exception '%月の為替（%）がまだ入っていない', to_char(new.spent_on, 'YYYY年FMMM'), new.currency using errcode = 'P0001'; end if;
      new.yen := round(new.amount * r);
    elsif new.status not in ('SBC', '企業') then new.yen := null; new.paid_on := null; new.paid_by := ''; end if;
  end if;
  new.note := left(public.mask_contacts(new.note), 80); new.no_receipt_reason := left(public.mask_contacts(new.no_receipt_reason), 80);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists student_expenses_guard on public.student_expenses;
create trigger student_expenses_guard before insert or update on public.student_expenses for each row execute function public.student_expenses_guard();

-- 運営：1件を確かめる。p_to：'SBC'・'企業'・'再提出'・'確認待ち'（決めたあとに戻すとき）
create or replace function public.review_expense(p_id text, p_to text, p_note text default '') returns integer
language plpgsql security invoker set search_path = public as $$
declare y integer;
begin
  if not public.is_internal() then raise exception '運営だけが使えます' using errcode = '42501'; end if;
  if p_to is null or p_to not in ('SBC', '企業', '再提出', '確認待ち') then raise exception '状態が正しくない'; end if;
  if p_to = '再提出' and btrim(coalesce(p_note, '')) = '' then raise exception '再提出の理由を書く'; end if;
  update public.student_expenses set status = p_to, review_note = case when p_to = '再提出' then left(btrim(p_note), 200) else '' end,
    reviewed_by = coalesce(auth.jwt() ->> 'email', ''), reviewed_at = now() where id = p_id and status <> '取り消し' returning coalesce(yen, 0) into y;
  if not found then raise exception 'その立替が見つからない'; end if;
  return y;
end $$;
-- 運営：確かめた分をまとめて支払い済みにする。p_on が空なら、支払い済みを取り消す。変えた件数を返す
create or replace function public.pay_expenses(p_ids text[], p_on date) returns integer
language plpgsql security invoker set search_path = public as $$
declare n integer;
begin
  if not public.is_internal() then raise exception '運営だけが使えます' using errcode = '42501'; end if;
  update public.student_expenses set paid_on = p_on, paid_by = case when p_on is null then '' else coalesce(auth.jwt() ->> 'email', '') end
    where id = any(p_ids) and status in ('SBC', '企業') and (paid_on is null) = (p_on is not null);
  get diagnostics n = row_count; return n;
end $$;

grant select, insert, update, delete on public.fx_monthly, public.student_expenses to authenticated;
alter table public.fx_monthly enable row level security;
alter table public.student_expenses enable row level security;
drop policy if exists fx_internal on public.fx_monthly;
create policy fx_internal on public.fx_monthly for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists fx_student_read on public.fx_monthly;
create policy fx_student_read on public.fx_monthly for select to authenticated using (public.is_student());
drop policy if exists exp_internal on public.student_expenses;
create policy exp_internal on public.student_expenses for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists exp_student_read on public.student_expenses;
create policy exp_student_read on public.student_expenses for select to authenticated using (student_id = public.my_student_id());
drop policy if exists exp_student_insert on public.student_expenses;
create policy exp_student_insert on public.student_expenses for insert to authenticated with check (student_id = public.my_student_id());
drop policy if exists exp_student_update on public.student_expenses;
create policy exp_student_update on public.student_expenses for update to authenticated using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());
revoke execute on function public.review_expense(text, text, text), public.pay_expenses(text[], date) from public, anon;
grant execute on function public.review_expense(text, text, text), public.pay_expenses(text[], date) to authenticated;
commit;
notify pgrst, 'reload schema';
