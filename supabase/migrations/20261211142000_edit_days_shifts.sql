begin;

create or replace function public.admin_upsert_day(
  p_id uuid,p_event_id uuid,p_date date,p_label text,p_sort_order integer
) returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_event_id uuid;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if p_date is null or p_sort_order is null or p_sort_order<0 or char_length(p_label)>160
  then raise exception 'INVALID_INPUT'; end if;

  if p_id is not null then
    select event_id into v_event_id from public.event_days
    where id=p_id and deleted_at is null for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    if v_event_id is distinct from p_event_id then raise exception 'INVALID_INPUT'; end if;
  end if;
  perform id from public.events where id=p_event_id and deleted_at is null for share;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;

  if p_id is null then
    insert into public.event_days(event_id,date,label,sort_order)
    values(p_event_id,p_date,nullif(btrim(p_label),''),p_sort_order) returning id into v_id;
  else
    update public.event_days set date=p_date,label=nullif(btrim(p_label),''),sort_order=p_sort_order
    where id=p_id returning id into v_id;
  end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'upsert_day','event_day',v_id);
  return v_id;
exception
  when unique_violation then raise exception 'DAY_DATE_EXISTS';
end $$;

create or replace function public.admin_upsert_shift(
  p_id uuid,p_day_id uuid,p_name text,p_start time,p_end time,
  p_capacity integer,p_active boolean,p_registration_open boolean,p_sort_order integer
) returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_old_day uuid; v_old_event uuid; v_event uuid;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 160
    or p_start is null or p_end is null or p_end<=p_start
    or p_capacity is null or p_capacity<1 or p_sort_order is null or p_sort_order<0
    or p_active is null or p_registration_open is null
  then raise exception 'INVALID_INPUT'; end if;

  if p_id is not null then
    -- Registrations lock this same row before checking capacity.
    select event_day_id into v_old_day from public.shifts
    where id=p_id and deleted_at is null for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    select event_id into v_old_event from public.event_days where id=v_old_day;
    if p_capacity < (select count(*) from public.registrations where shift_id=p_id)
    then raise exception 'CAPACITY_BELOW_REGISTRATIONS'; end if;
  end if;

  select event_id into v_event from public.event_days
  where id=p_day_id and deleted_at is null for share;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_id is not null and v_old_event is distinct from v_event then raise exception 'INVALID_INPUT'; end if;
  perform id from public.events where id=v_event and deleted_at is null for share;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;

  if p_id is null then
    insert into public.shifts(event_day_id,name,start_time,end_time,capacity,active,registration_open,sort_order)
    values(p_day_id,btrim(p_name),p_start,p_end,p_capacity,p_active,p_registration_open,p_sort_order)
    returning id into v_id;
  else
    update public.shifts set event_day_id=p_day_id,name=btrim(p_name),start_time=p_start,end_time=p_end,
      capacity=p_capacity,active=p_active,registration_open=p_registration_open,sort_order=p_sort_order
    where id=p_id returning id into v_id;
  end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'upsert_shift','shift',v_id);
  return v_id;
end $$;

revoke all on function public.admin_upsert_day(uuid,uuid,date,text,integer),
  public.admin_upsert_shift(uuid,uuid,text,time,time,integer,boolean,boolean,integer)
  from public, anon, authenticated;
grant execute on function public.admin_upsert_day(uuid,uuid,date,text,integer),
  public.admin_upsert_shift(uuid,uuid,text,time,time,integer,boolean,boolean,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
