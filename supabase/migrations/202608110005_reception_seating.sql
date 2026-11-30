-- Plano privado de recepción. Ejecutar después de las migraciones 001–004.
begin;

alter table public.wedding_event_tables
  add column if not exists seating_number smallint unique check (seating_number between 1 and 20),
  add column if not exists shape text not null default 'round' check (shape in ('round', 'square'));

alter table public.wedding_seats
  add column if not exists attendee_kind text,
  add column if not exists attendee_ordinal smallint,
  add column if not exists attendee_name text,
  drop constraint if exists wedding_seats_guest_id_key;

alter table public.wedding_seats
  drop constraint if exists wedding_seats_attendee_check;
alter table public.wedding_seats
  add constraint wedding_seats_attendee_check check (
    (attendee_kind is null and attendee_ordinal is null and attendee_name is null)
    or (guest_id is not null and attendee_kind is not null and attendee_kind in ('adult', 'child')
        and attendee_ordinal is not null and attendee_ordinal between 1 and 20
        and (attendee_name is null or char_length(trim(attendee_name)) between 2 and 120))
  );

create unique index if not exists wedding_seats_attendee_unique
  on public.wedding_seats (guest_id, attendee_kind, attendee_ordinal)
  where attendee_kind is not null;

create unique index if not exists wedding_seats_table_id_seat_number_key
  on public.wedding_seats (table_id, seat_number);

insert into public.wedding_event_tables (name, capacity, display_order, seating_number, shape)
select 'Mesa ' || number, 10, number, number, case when number <= 10 then 'round' else 'square' end
from generate_series(1, 20) as number
on conflict (name) do update
set seating_number = excluded.seating_number,
    capacity = excluded.capacity,
    shape = excluded.shape
where wedding_event_tables.seating_number is null;

insert into public.wedding_seats (table_id, seat_number, display_order)
select event_table.id, number, number
from public.wedding_event_tables as event_table
cross join generate_series(1, 10) as number
where event_table.seating_number is not null
on conflict (table_id, seat_number) do nothing;

-- Conserva las asignaciones previas válidas de las sillas que forman parte del plano.
update public.wedding_seats as seat
set attendee_kind = case when guest.confirmed_adults > 0 then 'adult' else 'child' end,
    attendee_ordinal = 1
from public.wedding_event_tables as event_table, public.wedding_guests as guest
where seat.table_id = event_table.id
  and event_table.seating_number is not null and seat.seat_number <= 10
  and seat.guest_id = guest.id and seat.attendee_kind is null
  and guest.is_active and guest.invitation_type = 'reception'
  and guest.confirmation_status = 'confirmed' and guest.confirmed_adults + guest.confirmed_children > 0;

update public.wedding_seats as seat
set guest_id = null
from public.wedding_event_tables as event_table
where seat.table_id = event_table.id
  and event_table.seating_number is not null and seat.seat_number <= 10
  and seat.guest_id is not null and seat.attendee_kind is null;

create or replace function public.release_ineligible_wedding_seats()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.wedding_seats
    set guest_id = null, attendee_kind = null, attendee_ordinal = null, attendee_name = null
    where guest_id = old.id;
    return old;
  end if;

  update public.wedding_seats
  set guest_id = null, attendee_kind = null, attendee_ordinal = null, attendee_name = null
  where guest_id = new.id and attendee_kind is not null
    and (not new.is_active or new.invitation_type <> 'reception' or new.confirmation_status <> 'confirmed'
      or attendee_ordinal > (case attendee_kind when 'adult' then new.confirmed_adults else new.confirmed_children end));
  return new;
end;
$$;

drop trigger if exists wedding_guests_release_changed_seats on public.wedding_guests;
create trigger wedding_guests_release_changed_seats
after update of is_active, invitation_type, confirmation_status, confirmed_adults, confirmed_children
on public.wedding_guests
for each row execute function public.release_ineligible_wedding_seats();

drop trigger if exists wedding_guests_release_deleted_seats on public.wedding_guests;
create trigger wedding_guests_release_deleted_seats
before delete on public.wedding_guests
for each row execute function public.release_ineligible_wedding_seats();

create or replace function public.admin_get_wedding_seating()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', event_table.id,
        'number', event_table.seating_number,
        'shape', event_table.shape,
        'seats', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', seat.id,
            'number', seat.seat_number,
            'guestId', seat.guest_id,
            'kind', seat.attendee_kind,
            'ordinal', seat.attendee_ordinal,
            'name', seat.attendee_name
          ) order by seat.seat_number)
          from public.wedding_seats as seat
          where seat.table_id = event_table.id and seat.seat_number <= 10
        ), '[]'::jsonb)
      ) order by event_table.seating_number)
      from public.wedding_event_tables as event_table
      where event_table.seating_number is not null
    ), '[]'::jsonb),
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', guest.id,
        'invitationName', guest.full_name,
        'invitationCode', guest.invitation_code,
        'invitationMode', guest.invitation_mode,
        'confirmedAdults', guest.confirmed_adults,
        'confirmedChildren', guest.confirmed_children
      ) order by guest.full_name, guest.id)
      from public.wedding_guests as guest
      where guest.is_active and guest.invitation_type = 'reception'
        and guest.confirmation_status = 'confirmed' and guest.confirmed_adults + guest.confirmed_children > 0
    ), '[]'::jsonb)
  );
