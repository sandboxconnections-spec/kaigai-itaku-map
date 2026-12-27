-- v41：調査計画で重なっている課題を1つにまとめる（あとから戻せる）
-- v40 のあとに一度だけ実行する。表1つと関数2つを足し、v21 の確かめの関数を1つ直す（今ある行は変えない）。何度流しても同じ結果になる
--
-- だれが使うか：運営（admin・SandBoxConnections）だけ。partner・学生・ログインなしは何もできない
-- 決まり
--   - まとめると、消すほうの課題に付いている記録・写真の記録・学生に出した課題・課題の提出の状況を、残すほうへ移してから、消すほうの行を消す
--     （行を先に消すと、記録の課題は空になり、学生に出した課題は一緒に消えてしまう）
--   - 記録の中身・確認の状況（未確認・確認済み）は変えない。目標の件数は、運営が決めた数だけを入れる（足し算しない）
--   - 途中で1つでも断られたら、全部を元のままにする
--   - 消した行と、移したものの元の場所を plan_merges に残し、undo_plan_merge() で戻せる
begin;

create table if not exists public.plan_merges (
  id          bigint generated always as identity primary key,
  project_id  text not null references public.projects(id) on delete cascade,
  keep_id     text not null,                       -- 残した課題
  keep_before jsonb not null,                      -- まとめる前の残した課題の行
  keep_goal   int not null,                        -- まとめたときに入れた目標
  dropped     jsonb not null,                      -- 消した課題の行
  moved       jsonb not null default '{}',         -- 移したもの：記録・写真・出した課題は [{id, from, …}]、提出の状況は行そのまま
  made_by     text not null default '',
  made_at     timestamptz not null default now(),
  undone_by   text,
  undone_at   timestamptz
);
create index if not exists plan_merges_project on public.plan_merges(project_id, id desc);
alter table public.plan_merges enable row level security;
revoke all on public.plan_merges from public, anon, authenticated;
grant select on public.plan_merges to authenticated;
drop policy if exists plan_merges_read on public.plan_merges;
create policy plan_merges_read on public.plan_merges for select to authenticated using (public.is_internal());

-- v21 の直し：担当から外れた学生に前に出した課題も、課題の行を付け替えられるように、学生の確かめは「出すとき・相手を変えるとき」だけにする
create or replace function public.task_assignments_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' or new.student_id is distinct from old.student_id or new.project_id is distinct from old.project_id)
     and not exists (select 1 from public.project_students ps where ps.project_id = new.project_id and ps.student_id = new.student_id) then
    raise exception 'この学生は、この企業の担当ではありません';
  end if;
  if not exists (select 1 from public.research_plan_items pi where pi.id = new.plan_item_id and pi.project_id = new.project_id) then
    raise exception '調査計画の行が、この企業のものではありません';
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); new.seen_at := null; new.notified_at := null; new.notify_result := ''; end if;
  return new;
end $$;

-- まとめる。p_keep＝残す課題、p_drop＝消す課題（同じ調査・同じ種類だけ）、p_goal＝残す課題の目標
create or replace function public.merge_plan_items(p_keep text, p_drop text[], p_goal int) returns bigint
language plpgsql security definer set search_path = public as $$
declare k public.research_plan_items; ids text[]; n int; d jsonb; m jsonb; item text; mid bigint;
begin
  if not coalesce(public.is_internal(), false) then raise exception 'この操作は運営だけができます' using errcode = 'insufficient_privilege'; end if;
  select array_agg(distinct x) into ids from unnest(p_drop) x where x is not null;
  if ids is null or cardinality(ids) > 20 then raise exception 'まとめる課題を選んでください' using errcode = 'check_violation'; end if;
  if p_goal is null or p_goal not between 0 and 999 then raise exception '目標は0〜999件で入れてください' using errcode = 'check_violation'; end if;
  if p_keep = any(ids) then raise exception '残す課題と、まとめる課題が同じです' using errcode = 'check_violation'; end if;
  perform 1 from public.research_plan_items where id = p_keep or id = any(ids) order by id for update;
  select * into k from public.research_plan_items where id = p_keep;
  if k.id is null then raise exception '残す課題が見つかりません。読み込み直してください' using errcode = 'check_violation'; end if;
  select count(*), jsonb_agg(to_jsonb(i) order by i.id) into n, d from public.research_plan_items i where i.id = any(ids) and i.project_id = k.project_id and i.kind = k.kind;
  if n <> cardinality(ids) then raise exception '同じ調査の、同じ種類の課題だけをまとめられます。ほかの人が先に変えたときは、読み込み直してください' using errcode = 'check_violation'; end if;

  -- 報告書のどの項目の材料か：残すほうに無ければ、消すほうから引き継ぐ
  select coalesce(k.report_item_id, (select i.report_item_id from public.research_plan_items i where i.id = any(ids) and i.report_item_id is not null order by i.id limit 1)) into item;

  m := jsonb_build_object(
    'records', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'from', r.plan_item_id, 'item', r.report_item_id)) from public.research_records r where r.plan_item_id = any(ids)), '[]'),
    'photos',  coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'from', o.plan_item_id)) from public.field_observations o where o.plan_item_id = any(ids)), '[]'),
    'assigns', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'from', a.plan_item_id)) from public.task_assignments a where a.plan_item_id = any(ids)), '[]'),
    'progress', coalesce((select jsonb_agg(to_jsonb(s)) from public.student_task_progress s where s.task_key = any(ids)), '[]'),
    'progress_new', '[]'::jsonb);

  -- 消すほうの課題が別の項目の材料だった記録は、その項目を記録の側に残す
  update public.research_records r set plan_item_id = p_keep,
    report_item_id = coalesce(r.report_item_id, (select case when i.report_item_id is distinct from item then i.report_item_id end from public.research_plan_items i where i.id = r.plan_item_id))
    where r.plan_item_id = any(ids);
  update public.field_observations set plan_item_id = p_keep where plan_item_id = any(ids);
  update public.task_assignments set plan_item_id = p_keep where plan_item_id = any(ids);
  -- 学生の提出の状況：残すほうにまだ無い学生だけ引き継ぐ（いちばん進んでいるもの。同じ調べをもう一度出させない）
  with new_rows as (
    insert into public.student_task_progress (student_id, task_key, status, submitted_at, review_note, reviewed_by, reviewed_at)
    select distinct on (s.student_id) s.student_id, p_keep, s.status, s.submitted_at, s.review_note, s.reviewed_by, s.reviewed_at
    from public.student_task_progress s where s.task_key = any(ids)
    order by s.student_id, case s.status when '確認済み' then 0 when '提出済み' then 1 else 2 end, s.submitted_at desc nulls last
    on conflict (student_id, task_key) do nothing returning student_id
  ) select jsonb_set(m, '{progress_new}', coalesce(jsonb_agg(student_id), '[]')) into m from new_rows;
  delete from public.student_task_progress where task_key = any(ids);

  update public.research_plan_items set goal = p_goal, report_item_id = item, updated_at = now() where id = p_keep;
  delete from public.research_plan_items where id = any(ids);
  insert into public.plan_merges (project_id, keep_id, keep_before, keep_goal, dropped, moved, made_by)
    values (k.project_id, p_keep, to_jsonb(k), p_goal, d, m, lower(coalesce(auth.jwt() ->> 'email', ''))) returning id into mid;
  return mid;
