-- Correcciones desde el administrador. Instalar después del módulo de mesas.
begin;

create or replace function public.admin_adjust_wedding_invitation(
  p_guest_id uuid, p_expected_updated_at timestamptz,
  p_full_name text, p_contacts jsonb, p_invitation_mode text, p_invitation_type text,
  p_is_active boolean, p_allowed_adults smallint, p_allowed_children smallint,
  p_status text, p_confirmed_adults smallint, p_confirmed_children smallint
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  prior public.wedding_guests%rowtype;
  capacity integer;
  reserved integer;
  allowed integer := p_allowed_adults::integer + p_allowed_children;
  confirmed integer := p_confirmed_adults::integer + p_confirmed_children;
  response_changed boolean;
  contacts jsonb;
  phones text[];
begin
  -- El alta y la edición anterior y el ajuste de cupo usan el mismo candado.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('wedding_reception_capacity'));
  select * into prior from public.wedding_guests where id = p_guest_id for update;
  if not found then raise exception 'INVITATION_NOT_FOUND'; end if;
  if p_expected_updated_at is null or prior.updated_at <> p_expected_updated_at then
    raise exception 'INVITATION_CHANGED';
  end if;

  if p_status is null or p_status not in ('pending','confirmed','declined')
    or p_invitation_type is null or p_invitation_type not in ('reception','ceremony_only')
    or p_invitation_mode is null or p_invitation_mode not in ('group','individual')
    or p_is_active is null or p_full_name is null or length(trim(p_full_name)) not between 2 and 120
    then raise exception 'INVALID_INVITATION'; end if;

  if allowed is null or confirmed is null or p_allowed_adults < 0 or p_allowed_children < 0
    or allowed > 20 or p_confirmed_adults not between 0 and p_allowed_adults
    or p_confirmed_children not between 0 and p_allowed_children
    or (p_status <> 'confirmed' and confirmed <> 0)
    or (p_invitation_type = 'ceremony_only' and allowed <> 0)
    or (p_invitation_type = 'reception' and
      ((p_status = 'confirmed' and confirmed = 0) or (allowed = 0 and p_status <> 'declined')))
    then raise exception 'PASS_LIMIT'; end if;

  if jsonb_typeof(p_contacts) is distinct from 'array' then raise exception 'INVALID_CONTACTS'; end if;
  if jsonb_array_length(p_contacts) not between 1 and 5
    or (p_invitation_mode = 'individual' and jsonb_array_length(p_contacts) <> 1)
    then raise exception 'INVALID_CONTACTS'; end if;

  select jsonb_agg(jsonb_build_object('contact_name', trim(item->>'contact_name'),
                 'phone', regexp_replace(regexp_replace(item->>'phone','[^0-9]','','g'), '^52([0-9]{10})$', '\1'))
                 order by n)
  into contacts from jsonb_array_elements(p_contacts) with ordinality as c(item,n);
  if exists (select 1 from jsonb_array_elements(contacts) c
             where coalesce(length(c->>'contact_name'),0) not between 2 and 80
             or coalesce(c->>'phone','') !~ '^[0-9]{10}$') then raise exception 'INVALID_CONTACTS'; end if;
  select array_agg(c->>'phone' order by n) into phones
  from jsonb_array_elements(contacts) with ordinality as items(c,n);
  if (select count(distinct phone) from unnest(phones) phone) <> cardinality(phones)
    then raise exception 'INVALID_CONTACTS'; end if;
  if p_is_active and exists (
    select 1 from public.wedding_invitation_contacts c join public.wedding_guests g on g.id = c.guest_id
    where c.phone_normalized = any(phones) and g.is_active and g.id <> p_guest_id
  ) then raise exception 'PHONE_ALREADY_ASSIGNED'; end if;

  if p_is_active and p_invitation_type = 'reception' then
    select reception_capacity into strict capacity from public.wedding_settings where id = 1 for update;
    select coalesce(sum(allowed_passes),0) into reserved from public.wedding_guests
      where is_active and invitation_type = 'reception' and id <> p_guest_id;
    if reserved + allowed > capacity then raise exception 'RECEPTION_CAPACITY'; end if;
  end if;

  response_changed := (prior.confirmation_status, prior.confirmed_adults, prior.confirmed_children)
    is distinct from (p_status, p_confirmed_adults, p_confirmed_children);
  -- El trigger de mesas libera las sillas de los pases que dejan de ser válidos.
  update public.wedding_guests set full_name = trim(p_full_name), phone_e164 = phones[1],
    invitation_mode = p_invitation_mode, invitation_type = p_invitation_type, is_active = p_is_active,
    allowed_adults = p_allowed_adults, allowed_children = p_allowed_children, allowed_passes = allowed,
    confirmed_adults = p_confirmed_adults, confirmed_children = p_confirmed_children, confirmed_passes = confirmed,
    confirmation_status = p_status,
    confirmed_at = case when p_status = 'pending' then null when response_changed then now() else prior.confirmed_at end,
    table_id = case when not p_is_active or p_invitation_type <> 'reception' or confirmed = 0 then null else prior.table_id end,
    updated_at = now()
  where id = p_guest_id;

  if not p_is_active or confirmed = 0 then
    -- Filas antiguas anteriores al desglose de los pases por tipo.
    update public.wedding_seats set guest_id = null, attendee_kind = null, attendee_ordinal = null, attendee_name = null
      where guest_id = p_guest_id and attendee_kind is null;
  end if;
  if response_changed then
    insert into public.wedding_confirmation_events
      (guest_id,previous_status,new_status,confirmed_passes,confirmed_adults,confirmed_children)
    values (p_guest_id,prior.confirmation_status,p_status,confirmed,p_confirmed_adults,p_confirmed_children);
  end if;

  if contacts is distinct from (
    select jsonb_agg(jsonb_build_object('contact_name',contact_name,'phone',phone_normalized) order by display_order,id)
    from public.wedding_invitation_contacts where guest_id = p_guest_id
  ) then
    delete from public.wedding_invitation_contacts where guest_id = p_guest_id;
    insert into public.wedding_invitation_contacts (guest_id,contact_name,phone_e164,is_primary,display_order)
      select p_guest_id, c->>'contact_name', c->>'phone', n=1, (n-1)::smallint
      from jsonb_array_elements(contacts) with ordinality as items(c,n);
  end if;
end;
$$;

revoke all on function public.admin_adjust_wedding_invitation(uuid,timestamptz,text,jsonb,text,text,boolean,smallint,smallint,text,smallint,smallint)
  from public, anon, authenticated;
grant execute on function public.admin_adjust_wedding_invitation(uuid,timestamptz,text,jsonb,text,text,boolean,smallint,smallint,text,smallint,smallint)
  to service_role;
notify pgrst, 'reload schema';
commit;
