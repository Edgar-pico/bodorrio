-- Lectura para coordinación y ubicación privada por invitación. Ejecutar después de la migración de posiciones.
begin;

create table if not exists public.wedding_planners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true
);
alter table public.wedding_planners enable row level security;
revoke all on public.wedding_planners from public, anon, authenticated;
grant select on public.wedding_planners to service_role;

create or replace function public.wedding_read_floor()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'number', t.seating_number, 'shape', t.shape,
    'position', case when p.table_id is not null then jsonb_build_object('x',p.x,'y',p.y) end,
    'chairs', array(select s.seat_number from public.wedding_seats s
                    where s.table_id=t.id and s.seat_number between 1 and 10 order by s.seat_number)
  ) order by t.seating_number), '[]'::jsonb)
  from public.wedding_event_tables t left join public.wedding_table_positions p on p.table_id=t.id
  where t.seating_number between 1 and 20;
$$;

create or replace function public.wedding_read_passes(p_invitation uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', k.kind, 'ordinal', n.ord, 'table', a.mesa, 'chair', a.silla,
    'name', case
      when g.invitation_mode='individual' and g.confirmed_adults + g.confirmed_children=1 then g.full_name
      when a.nombre in (k.etiqueta || n.ord, left(g.full_name,106) || ' · ' || k.etiqueta || n.ord)
        then null
      else a.nombre end
  ) order by k.kind,n.ord),'[]'::jsonb)
  from public.wedding_guests g
  cross join lateral (values ('adult', g.confirmed_adults, 'Adulto '),
                             ('child', g.confirmed_children, 'Niño ')) k(kind,cantidad,etiqueta)
  cross join lateral generate_series(1,k.cantidad::integer) n(ord)
  left join (
    select s.guest_id, s.attendee_kind, s.attendee_ordinal, nullif(btrim(s.attendee_name),'') as nombre,
           t.seating_number as mesa, s.seat_number as silla
    from public.wedding_seats s join public.wedding_event_tables t on t.id=s.table_id
    where t.seating_number between 1 and 20 and s.seat_number between 1 and 10
  ) a on a.guest_id=g.id and a.attendee_kind=k.kind and a.attendee_ordinal=n.ord
  where g.id=p_invitation and g.is_active and g.invitation_type='reception' and g.confirmation_status='confirmed';
$$;

create or replace function public.wedding_invitation_location(p_token uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('tables',public.wedding_read_floor(),'passes',public.wedding_read_passes(g.id))
  from public.wedding_guests g where g.public_token=p_token and g.is_active
    and g.confirmation_status='confirmed' and g.invitation_type='reception';
$$;

create or replace function public.wedding_reception_report()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('tables',public.wedding_read_floor(),'invitations',coalesce((
    select jsonb_agg(jsonb_build_object(
      'code',g.invitation_code,'name',g.full_name,'mode',g.invitation_mode,
      'adults',g.confirmed_adults,'children',g.confirmed_children,
      'allowedAdults',g.allowed_adults,'allowedChildren',g.allowed_children,
      'confirmedAt',g.confirmed_at,'note',g.guest_note,
      'contacts',coalesce((select jsonb_agg(jsonb_build_object('name',c.contact_name,'phone',c.phone_e164)
         order by c.is_primary desc,c.display_order,c.id) from public.wedding_invitation_contacts c where c.guest_id=g.id),
         jsonb_build_array(jsonb_build_object('name',g.full_name,'phone',g.phone_e164))),
      'passes',public.wedding_read_passes(g.id)
    ) order by g.full_name,g.invitation_code,g.id)
    from public.wedding_guests g where g.is_active and g.confirmation_status='confirmed' and g.invitation_type='reception'
  ),'[]'::jsonb));
$$;

revoke all on function public.wedding_read_floor(), public.wedding_read_passes(uuid),
  public.wedding_invitation_location(uuid), public.wedding_reception_report() from public, anon, authenticated;
grant execute on function public.wedding_read_floor(), public.wedding_read_passes(uuid),
  public.wedding_invitation_location(uuid), public.wedding_reception_report() to service_role;
notify pgrst, 'reload schema';
commit;
