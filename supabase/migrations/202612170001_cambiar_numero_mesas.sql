-- Instala la función del administrador. Ejecutar el archivo no renumera ninguna mesa.
-- Requiere el croquis de recepción y la tabla wedding_table_positions.
begin;

create or replace function public.admin_renumber_wedding_table(
  p_table_id uuid,
  p_expected_number smallint,
  p_new_number smallint,
  p_other_table_id uuid
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_current smallint;
  v_other smallint;
begin
  if p_table_id is null or p_table_id = p_other_table_id
     or p_expected_number is null or p_expected_number not between 1 and 20
     or p_new_number is null or p_new_number not between 1 and 20
     or p_expected_number = p_new_number then
    raise exception 'SEATING_INVALID_CHANGE';
  end if;

  -- Comparte el bloqueo del panel de sillas. No intercambiar con una mesa
  -- distinta si el croquis cambió en otra sesión.
  perform pg_advisory_xact_lock(hashtext('wedding_reception_seating'));
  perform 1 from public.wedding_event_tables
    where id in (p_table_id, p_other_table_id)
       or seating_number in (p_expected_number, p_new_number)
    order by id for update;

  select seating_number into v_current
    from public.wedding_event_tables where id = p_table_id;
  if p_other_table_id is not null then
    select seating_number into v_other
      from public.wedding_event_tables where id = p_other_table_id;
  end if;

  -- Un reintento tras perder la respuesta no debe invertir el intercambio.
  if v_current = p_new_number and
    ((p_other_table_id is not null and v_other = p_expected_number) or
     (p_other_table_id is null and not exists (
       select 1 from public.wedding_event_tables where seating_number = p_expected_number
     ))) then
    return;
  end if;

  if v_current is distinct from p_expected_number
    or (p_other_table_id is not null and v_other is distinct from p_new_number)
    or (p_other_table_id is null and exists (
      select 1 from public.wedding_event_tables where seating_number = p_new_number
    )) then
    raise exception 'SEATING_NUMBER_CHANGED';
  end if;

  -- Una mesa que nunca se arrastró usa initialPosition(numero) del croquis.
  -- Fijar solo esos centros antes del cambio. Conservar toda posición existente.
  insert into public.wedding_table_positions (table_id, x, y)
    select id, (array[220,294,416,490])[1 + (seating_number - 1) % 4],
           94 + ((seating_number - 1) / 4) * 46
    from public.wedding_event_tables
    where id in (p_table_id, p_other_table_id)
    on conflict (table_id) do nothing;

  if p_other_table_id is not null then
    -- Liberación temporal dentro de la transacción por el UNIQUE de seating_number.
    update public.wedding_event_tables set seating_number = null where id = p_table_id;
    update public.wedding_event_tables
      set seating_number = p_expected_number, updated_at = now()
      where id = p_other_table_id;
  end if;
  update public.wedding_event_tables
    set seating_number = p_new_number, updated_at = now()
    where id = p_table_id;
exception
  when unique_violation then raise exception 'SEATING_NUMBER_CHANGED';
end;
$$;

revoke all on function public.admin_renumber_wedding_table(uuid,smallint,smallint,uuid)
  from public, anon, authenticated;
grant execute on function public.admin_renumber_wedding_table(uuid,smallint,smallint,uuid)
  to service_role;

notify pgrst, 'reload schema';
commit;
