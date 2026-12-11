create extension if not exists pgcrypto;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  active boolean not null default true,
  registration_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.event_days (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  date date not null,
  label text check (label is null or char_length(label) <= 160),
  sort_order integer not null default 0 check (sort_order >= 0),
  deleted_at timestamptz,
  unique(event_id, date)
);

create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  event_day_id uuid not null references public.event_days(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 160),
  start_time time not null,
  end_time time not null,
  capacity integer not null check (capacity > 0),
  active boolean not null default true,
  registration_open boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  deleted_at timestamptz,
  check (end_time > start_time)
);

create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete restrict,
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null check (char_length(last_name) between 1 and 80),
  normalized_name text not null check (char_length(normalized_name) between 1 and 161),
  cancel_token_hash text not null check (cancel_token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique(shift_id, normalized_name),
  unique(cancel_token_hash)
);

create table if not exists public.administrators (
  user_id uuid primary key references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  administrator_user_id uuid not null,
  action text not null,
  entity text not null,
  entity_id uuid,
  changes jsonb,
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;
alter table public.event_days enable row level security;
alter table public.shifts enable row level security;
alter table public.registrations enable row level security;
alter table public.administrators enable row level security;
alter table public.audit_log enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.administrators where user_id = auth.uid()) $$;

create or replace function public.normalized_name(p_first text, p_last text)
returns text language sql immutable strict
as $$ select lower(trim(regexp_replace((btrim(p_first) || ' ' || btrim(p_last)), '\s+', ' ', 'g'))) $$;

create or replace function public.get_public_event(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare v_event jsonb;
begin
  select jsonb_build_object(
    'event', jsonb_build_object('id',e.id,'name',e.name,'slug',e.slug,'description',e.description,
      'registration_open',e.registration_open,'status',e.status),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',d.id,'date',d.date,'label',d.label,
        'shifts',coalesce((
          select jsonb_agg(jsonb_build_object(
            'id',s.id,'name',s.name,'start_time',s.start_time,'end_time',s.end_time,
            'capacity',s.capacity,'active',s.active,'registration_open',s.registration_open,
            'count', (select count(*) from public.registrations r where r.shift_id=s.id),
            'helpers', (select coalesce(jsonb_agg(jsonb_build_object('first_name',r.first_name,'last_name',r.last_name)
              order by r.last_name,r.first_name,r.created_at), '[]'::jsonb)
              from public.registrations r where r.shift_id=s.id)
          ) order by s.start_time,s.sort_order,s.name) from public.shifts s
          where s.event_day_id=d.id and s.deleted_at is null
        ), '[]'::jsonb)
      ) order by d.date,d.sort_order) from public.event_days d
      where d.event_id=e.id and d.deleted_at is null
    ), '[]'::jsonb)
  ) into v_event
  from public.events e
  where e.slug=p_slug and e.status='published' and e.active=true and e.deleted_at is null;
  if v_event is null then raise exception 'EVENT_NOT_FOUND'; end if;
  return v_event;
end $$;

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
  select * into v_event from public.events where id=v_day.event_id and deleted_at is null;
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

create or replace function public.get_cancellation_details(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare v jsonb;
begin
  if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_TOKEN'; end if;
  select jsonb_build_object(
    'event_name',e.name,'date',d.date,'label',d.label,'shift_name',s.name,
    'start_time',s.start_time,'end_time',s.end_time
  ) into v
  from public.registrations r
  join public.shifts s on s.id=r.shift_id
  join public.event_days d on d.id=s.event_day_id
  join public.events e on e.id=d.event_id
  where r.cancel_token_hash=p_token_hash;
  if v is null then raise exception 'INVALID_TOKEN'; end if;
  return v;
end $$;

create or replace function public.cancel_registration(p_token_hash text)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_count integer;
begin
  if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_TOKEN'; end if;
  delete from public.registrations where cancel_token_hash=p_token_hash;
  get diagnostics v_count=row_count;
  if v_count <> 1 then raise exception 'INVALID_TOKEN'; end if;
  return true;
end $$;

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public;
grant execute on function public.get_public_event(text) to anon, authenticated;
grant execute on function public.register_for_shift(uuid,text,text,text) to anon, authenticated;
grant execute on function public.get_cancellation_details(text) to anon, authenticated;
grant execute on function public.cancel_registration(text) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.admin_list_events()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'name',e.name,'slug',e.slug,'description',e.description,'status',e.status,
    'active',e.active,'registration_open',e.registration_open,'created_at',e.created_at
  ) order by e.created_at desc),'[]'::jsonb) from public.events e where e.deleted_at is null);
