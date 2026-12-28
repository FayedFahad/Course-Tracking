-- Sharing is opt-in. Existing workspaces stay private until explicitly selected.
alter table public.tracker_workspaces
  add column shared_by_link boolean not null default false;
create unique index one_shared_tracker on public.tracker_workspaces (shared_by_link)
  where shared_by_link;
grant select (revision, payload) on public.tracker_workspaces to anon;
create policy "Read shared tracker" on public.tracker_workspaces
  for select to anon using (shared_by_link);

-- Visitors can save only the selected tracker and only against its current revision.
create function private.save_shared_tracker(expected_revision integer, new_payload jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare next_revision integer;
begin
  update public.tracker_workspaces
     set revision = revision + 1, payload = new_payload, updated_at = now()
   where shared_by_link and revision = expected_revision
   returning revision into next_revision;
  if not found then
    raise sqlstate 'PT409' using message = 'The shared tracker has changed. Reload its latest version.';
  end if;
  return next_revision;
end;
$$;
revoke all on function private.save_shared_tracker(integer,jsonb) from public, authenticated;
grant usage on schema private to anon;
grant execute on function private.save_shared_tracker(integer,jsonb) to anon;

create function public.save_shared_tracker(expected_revision integer, new_payload jsonb)
returns integer language sql security invoker set search_path = '' as $$
  select private.save_shared_tracker(expected_revision, new_payload);
$$;
revoke all on function public.save_shared_tracker(integer,jsonb) from public, authenticated;
grant execute on function public.save_shared_tracker(integer,jsonb) to anon;