end $$;
revoke execute on function public.merge_plan_items(text, text[], int) from public, anon;
grant execute on function public.merge_plan_items(text, text[], int) to authenticated;

-- 元に戻す。まとめたあとに別の課題へ付け替えた記録・直した目標は、そのままにする
create or replace function public.undo_plan_merge(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare g public.plan_merges; back text; used text;
begin
  if not coalesce(public.is_internal(), false) then raise exception 'この操作は運営だけができます' using errcode = 'insufficient_privilege'; end if;
  select * into g from public.plan_merges where id = p_id for update;
  if g.id is null then raise exception 'まとめた記録が見つかりません' using errcode = 'check_violation'; end if;
  if g.undone_at is not null then raise exception 'もう元に戻してあります' using errcode = 'check_violation'; end if;
  perform 1 from public.research_plan_items where id = g.keep_id for update;
  if not found then raise exception '残した課題が、あとでまとめられたか消されています。あとからまとめたほうを先に戻してください' using errcode = 'check_violation'; end if;
  back := nullif(g.keep_before ->> 'report_item_id', '');
  used := coalesce(back, (select x ->> 'report_item_id' from jsonb_array_elements(g.dropped) x where nullif(x ->> 'report_item_id', '') is not null order by x ->> 'id' limit 1));

  insert into public.research_plan_items select * from jsonb_populate_recordset(null::public.research_plan_items, g.dropped);
  update public.research_records r set plan_item_id = x ->> 'from',
    report_item_id = case when nullif(x ->> 'item', '') is null and r.report_item_id is not distinct from (select nullif(y ->> 'report_item_id', '') from jsonb_array_elements(g.dropped) y where y ->> 'id' = x ->> 'from') then null else r.report_item_id end
    from jsonb_array_elements(g.moved -> 'records') x where r.id = x ->> 'id' and r.plan_item_id = g.keep_id;
  update public.field_observations o set plan_item_id = x ->> 'from' from jsonb_array_elements(g.moved -> 'photos') x where o.id = x ->> 'id' and o.plan_item_id = g.keep_id;
  update public.task_assignments a set plan_item_id = x ->> 'from' from jsonb_array_elements(g.moved -> 'assigns') x where a.id = x ->> 'id' and a.plan_item_id = g.keep_id;
  delete from public.student_task_progress s using jsonb_array_elements_text(g.moved -> 'progress_new') x where s.task_key = g.keep_id and s.student_id = x
    and exists (select 1 from jsonb_populate_recordset(null::public.student_task_progress, g.moved -> 'progress') p where p.student_id = s.student_id and p.status = s.status and p.submitted_at is not distinct from s.submitted_at);   -- まとめたあとに学生が進めた分は残す
  insert into public.student_task_progress select p.* from jsonb_populate_recordset(null::public.student_task_progress, g.moved -> 'progress') p
    where exists (select 1 from public.students st where st.id = p.student_id) on conflict do nothing;
  update public.research_plan_items set goal = case when goal = g.keep_goal then (g.keep_before ->> 'goal')::int else goal end,
    report_item_id = case when report_item_id is not distinct from used then back else report_item_id end, updated_at = now() where id = g.keep_id;
  update public.plan_merges set undone_at = now(), undone_by = lower(coalesce(auth.jwt() ->> 'email', '')) where id = g.id;
end $$;
revoke execute on function public.undo_plan_merge(bigint) from public, anon;
grant execute on function public.undo_plan_merge(bigint) to authenticated;

commit;
