begin;

create table public.donation_requests (
  id uuid primary key default gen_random_uuid(),
  event_day_id uuid not null references public.event_days(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  start_time time not null,
  end_time time not null,
  capacity integer not null check (capacity > 0),
  registration_open boolean not null default true,
  deleted_at timestamptz,
  check (end_time > start_time)
);

create table public.donation_pledges (
  id uuid primary key default gen_random_uuid(),
  donation_request_id uuid not null references public.donation_requests(id) on delete restrict,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 80),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 80),
  item_description text not null check (char_length(btrim(item_description)) between 1 and 160),
  cancel_token_hash text not null unique check (cancel_token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);

create index donation_requests_day_idx on public.donation_requests(event_day_id);
create index donation_pledges_request_idx on public.donation_pledges(donation_request_id);
alter table public.donation_requests enable row level security;
alter table public.donation_pledges enable row level security;
revoke all on public.donation_requests, public.donation_pledges from public, anon, authenticated;

create function public.get_public_donations(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare v_event_id uuid;
begin
  select id into v_event_id from public.events
  where slug=p_slug and status='published' and active and deleted_at is null;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',q.id,'event_day_id',q.event_day_id,'name',q.name,'description',q.description,
      'start_time',q.start_time,'end_time',q.end_time,'capacity',q.capacity,
      'registration_open',q.registration_open,
      'count',(select count(*) from public.donation_pledges p where p.donation_request_id=q.id),
      'donors',(select coalesce(jsonb_agg(jsonb_build_object(
        'first_name',p.first_name,'last_name',p.last_name,'item_description',p.item_description
      ) order by p.created_at,p.id),'[]'::jsonb) from public.donation_pledges p where p.donation_request_id=q.id)
    ) order by d.date,q.start_time,q.name,q.id),'[]'::jsonb)
    from public.donation_requests q join public.event_days d on d.id=q.event_day_id
    where d.event_id=v_event_id and d.deleted_at is null and q.deleted_at is null
  );
end $$;

create function public.register_donation(
  p_request_id uuid,p_first_name text,p_last_name text,p_item_description text,p_cancel_token_hash text
) returns uuid language plpgsql security definer set search_path = public
as $$
declare v_request public.donation_requests%rowtype; v_event public.events%rowtype; v_id uuid;
begin
  if p_first_name is null or p_last_name is null or p_item_description is null
    or char_length(btrim(p_first_name)) not between 1 and 80
    or char_length(btrim(p_last_name)) not between 1 and 80
    or char_length(btrim(p_item_description)) not between 1 and 160
    or (p_first_name || p_last_name || p_item_description) ~ '[[:cntrl:]]'
  then raise exception 'INVALID_INPUT'; end if;
  if p_cancel_token_hash is null or p_cancel_token_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'INVALID_TOKEN'; end if;

  select * into v_request from public.donation_requests
  where id=p_request_id and deleted_at is null for update;
  if not found then raise exception 'DONATION_NOT_FOUND'; end if;
  select e.* into v_event from public.events e join public.event_days d on d.event_id=e.id
  where d.id=v_request.event_day_id and d.deleted_at is null and e.deleted_at is null
  for share of e,d;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if v_event.status <> 'published' or not v_event.active then raise exception 'EVENT_NOT_ACTIVE'; end if;
  if not v_event.registration_open or not v_request.registration_open then raise exception 'REGISTRATION_CLOSED'; end if;
  if (select count(*) from public.donation_pledges where donation_request_id=p_request_id) >= v_request.capacity
  then raise exception 'DONATION_FULL'; end if;

  insert into public.donation_pledges(donation_request_id,first_name,last_name,item_description,cancel_token_hash)
  values(p_request_id,btrim(p_first_name),btrim(p_last_name),btrim(p_item_description),p_cancel_token_hash)
  returning id into v_id;
  return v_id;
end $$;