end $$;

create or replace function public.admin_upsert_event(p_id uuid, p_name text, p_slug text,
  p_description text, p_status text, p_active boolean, p_registration_open boolean)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if char_length(btrim(p_name))=0 or char_length(p_name)>160
     or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
     or p_status not in ('draft','published','archived')
  then raise exception 'INVALID_INPUT'; end if;
  if p_id is null then
    insert into public.events(name,slug,description,status,active,registration_open)
    values(btrim(p_name),lower(p_slug),coalesce(p_description,''),p_status,p_active,p_registration_open)
    returning id into v_id;
  else
    update public.events set name=btrim(p_name),slug=lower(p_slug),description=coalesce(p_description,''),
      status=p_status,active=p_active,registration_open=p_registration_open,updated_at=now()
    where id=p_id and deleted_at is null returning id into v_id;
  end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'upsert_event','event',v_id);
  return v_id;
end $$;

create or replace function public.admin_upsert_day(p_id uuid,p_event_id uuid,p_date date,p_label text,p_sort_order integer)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if p_sort_order<0 then raise exception 'INVALID_INPUT'; end if;
  if p_id is null then
    insert into public.event_days(event_id,date,label,sort_order)
    values(p_event_id,p_date,nullif(p_label,''),p_sort_order) returning id into v_id;
  else
    update public.event_days set event_id=p_event_id,date=p_date,label=nullif(p_label,''),
      sort_order=p_sort_order where id=p_id and deleted_at is null returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.admin_upsert_shift(p_id uuid,p_day_id uuid,p_name text,p_start time,p_end time,
  p_capacity integer,p_active boolean,p_registration_open boolean,p_sort_order integer)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if char_length(btrim(p_name))=0 or p_capacity<1 or p_end<=p_start or p_sort_order<0
  then raise exception 'INVALID_INPUT'; end if;
  if p_id is null then
    insert into public.shifts(event_day_id,name,start_time,end_time,capacity,active,registration_open,sort_order)
    values(p_day_id,btrim(p_name),p_start,p_end,p_capacity,p_active,p_registration_open,p_sort_order)
    returning id into v_id;
  else
    if p_capacity < (select count(*) from public.registrations r where r.shift_id=p_id)
    then raise exception 'CAPACITY_BELOW_REGISTRATIONS'; end if;
    update public.shifts set event_day_id=p_day_id,name=btrim(p_name),start_time=p_start,end_time=p_end,
      capacity=p_capacity,active=p_active,registration_open=p_registration_open,sort_order=p_sort_order
    where id=p_id and deleted_at is null returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.admin_list_registrations(p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',r.id,'first_name',r.first_name,'last_name',r.last_name,'created_at',r.created_at,
    'shift_id',s.id,'shift_name',s.name,'date',d.date,'start_time',s.start_time,'end_time',s.end_time
  ) order by d.date,s.start_time,r.last_name,r.first_name),'[]'::jsonb)
  from public.registrations r
  join public.shifts s on s.id=r.shift_id
  join public.event_days d on d.id=s.event_day_id
  where d.event_id=p_event_id);
end $$;

create or replace function public.admin_delete_registration(p_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_count integer;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  delete from public.registrations where id=p_id;
  get diagnostics v_count=row_count;
  if v_count<>1 then raise exception 'NOT_FOUND'; end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'delete_registration','registration',p_id);
  return true;
