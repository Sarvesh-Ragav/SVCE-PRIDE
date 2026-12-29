-- Non-teaching and non-academic faculty: own criteria, max marks, self score.

drop policy if exists staff_profiles_select_reviewable on public.staff_profiles;
create policy staff_profiles_select_reviewable
  on public.staff_profiles
  for select
  to authenticated
  using (
    role = any (array['staff'::text, 'hod'::text, 'non_teaching'::text, 'non_academic'::text])
    and (select private.can_view_staff(id))
  );

alter table public.staff_profiles drop constraint if exists staff_profiles_role_check;
alter table public.staff_profiles
  add constraint staff_profiles_role_check
  check (role = any (array['staff'::text, 'hod'::text, 'principal'::text, 'hr'::text, 'non_teaching'::text, 'non_academic'::text]));

create table if not exists public.custom_criteria (
  user_id uuid not null references public.staff_profiles (id) on delete cascade,
  academic_year text not null,
  item_id text not null,
  title text not null,
  max_marks integer not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, academic_year, item_id),
  constraint custom_criteria_title_check check (char_length(trim(title)) between 1 and 200),
  constraint custom_criteria_max_marks_check check (max_marks >= 1 and max_marks <= 1000)
);

alter table public.custom_criteria enable row level security;

grant select, insert, update, delete on public.custom_criteria to authenticated;
grant select, insert, update, delete on public.custom_criteria to service_role;

drop policy if exists custom_criteria_select on public.custom_criteria;
create policy custom_criteria_select
  on public.custom_criteria
  for select
  to authenticated
  using ((select private.can_view_staff(user_id)));

drop policy if exists custom_criteria_insert on public.custom_criteria;
create policy custom_criteria_insert
  on public.custom_criteria
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.my_role()) in ('non_teaching', 'non_academic')
    and private.phase_open(academic_year, 'achievement')
  );

drop policy if exists custom_criteria_update on public.custom_criteria;
create policy custom_criteria_update
  on public.custom_criteria
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.my_role()) in ('non_teaching', 'non_academic')
    and private.phase_open(academic_year, 'achievement')
  )
  with check (
    user_id = (select auth.uid())
    and (select private.my_role()) in ('non_teaching', 'non_academic')
    and private.phase_open(academic_year, 'achievement')
  );

drop policy if exists custom_criteria_delete on public.custom_criteria;
create policy custom_criteria_delete
  on public.custom_criteria
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.my_role()) in ('non_teaching', 'non_academic')
    and private.phase_open(academic_year, 'achievement')
  );

drop policy if exists entries_delete on public.appraisal_entries;
create policy entries_delete
  on public.appraisal_entries
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.my_role()) in ('non_teaching', 'non_academic')
    and private.phase_open(academic_year, 'achievement')
  );

