create or replace function public.admin_delete_event(p_event_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;

  update public.events
  set deleted_at = now(), active = false, registration_open = false, updated_at = now()
  where id = p_event_id and deleted_at is null;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;

  insert into public.audit_log(administrator_user_id, action, entity, entity_id)
  values(auth.uid(), 'delete_event', 'event', p_event_id);
end $$;

revoke all on function public.admin_delete_event(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_event(uuid) to authenticated;

create or replace function public.register_for_shift(
  p_shift_id uuid,
  p_first_name text,
  p_last_name text,
  p_cancel_token_hash text
) returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_shift public.shifts%rowtype;
  v_event public.events%rowtype;
  v_day public.event_days%rowtype;
  v_normalized text;
  v_id uuid;
begin
  if p_first_name is null or p_last_name is null
     or char_length(btrim(p_first_name))=0 or char_length(btrim(p_last_name))=0
     or char_length(p_first_name)>80 or char_length(p_last_name)>80
     or p_first_name ~ '[[:cntrl:]]' or p_last_name ~ '[[:cntrl:]]'
  then raise exception 'INVALID_INPUT'; end if;
  if p_cancel_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_TOKEN'; end if;

  select * into v_shift from public.shifts where id=p_shift_id and deleted_at is null for update;
  if v_shift.id is null then raise exception 'SHIFT_NOT_ACTIVE'; end if;
  select * into v_day from public.event_days where id=v_shift.event_day_id and deleted_at is null;
  if v_day.id is null then raise exception 'EVENT_NOT_FOUND'; end if;
  select * into v_event from public.events where id=v_day.event_id and deleted_at is null for share;
  if v_event.id is null then raise exception 'EVENT_NOT_FOUND'; end if;
  if v_event.status <> 'published' then raise exception 'EVENT_NOT_PUBLISHED'; end if;
  if not v_event.active then raise exception 'EVENT_NOT_ACTIVE'; end if;
  if not v_event.registration_open or not v_shift.registration_open then raise exception 'REGISTRATION_CLOSED'; end if;
  if not v_shift.active then raise exception 'SHIFT_NOT_ACTIVE'; end if;

  v_normalized := public.normalized_name(p_first_name,p_last_name);
  if (select count(*) from public.registrations where shift_id=p_shift_id) >= v_shift.capacity
  then raise exception 'SHIFT_FULL'; end if;
  if exists(select 1 from public.registrations where shift_id=p_shift_id and normalized_name=v_normalized)
  then raise exception 'DUPLICATE_REGISTRATION'; end if;

  insert into public.registrations(shift_id,first_name,last_name,normalized_name,cancel_token_hash)
  values(p_shift_id,btrim(p_first_name),btrim(p_last_name),v_normalized,p_cancel_token_hash)
  returning id into v_id;
  return v_id;
end $$;
