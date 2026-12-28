create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.tracker_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and payload ?& array['version','clients','courses','calendar']
    and payload->>'version' = '3'
    and jsonb_typeof(payload->'clients') = 'array'
    and jsonb_typeof(payload->'courses') = 'array'
    and jsonb_typeof(payload->'calendar') = 'array'
  ),
  updated_at timestamptz not null default now()
);
alter table public.tracker_workspaces enable row level security;
revoke all on public.tracker_workspaces from public, anon, authenticated;
grant select on public.tracker_workspaces to authenticated;
grant update (revision, payload, updated_at) on public.tracker_workspaces to authenticated;

create policy "Read own tracker" on public.tracker_workspaces for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "Update own tracker" on public.tracker_workspaces for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- A snapshot keeps client renames, their course records, and bulk edits in one transaction.
create function public.save_course_tracker(expected_revision integer, new_payload jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  next_revision integer;
begin
  update public.tracker_workspaces
     set revision = revision + 1, payload = new_payload, updated_at = now()
   where owner_id = (select auth.uid()) and revision = expected_revision
   returning revision into next_revision;
  if not found then
    raise sqlstate 'PT409' using message = 'The workspace changed on another device. Load its latest version.';
  end if;
  return next_revision;
end;
$$;
revoke all on function public.save_course_tracker(integer,jsonb) from public, anon;
grant execute on function public.save_course_tracker(integer,jsonb) to authenticated;

-- Private imports are released only after Supabase Auth confirms the intended email.
create table private.tracker_imports (
  owner_email text primary key check (owner_email = lower(owner_email)),
  payload jsonb not null
);
revoke all on private.tracker_imports from public, anon, authenticated;
create function private.attach_course_tracker()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null then
    with pending as (
      delete from private.tracker_imports where owner_email = lower(new.email) returning payload
    )
    insert into public.tracker_workspaces (owner_id, payload)
      select new.id, payload from pending
      on conflict (owner_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.attach_course_tracker() from public, anon, authenticated;
create trigger provision_course_tracker after insert or update of email_confirmed_at, email on auth.users
  for each row execute function private.attach_course_tracker();
