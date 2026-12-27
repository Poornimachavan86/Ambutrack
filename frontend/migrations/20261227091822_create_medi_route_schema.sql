create table public.profiles (
  id text primary key references auth."user"(id) on delete cascade,
  role text not null default 'patient'
    check (role in ('patient', 'admin', 'driver', 'hospital')),
  ambulance_id text,
  hospital_id bigint,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles for select
  to authenticated using (id = (select auth.uid()));

create policy "profiles_insert_patient" on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()) and role = 'patient');

grant select, insert on public.profiles to authenticated;

create table public.ambulances (
  ambulance_id text primary key,
  status text not null default 'available'
    check (status in ('available', 'assigned', 'maintenance', 'offline')),
  latitude double precision,
  longitude double precision,
  speed double precision not null default 0,
  battery double precision not null default 100
    check (battery between 0 and 100),
  gps_accuracy double precision,
  last_seen timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ambulances enable row level security;

create policy "ambulances_admin_select" on public.ambulances for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "ambulances_driver_select" on public.ambulances for select
  to authenticated using (
    ambulance_id = (
      select p.ambulance_id
      from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  );

grant select on public.ambulances to authenticated;

create table public.ambulance_telemetry (
  id bigint generated always as identity primary key,
  ambulance_id text not null,
  latitude double precision not null,
  longitude double precision not null,
  speed double precision not null default 0,
  battery double precision not null default 100,
  gps_accuracy double precision,
  recorded_at timestamptz not null default now()
);

alter table public.ambulance_telemetry enable row level security;

create policy "telemetry_admin_select" on public.ambulance_telemetry for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

grant select on public.ambulance_telemetry to authenticated;

create table public.hospitals (
  id bigint generated always as identity primary key,
  name text not null unique,
  latitude double precision not null,
  longitude double precision not null,
  facilities text[] not null default '{}',
  capacity integer not null default 0,
  active boolean not null default true,
  is_simulated boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.hospitals enable row level security;

create policy "hospitals_admin_select" on public.hospitals for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "hospitals_own_select" on public.hospitals for select
  to authenticated using (
    id = (
      select p.hospital_id
      from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'hospital'
    )
  );

grant select on public.hospitals to authenticated;

create table public.emergencies (
  id bigint generated always as identity primary key,
  request_token text not null unique,
  patient_id text,
  latitude double precision not null,
  longitude double precision not null,
  category text not null default 'road_accident',
  description text not null default '',
  phone text,
  patient_count integer not null default 1,
  status text not null default 'pending'
    check (status in (
      'pending', 'dispatched', 'reached_incident',
      'patient_picked_up', 'reached_hospital', 'completed', 'cancelled'
    )),
  assigned_ambulance_id text references public.ambulances(ambulance_id),
  hospital_id bigint references public.hospitals(id),
  estimated_distance_km double precision,
  estimated_eta_minutes integer,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.emergencies enable row level security;

create policy "emergencies_patient_select" on public.emergencies for select
  to authenticated using (patient_id = (select auth.uid()));

create policy "emergencies_driver_select" on public.emergencies for select
  to authenticated using (
    assigned_ambulance_id = (
      select p.ambulance_id
      from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'driver'
    )
  );

create policy "emergencies_hospital_select" on public.emergencies for select
  to authenticated using (
    hospital_id = (
      select p.hospital_id
      from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'hospital'
    )
  );

create policy "emergencies_admin_select" on public.emergencies for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

grant select on public.emergencies to authenticated;

create table public.journey_events (
  id bigint generated always as identity primary key,
  emergency_id bigint not null references public.emergencies(id) on delete cascade,
  status text not null,
  actor_id text,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.journey_events enable row level security;

create policy "journey_admin_select" on public.journey_events for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "journey_assigned_select" on public.journey_events for select
  to authenticated using (
    exists (
      select 1
      from public.emergencies e
      join public.profiles p on p.ambulance_id = e.assigned_ambulance_id
      where e.id = emergency_id
        and p.id = (select auth.uid())
        and p.role = 'driver'
    )
  );

grant select on public.journey_events to authenticated;

create table public.hospital_responses (
  id bigint generated always as identity primary key,
  hospital_id bigint not null references public.hospitals(id),
  emergency_id bigint not null references public.emergencies(id) on delete cascade,
  response text not null check (response in ('accepted', 'rejected')),
  readiness text not null default 'pending'
    check (readiness in ('pending', 'preparing', 'ready')),
  updated_at timestamptz not null default now(),
  unique (hospital_id, emergency_id)
);

alter table public.hospital_responses enable row level security;

create policy "hospital_responses_admin_select" on public.hospital_responses for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "hospital_responses_own_select" on public.hospital_responses for select
  to authenticated using (
    hospital_id = (
      select p.hospital_id
      from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'hospital'
    )
  );

grant select on public.hospital_responses to authenticated;

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.audit_events enable row level security;

create policy "audit_admin_select" on public.audit_events for select
  to authenticated using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

grant select on public.audit_events to authenticated;

create schema private;

create table private.telemetry_keys (
  key text primary key,
  created_at timestamptz not null default now()
);

insert into private.telemetry_keys (key)
values ('replace-with-random-production-key')
on conflict do nothing;

create or replace function public.create_emergency_request(
  p_request_token text,
  p_latitude double precision,
  p_longitude double precision,
  p_category text default 'road_accident',
  p_description text default '',
  p_phone text default null,
  p_patient_count integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_emergency public.emergencies;
  v_ambulance public.ambulances;
  v_patient_id text;
begin
  if p_request_token is null or length(p_request_token) < 16 then
    raise exception 'Invalid request token' using errcode = '22023';
  end if;
  if p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Invalid coordinates' using errcode = '22023';
  end if;

  v_patient_id := auth.uid();

  insert into public.emergencies (
    request_token,
    patient_id,
    latitude,
    longitude,
    category,
    description,
    phone,
    patient_count
  )
  values (
    p_request_token,
    v_patient_id,
    p_latitude,
    p_longitude,
    p_category,
    p_description,
    p_phone,
    p_patient_count
  )
  returning * into v_emergency;

  select a.*
    into v_ambulance
    from public.ambulances a
   where a.status = 'available'
     and a.latitude is not null
     and a.longitude is not null
     and a.last_seen > now() - interval '2 minutes'
   order by
     6371 * 2 * asin(
       sqrt(
         power(sin(radians(a.latitude - p_latitude) / 2), 2)
         + cos(radians(p_latitude)) * cos(radians(a.latitude))
         * power(sin(radians(a.longitude - p_longitude) / 2), 2)
       )
     )
   limit 1
   for update skip locked;

  if found then
    update public.ambulances
       set status = 'assigned', updated_at = now()
     where ambulance_id = v_ambulance.ambulance_id
    returning * into v_ambulance;

    update public.emergencies
       set status = 'dispatched',
           assigned_ambulance_id = v_ambulance.ambulance_id,
           dispatched_at = now(),
           updated_at = now()
     where id = v_emergency.id
    returning * into v_emergency;

    insert into public.journey_events (emergency_id, status, actor_id, notes)
    values (
      v_emergency.id,
      'dispatched',
      'system',
      'Nearest eligible ambulance reserved atomically.'
    );
  end;

  return jsonb_build_object(
    'emergency', to_jsonb(v_emergency),
    'ambulance', case
      when v_ambulance.ambulance_id is null then null
      else to_jsonb(v_ambulance)
    end
  );
end;
$$;

grant execute on function public.create_emergency_request(
  text,
  double precision,
  double precision,
  text,
  text,
  text,
  integer
) to anon, authenticated;

create or replace function public.get_emergency_status(p_request_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'emergency', to_jsonb(e),
    'ambulance', to_jsonb(a)
  )
  from public.emergencies e
  left join public.ambulances a
    on a.ambulance_id = e.assigned_ambulance_id
  where e.request_token = p_request_token
  limit 1;
$$;

grant execute on function public.get_emergency_status(text) to anon, authenticated;

create or replace function public.record_ambulance_telemetry(
  p_key text,
  p_ambulance_id text,
  p_latitude double precision,
  p_longitude double precision,
  p_speed double precision,
  p_battery double precision,
  p_gps_accuracy double precision default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ambulance public.ambulances;
  v_telemetry public.ambulance_telemetry;
begin
  if not exists (
    select 1 from private.telemetry_keys k where k.key = p_key
  ) then
    raise exception 'Invalid telemetry key' using errcode = '42501';
  end if;

  insert into public.ambulances (
    ambulance_id,
    latitude,
    longitude,
    speed,
    battery,
    gps_accuracy,
    last_seen,
    updated_at
  )
  values (
    p_ambulance_id,
    p_latitude,
    p_longitude,
    p_speed,
    p_battery,
    p_gps_accuracy,
    now(),
    now()
  )
  on conflict (ambulance_id) do update
    set latitude = excluded.latitude,
        longitude = excluded.longitude,
        speed = excluded.speed,
        battery = excluded.battery,
        gps_accuracy = excluded.gps_accuracy,
        last_seen = excluded.last_seen,
        updated_at = excluded.updated_at
  returning * into v_ambulance;

  insert into public.ambulance_telemetry (
    ambulance_id,
    latitude,
    longitude,
    speed,
    battery,
    gps_accuracy
  )
  values (
    p_ambulance_id,
    p_latitude,
    p_longitude,
    p_speed,
    p_battery,
    p_gps_accuracy
  )
  returning * into v_telemetry;

  return jsonb_build_object(
    'ambulance', to_jsonb(v_ambulance),
    'telemetry', to_jsonb(v_telemetry)
  );
end;
$$;

grant execute on function public.record_ambulance_telemetry(
  text,
  text,
  double precision,
  double precision,
  double precision,
  double precision,
  double precision
) to anon;

insert into public.ambulances (
  ambulance_id,
  status,
  latitude,
  longitude,
  speed,
  battery,
  last_seen
)
select
  'AMB' || lpad(i::text, 3, '0'),
  'available',
  17.36 + ((i % 7) * 0.006),
  78.47 + ((i % 9) * 0.004),
  0,
  100,
  null
from generate_series(1, 25) i
on conflict (ambulance_id) do nothing;