end $$;

create or replace function public.admin_soft_delete_shift(p_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_count integer;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  select count(*) into v_count from public.registrations where shift_id=p_id;
  if v_count>0 then raise exception 'SHIFT_HAS_REGISTRATIONS'; end if;
  update public.shifts set deleted_at=now() where id=p_id and deleted_at is null;
  get diagnostics v_count=row_count;
  return v_count=1;
end $$;

create or replace function public.admin_get_event_details(p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  return (
    select jsonb_build_object(
      'event',jsonb_build_object('id',e.id,'name',e.name,'slug',e.slug,'description',e.description,
        'status',e.status,'active',e.active,'registration_open',e.registration_open),
      'days',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',d.id,'date',d.date,'label',d.label,'sort_order',d.sort_order,
          'shifts',coalesce((
            select jsonb_agg(jsonb_build_object(
              'id',s.id,'name',s.name,'start_time',s.start_time,'end_time',s.end_time,
              'capacity',s.capacity,'active',s.active,'registration_open',s.registration_open,
              'sort_order',s.sort_order,'count',
              (select count(*) from public.registrations r where r.shift_id=s.id)
            ) order by s.start_time,s.sort_order) from public.shifts s
            where s.event_day_id=d.id and s.deleted_at is null
          ),'[]'::jsonb)
        ) order by d.date,d.sort_order) from public.event_days d
        where d.event_id=e.id and d.deleted_at is null
      ),'[]'::jsonb)
    ) from public.events e where e.id=p_event_id and e.deleted_at is null
  );
end $$;

create or replace function public.admin_update_registration(
  p_id uuid,p_first_name text,p_last_name text,p_shift_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_shift public.shifts%rowtype; v_normalized text; v_count integer;
begin
  if not public.is_admin() then raise exception 'UNAUTHORIZED'; end if;
  if char_length(btrim(p_first_name))=0 or char_length(btrim(p_last_name))=0
     or char_length(p_first_name)>80 or char_length(p_last_name)>80
  then raise exception 'INVALID_INPUT'; end if;
  select * into v_shift from public.shifts where id=p_shift_id and deleted_at is null for update;
  if v_shift.id is null then raise exception 'SHIFT_NOT_ACTIVE'; end if;
  select count(*) into v_count from public.registrations where shift_id=p_shift_id and id<>p_id;
  if v_count>=v_shift.capacity then raise exception 'SHIFT_FULL'; end if;
  v_normalized:=public.normalized_name(p_first_name,p_last_name);
  if exists(select 1 from public.registrations where shift_id=p_shift_id and normalized_name=v_normalized and id<>p_id)
  then raise exception 'DUPLICATE_REGISTRATION'; end if;
  update public.registrations set first_name=btrim(p_first_name),last_name=btrim(p_last_name),
    normalized_name=v_normalized,shift_id=p_shift_id where id=p_id;
  get diagnostics v_count=row_count;
  if v_count<>1 then raise exception 'NOT_FOUND'; end if;
  insert into public.audit_log(administrator_user_id,action,entity,entity_id)
  values(auth.uid(),'update_registration','registration',p_id);
  return true;
end $$;

grant execute on function public.admin_list_events() to authenticated;
grant execute on function public.admin_upsert_event(uuid,text,text,text,text,boolean,boolean) to authenticated;
grant execute on function public.admin_upsert_day(uuid,uuid,date,text,integer) to authenticated;
grant execute on function public.admin_upsert_shift(uuid,uuid,text,time,time,integer,boolean,boolean,integer) to authenticated;
grant execute on function public.admin_list_registrations(uuid) to authenticated;
grant execute on function public.admin_delete_registration(uuid) to authenticated;
grant execute on function public.admin_soft_delete_shift(uuid) to authenticated;
grant execute on function public.admin_get_event_details(uuid) to authenticated;
grant execute on function public.admin_update_registration(uuid,text,text,uuid) to authenticated;