create or replace function private.can_view_staff(target uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select target = (select auth.uid())
    or case private.my_role()
      when 'hr' then true
      when 'principal' then exists (
        select 1 from public.staff_profiles s
        where s.id = target and s.role in ('staff', 'hod', 'non_teaching', 'non_academic')
      )
      when 'hod' then exists (
        select 1 from public.staff_profiles s
        where s.id = target
          and s.reports_to = (select auth.uid())
          and s.role in ('staff', 'non_teaching')
      )
      else false
    end
$$;

create or replace function private.enforce_custom_criterion()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if tg_op = 'UPDATE' and new.max_marks < old.max_marks then
    if exists (
      select 1
      from public.appraisal_entries e
      where e.user_id = new.user_id
        and e.academic_year = new.academic_year
        and e.item_id = new.item_id
        and (
          e.achievement_score > new.max_marks
          or e.hod_score > new.max_marks
          or e.principal_score > new.max_marks
        )
    ) then
      raise exception 'Max marks is below a score already entered';
    end if;
  end if;
  new.title := trim(new.title);
  return new;
end
$$;

drop trigger if exists custom_criteria_rules on public.custom_criteria;
create trigger custom_criteria_rules
  before insert or update on public.custom_criteria
  for each row execute function private.enforce_custom_criterion();

create or replace function private.enforce_entry_rules()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_role text := private.my_role();
  v_old public.appraisal_entries;
  v_max numeric;
  v_subject_role text;
begin
  if tg_op = 'UPDATE' then v_old := old; end if;
  if v_role is null then raise exception 'Not allowed'; end if;
  new.updated_at := now();

  if v_role = 'hr' then
    raise exception 'HR has read-only access to appraisal entries';
  end if;

  select role into v_subject_role from public.staff_profiles where id = new.user_id;

  if new.user_id = (select auth.uid()) then
    if v_role = 'principal' then raise exception 'Not allowed'; end if;
    if new.hod_score is distinct from v_old.hod_score
       or new.principal_score is distinct from v_old.principal_score then
      raise exception 'Scores are entered by the reviewers, not by you';
    end if;
    if v_subject_role in ('non_teaching', 'non_academic') then
      if new.goal_setting is not null
         or new.mid_course_text is not null
         or new.achievement_text is not null then
        raise exception 'Not allowed';
      end if;
      if new.achievement_score is distinct from v_old.achievement_score
         and not private.phase_open(new.academic_year, 'achievement') then
        raise exception 'Self score is currently locked';
      end if;
    else
      if new.goal_setting is distinct from v_old.goal_setting
         and not private.phase_open(new.academic_year, 'goal_setting') then
        raise exception 'Goal setting is currently locked';
      end if;
      if new.mid_course_text is distinct from v_old.mid_course_text
         and not private.phase_open(new.academic_year, 'mid_course') then
        raise exception 'Mid-course review is currently locked';
      end if;
      if (new.achievement_score is distinct from v_old.achievement_score
          or new.achievement_text is distinct from v_old.achievement_text)
         and not private.phase_open(new.academic_year, 'achievement') then
        raise exception 'Goal achievement is currently locked';
      end if;
    end if;
  elsif v_role = 'hod' then
    if not private.can_view_staff(new.user_id) then raise exception 'Not allowed'; end if;
    if v_subject_role = 'non_academic' then raise exception 'Not allowed'; end if;
    if new.goal_setting is distinct from v_old.goal_setting
       or new.mid_course_text is distinct from v_old.mid_course_text
       or new.achievement_score is distinct from v_old.achievement_score
       or new.achievement_text is distinct from v_old.achievement_text
       or new.principal_score is distinct from v_old.principal_score then
      raise exception 'The HOD can only change the HOD score';
    end if;
    if new.hod_score is distinct from v_old.hod_score
       and not private.phase_open(new.academic_year, 'hod_review') then
      raise exception 'HOD review is currently locked';
    end if;
  elsif v_role = 'principal' then
    if not private.can_view_staff(new.user_id) then raise exception 'Not allowed'; end if;
    if new.goal_setting is distinct from v_old.goal_setting
       or new.mid_course_text is distinct from v_old.mid_course_text
       or new.achievement_score is distinct from v_old.achievement_score
       or new.achievement_text is distinct from v_old.achievement_text
       or new.hod_score is distinct from v_old.hod_score then
      raise exception 'The Principal can only change the Principal score';
    end if;
    if new.principal_score is distinct from v_old.principal_score
       and not private.phase_open(new.academic_year, 'principal_review') then
      raise exception 'Principal review is currently locked';
    end if;
  else
    raise exception 'Not allowed';
  end if;

  if v_subject_role in ('non_teaching', 'non_academic') then
    if v_subject_role = 'non_academic' and new.hod_score is not null then
      raise exception 'Non-academic faculty has no HOD score';
    end if;
    select c.max_marks into v_max
    from public.custom_criteria c
    where c.user_id = new.user_id
      and c.academic_year = new.academic_year
      and c.item_id = new.item_id;
    if v_max is null then
      raise exception 'This criterion does not exist';
    end if;
    if new.achievement_score is not null
       and (tg_op = 'INSERT' or new.achievement_score is distinct from v_old.achievement_score) then
      if new.achievement_score < 0 or new.achievement_score > v_max then
        raise exception 'Self score must be from 0 to %', v_max;
      end if;
    end if;
    if new.hod_score is not null
       and (tg_op = 'INSERT' or new.hod_score is distinct from v_old.hod_score) then
      if new.hod_score < 0 or new.hod_score > v_max then
        raise exception 'HOD score must be from 0 to %', v_max;
      end if;
    end if;
    if new.principal_score is not null
       and (tg_op = 'INSERT' or new.principal_score is distinct from v_old.principal_score) then
      if new.principal_score < 0 or new.principal_score > v_max then
        raise exception 'Principal score must be from 0 to %', v_max;
      end if;
    end if;
    return new;
  end if;

  select l.max_score into v_max
  from public.kra_limits l
  join public.staff_profiles p on p.designation = l.designation
  where p.id = new.user_id and l.item_id = new.item_id and l.academic_year = new.academic_year;
  if v_max is null then
    if tg_op = 'INSERT' then
      raise exception 'This item is not part of the appraisal form for this designation';
    end if;
    return new;
  end if;

  if new.goal_setting is not null
     and (tg_op = 'INSERT' or new.goal_setting is distinct from v_old.goal_setting) then
    if new.goal_setting <> trunc(new.goal_setting) or new.goal_setting < 1 or new.goal_setting > v_max then
      raise exception 'Goal setting must be a whole number from 1 to %', v_max;
    end if;
  end if;
  if new.achievement_score is not null
     and (tg_op = 'INSERT' or new.achievement_score is distinct from v_old.achievement_score) then
    if new.achievement_score < 0 or new.achievement_score > v_max then
      raise exception 'Goal achievement must be from 0 to %', v_max;
    end if;
  end if;
  if new.hod_score is not null
     and (tg_op = 'INSERT' or new.hod_score is distinct from v_old.hod_score) then
    if new.hod_score < 0 or new.hod_score > v_max then
      raise exception 'HOD score must be from 0 to %', v_max;
    end if;
  end if;
  if new.principal_score is not null
     and (tg_op = 'INSERT' or new.principal_score is distinct from v_old.principal_score) then
    if new.principal_score < 0 or new.principal_score > v_max then
      raise exception 'Principal score must be from 0 to %', v_max;
    end if;
  end if;
  return new;
end
$function$;

create or replace function public.appraiser_and_reviewer(p_user_id uuid)
returns table(appraiser_name text, reviewer_name text)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_target record;
  v_principal text;
  v_appraiser text;
begin
  if p_user_id is null then
    return;
  end if;
  if p_user_id <> (select auth.uid())
     and not private.can_view_staff(p_user_id)
     and private.my_role() is distinct from 'hr' then
    raise exception 'Not allowed';
  end if;

  select role, designation, department, reports_to
    into v_target
  from public.staff_profiles
  where id = p_user_id;

  if not found then
    return;
  end if;

  select name into v_principal
  from public.staff_profiles
  where role = 'principal'
  order by created_at asc
  limit 1;

  if v_target.role = 'hod' then
    v_appraiser := v_principal;
  elsif v_target.role in ('staff', 'non_teaching') then
    select name into v_appraiser
    from public.staff_profiles
    where role = 'hod'
      and department = v_target.department
    order by (id = v_target.reports_to) desc, created_at asc
    limit 1;

    if v_appraiser is null and v_target.reports_to is not null then
      select name into v_appraiser
      from public.staff_profiles
      where id = v_target.reports_to;
    end if;
  elsif v_target.role = 'non_academic' then
    v_appraiser := v_principal;
  else
    v_appraiser := null;
  end if;

  appraiser_name := v_appraiser;
  reviewer_name := v_principal;
  return next;
end
$function$;

create or replace function public.hr_update_staff(
  p_id uuid,
  p_name text,
  p_designation text,
  p_department text,
  p_mobile text,
  p_date_of_joining date,
  p_role text,
  p_reports_to uuid
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if private.my_role() is distinct from 'hr' then raise exception 'Not allowed'; end if;
  if p_role not in ('staff', 'hod', 'principal', 'non_teaching', 'non_academic') then
    raise exception 'Role must be staff, hod, principal, non_teaching or non_academic';
  end if;
  if not exists (select 1 from public.staff_profiles where id = p_id and role <> 'hr') then
    raise exception 'Staff member not found';
  end if;
  if p_role in ('staff', 'hod')
     and not exists (select 1 from public.kra_limits where designation = trim(p_designation)) then
    raise exception 'Choose a designation that has an appraisal form';
  end if;
  if p_reports_to is not null then
    if p_reports_to = p_id then raise exception 'A person cannot report to themselves'; end if;
    if not exists (select 1 from public.staff_profiles where id = p_reports_to and role in ('hod', 'principal')) then
      raise exception 'Reports-to must be an HOD or the Principal';
    end if;
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Name is required'; end if;
  update public.staff_profiles set
    name = trim(p_name),
    designation = nullif(trim(p_designation), ''),
    department = nullif(trim(p_department), ''),
    mobile = nullif(trim(p_mobile), ''),
    date_of_joining = p_date_of_joining,
    role = p_role,
    reports_to = p_reports_to
  where id = p_id;
end
$function$;