$$;

create or replace function public.admin_change_wedding_seating(
  p_action text,
  p_target_id uuid,
  p_previous_person_id text default null,
  p_guest_id uuid default null,
  p_kind text default null,
  p_ordinal smallint default null,
  p_name text default null,
  p_shape text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_guest public.wedding_guests%rowtype;
  current_seat public.wedding_seats%rowtype;
  current_person_id text;
  requested_name text;
begin
  -- Serializa cambios del plano. La fila de la invitación se bloquea antes de la silla,
  -- en el mismo orden que usa RSVP al liberar sillas de una confirmación modificada.
  perform pg_advisory_xact_lock(hashtext('wedding_reception_seating'));

  if p_action = 'shape' then
    if p_shape is null or p_shape not in ('round', 'square') then
      raise exception 'SEATING_INVALID_CHANGE';
    end if;
    update public.wedding_event_tables
    set shape = p_shape, updated_at = now()
    where id = p_target_id and seating_number is not null;
    if not found then
      raise exception 'SEATING_TARGET_NOT_FOUND';
    end if;
    return public.admin_get_wedding_seating();
  end if;

  if p_action = 'assign' then
    if p_guest_id is null or p_kind is null or p_kind not in ('adult', 'child')
       or p_ordinal is null or p_ordinal not between 1 and 20 then
      raise exception 'SEATING_INVALID_CHANGE';
    end if;

    select * into current_guest
    from public.wedding_guests
    where id = p_guest_id
    for update;

    if not found or not current_guest.is_active or current_guest.invitation_type <> 'reception'
       or current_guest.confirmation_status <> 'confirmed'
       or p_ordinal > (case p_kind when 'adult' then current_guest.confirmed_adults else current_guest.confirmed_children end) then
      raise exception 'SEATING_PERSON_UNAVAILABLE';
    end if;

    if current_guest.invitation_mode <> 'individual'
       or current_guest.confirmed_adults + current_guest.confirmed_children <> 1 then
      requested_name := nullif(trim(p_name), '');
      if requested_name is null or char_length(requested_name) not between 2 and 120 then
        raise exception 'SEATING_INVALID_NAME';
      end if;
    end if;
  elsif p_action is distinct from 'release' or p_previous_person_id is null then
    raise exception 'SEATING_INVALID_CHANGE';
  end if;

  select seat.* into current_seat
  from public.wedding_seats as seat
  join public.wedding_event_tables as event_table on event_table.id = seat.table_id
  where seat.id = p_target_id and event_table.seating_number is not null and seat.seat_number <= 10
  for update of seat;

  if not found then
    raise exception 'SEATING_TARGET_NOT_FOUND';
  end if;

  if current_seat.guest_id is not null and current_seat.attendee_kind is not null then
    current_person_id := concat_ws(':', current_seat.guest_id, current_seat.attendee_kind, current_seat.attendee_ordinal);
  end if;
  if current_person_id is distinct from p_previous_person_id then
    raise exception 'SEATING_CHANGED';
  end if;

  if p_action = 'release' then
    update public.wedding_seats
    set guest_id = null, attendee_kind = null, attendee_ordinal = null, attendee_name = null
    where id = p_target_id;
  else
    if exists (
      select 1 from public.wedding_seats
      where guest_id = p_guest_id and attendee_kind = p_kind and attendee_ordinal = p_ordinal and id <> p_target_id
    ) then
      raise exception 'SEATING_PERSON_ALREADY_SEATED';
    end if;

    update public.wedding_seats
    set guest_id = p_guest_id, attendee_kind = p_kind, attendee_ordinal = p_ordinal, attendee_name = requested_name
    where id = p_target_id;
  end if;

  return public.admin_get_wedding_seating();
end;
$$;

alter table public.wedding_event_tables enable row level security;
alter table public.wedding_seats enable row level security;
revoke all on public.wedding_event_tables, public.wedding_seats from anon, authenticated;
grant select, update on public.wedding_event_tables, public.wedding_seats to service_role;

revoke all on function public.release_ineligible_wedding_seats() from public, anon, authenticated;
revoke all on function public.admin_get_wedding_seating() from public, anon, authenticated;
revoke all on function public.admin_change_wedding_seating(text, uuid, text, uuid, text, smallint, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_get_wedding_seating() to service_role;
grant execute on function public.admin_change_wedding_seating(text, uuid, text, uuid, text, smallint, text, text)
  to service_role;

notify pgrst, 'reload schema';

commit;
