-- v39：成果の目標（KGI・KPI）を調査ごとに持つ（2026-12-26）
-- なぜ：調査が「情報を集めて終わり」にならないように、企業の目標（KGI）・決めること・判定の線を先に決め、記録から届いたかを見る
--       目的を決めるのは SandBoxConnections と日本エージェンシー、情報を集めるのは学生（12/26 の打ち合わせ）
-- 見せる相手：admin（SBC）と partner（日本エージェンシー）。学生には「この調査で決めること」の1文だけを、担当の企業の分だけ返す
--       （企業の目標の数字・取引額・判定の線は、学生に出さない。答えを線に寄せてしまうのを防ぐため）
-- v35 のあとに流す（連絡先を断る ec_no_contacts を使う）。何度流しても同じになる。今ある表は変えない

begin;

create or replace function public.goal_kpis_ok(k jsonb) returns boolean language plpgsql immutable set search_path = public as $$
declare x jsonb;
begin
  if k is null or jsonb_typeof(k) <> 'array' or jsonb_array_length(k) > 15 then return false; end if;
  for x in select * from jsonb_array_elements(k) loop
    if jsonb_typeof(x) <> 'object' or coalesce(jsonb_typeof(x->'target'), '') <> 'number' or (x->>'target')::numeric < 0 then return false; end if;
    if coalesce(x->>'id', x->>'label', '') = '' or length(coalesce(x->>'label', '')) > 60 or length(coalesce(x->>'unit', '')) > 10 or length(coalesce(x->>'id', '')) > 20 then return false; end if;
    if not public.ec_no_contacts(coalesce(x->>'label', '')) then return false; end if;
  end loop;
  return true;
end $$;
-- 判定の線（答えの段）だけを取り出す。人数や件数の目標・手で入れる今の数字は、線に数えない
create or replace function public.goal_lines(k jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg((x - 'actual' - 'unit') order by coalesce(x->>'id', x->>'label')), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(k) = 'array' then k else '[]'::jsonb end) x
  where case when x ? 'id' then x->>'id' not in ('resp_n', 'plan_ok', 'quality', 'meet_n', 'deals', 'trade') else coalesce(x->>'layer', 'answer') = 'answer' end;
$$;

create table if not exists public.project_goals (
  project_id   text primary key references public.projects(id) on delete cascade,
  decide       text not null default '' check (length(decide) <= 300 and public.ec_no_contacts(decide)),   -- この調査で決めること（学生にも見せる）
  kgi          text not null default '' check (length(kgi) <= 300 and public.ec_no_contacts(kgi)),         -- 企業の目標
  kgi_target   numeric check (kgi_target >= 0),
  kgi_unit     text not null default '' check (length(kgi_unit) <= 10),
  kgi_due      date,
  kgi_actual   numeric check (kgi_actual >= 0),
  rates        jsonb not null default '{}' check (jsonb_typeof(rates) = 'object' and length(rates::text) <= 300),   -- 逆算に使った割合
  kpis         jsonb not null default '[]' check (public.goal_kpis_ok(kpis)),
  lines_set_at timestamptz,          -- 判定の線を最後に決めた・変えた時刻（DB が入れる）
  updated_at   timestamptz not null default now()
);

-- 時刻は DB が入れる。判定の線を変えたときだけ lines_set_at が動く（調査のあとに線を動かしたことが分かる）
create or replace function public.goal_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' then new.lines_set_at := case when public.goal_lines(new.kpis) = '[]'::jsonb then null else clock_timestamp() end;
  elsif public.goal_lines(new.kpis) is distinct from public.goal_lines(old.kpis) then new.lines_set_at := clock_timestamp();
  else new.lines_set_at := old.lines_set_at; end if;
  return new;
end $$;
drop trigger if exists trg_project_goals_touch on public.project_goals;
create trigger trg_project_goals_touch before insert or update on public.project_goals for each row execute function public.goal_touch();

alter table public.project_goals enable row level security;
revoke all on public.project_goals from anon, authenticated;
grant select, insert, update on public.project_goals to authenticated;
grant execute on function public.goal_kpis_ok(jsonb), public.goal_lines(jsonb) to authenticated;
drop policy if exists project_goals_member on public.project_goals;
create policy project_goals_member on public.project_goals for all to authenticated using (public.is_member()) with check (public.is_member());

-- 学生：担当の企業の「この調査で決めること」だけ
create or replace function public.my_research_purpose() returns table (project_id text, decide text) language sql stable security definer set search_path = public as $$
  select g.project_id, g.decide from public.project_goals g join public.project_students ps on ps.project_id = g.project_id
  where ps.student_id = public.my_student_id() and g.decide <> '';
$$;
revoke execute on function public.my_research_purpose() from public, anon;
grant execute on function public.my_research_purpose() to authenticated;

commit;

notify pgrst, 'reload schema';