create function public.get_donation_cancellation_details(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare v_details jsonb;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_TOKEN'; end if;
  select jsonb_build_object('event_name',e.name,'date',d.date,'label',d.label,
    'shift_name',q.name,'start_time',q.start_time,'end_time',q.end_time,'item_description',p.item_description)
  into v_details from public.donation_pledges p
  join public.donation_requests q on q.id=p.donation_request_id
  join public.event_days d on d.id=q.event_day_id join public.events e on e.id=d.event_id
  where p.cancel_token_hash=p_token_hash;
  if not found then raise exception 'INVALID_TOKEN'; end if;
  return v_details;
end $$;

create function public.cancel_donation(p_token_hash text)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_TOKEN'; end if;
  delete from public.donation_pledges where cancel_token_hash=p_token_hash;
  if not found then raise exception 'INVALID_TOKEN'; end if;
  return true;
end $$;

create function public.admin_list_donations(p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',q.id,'event_day_id',q.event_day_id,'name',q.name,'description',q.description,
      'date',d.date,'start_time',q.start_time,'end_time',q.end_time,
      'capacity',q.capacity,'registration_open',q.registration_open,
      'pledges',(select coalesce(jsonb_agg(jsonb_build_object(
        'id',p.id,'first_name',p.first_name,'last_name',p.last_name,
        'item_description',p.item_description,'created_at',p.created_at
      ) order by p.last_name,p.first_name,p.created_at,p.id),'[]'::jsonb)
      from public.donation_pledges p where p.donation_request_id=q.id)
    ) order by d.date,q.start_time,q.name,q.id),'[]'::jsonb)
    from public.donation_requests q join public.event_days d on d.id=q.event_day_id
    join public.events e on e.id=d.event_id
    where e.id=p_event_id and e.deleted_at is null and d.deleted_at is null and q.deleted_at is null
  );
end $$;

create function public.admin_upsert_donation(
  p_id uuid,p_day_id uuid,p_name text,p_description text,p_start time,p_end time,
  p_capacity integer,p_registration_open boolean
) returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_day_id uuid;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 160
    or p_description is null or char_length(p_description)>2000
    or p_start is null or p_end is null or p_end<=p_start
    or p_capacity is null or p_capacity<1 or p_registration_open is null
  then raise exception 'INVALID_INPUT'; end if;
  if p_id is not null then
    select event_day_id into v_day_id from public.donation_requests
    where id=p_id and deleted_at is null for update;
    if not found then raise exception 'DONATION_NOT_FOUND'; end if;
    if v_day_id is distinct from p_day_id then raise exception 'INVALID_INPUT'; end if;
    if p_capacity < (select count(*) from public.donation_pledges where donation_request_id=p_id)
    then raise exception 'CAPACITY_BELOW_REGISTRATIONS'; end if;
  end if;
  perform e.id from public.events e join public.event_days d on d.event_id=e.id
  where d.id=p_day_id and d.deleted_at is null and e.deleted_at is null for share of e,d;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if p_id is null then
    insert into public.donation_requests(event_day_id,name,description,start_time,end_time,capacity,registration_open)
    values(p_day_id,btrim(p_name),p_description,p_start,p_end,p_capacity,p_registration_open)
    returning id into v_id;
  else
    update public.donation_requests set name=btrim(p_name),description=p_description,
      start_time=p_start,end_time=p_end,capacity=p_capacity,registration_open=p_registration_open
    where id=p_id returning id into v_id;
  end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'upsert_donation','donation_request',v_id);
  return v_id;
end $$;

create function public.admin_delete_donation(p_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  perform id from public.donation_requests where id=p_id and deleted_at is null for update;
  if not found then raise exception 'DONATION_NOT_FOUND'; end if;
  if exists(select 1 from public.donation_pledges where donation_request_id=p_id)
  then raise exception 'DONATION_HAS_PLEDGES'; end if;
  update public.donation_requests set deleted_at=now(),registration_open=false where id=p_id;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'delete_donation','donation_request',p_id);
  return true;
end $$;

create function public.admin_delete_donation_pledge(p_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  delete from public.donation_pledges where id=p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'delete_donation_pledge','donation_pledge',p_id);
  return true;
end $$;

revoke all on function public.get_public_donations(text),
  public.register_donation(uuid,text,text,text,text), public.get_donation_cancellation_details(text),
  public.cancel_donation(text), public.admin_list_donations(uuid),
  public.admin_upsert_donation(uuid,uuid,text,text,time,time,integer,boolean),
  public.admin_delete_donation(uuid), public.admin_delete_donation_pledge(uuid)
from public, anon, authenticated;
grant execute on function public.get_public_donations(text),
  public.register_donation(uuid,text,text,text,text),public.get_donation_cancellation_details(text),
  public.cancel_donation(text) to anon, authenticated;
grant execute on function public.admin_list_donations(uuid),
  public.admin_upsert_donation(uuid,uuid,text,text,time,time,integer,boolean),
  public.admin_delete_donation(uuid),public.admin_delete_donation_pledge(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
