-- Extensión del plano existente. Usa los mismos UUID que admin_get_wedding_seating().
begin;

create table if not exists public.wedding_table_positions (
  table_id uuid primary key,
  x integer not null check (x between 20 and 690),
  y integer not null check (y between 20 and 420)
);
alter table public.wedding_table_positions enable row level security;
revoke all on public.wedding_table_positions from public, anon, authenticated;
grant select, insert, update on public.wedding_table_positions to service_role;

create or replace function public.admin_move_wedding_table(
  p_table_id uuid, p_x integer, p_y integer, p_previous_x integer, p_previous_y integer
) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if p_table_id is null or p_x is null or p_y is null
    or p_x not between 20 and 690 or p_y not between 20 and 420
    or (p_previous_x is null) <> (p_previous_y is null) then
    raise exception 'SEATING_INVALID_CHANGE';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(public.admin_get_wedding_seating()::jsonb -> 'tables') as t
    where t ->> 'id' = p_table_id::text
  ) then
    raise exception 'SEATING_TARGET_NOT_FOUND';
  end if;

  if p_previous_x is null then
    insert into public.wedding_table_positions(table_id, x, y) values (p_table_id, p_x, p_y)
      on conflict (table_id) do nothing;
  else
    update public.wedding_table_positions set x = p_x, y = p_y
      where table_id = p_table_id and x = p_previous_x and y = p_previous_y;
  end if;
  if not found and not exists (
    select 1 from public.wedding_table_positions where table_id = p_table_id and x = p_x and y = p_y
  ) then
    raise exception 'SEATING_POSITION_CHANGED';
  end if;
end;
$$;

revoke all on function public.admin_move_wedding_table(uuid,integer,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.admin_move_wedding_table(uuid,integer,integer,integer,integer) to service_role;
notify pgrst, 'reload schema';
commit;
