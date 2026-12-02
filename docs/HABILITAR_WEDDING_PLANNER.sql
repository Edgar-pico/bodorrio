-- Ejecuta este archivo después de crear la cuenta de la planner en Supabase Auth.
-- Sustituye el correo entre comillas por el de la cuenta que tendrá acceso.
do $$
declare
  correo text := 'CAMBIA_POR_EL_CORREO_DE_LA_PLANNER';
  cuenta uuid;
begin
  select id into strict cuenta from auth.users where lower(email)=lower(btrim(correo));
  if exists(select 1 from public.wedding_admins where user_id=cuenta and is_active) then
    raise exception 'Esta cuenta ya es administradora. Elige una cuenta propia de la wedding planner.';
  end if;
  insert into public.wedding_planners(user_id,is_active) values(cuenta,true)
    on conflict(user_id) do update set is_active=true;
exception when no_data_found then
  raise exception 'No se encontró ese correo en Supabase Auth. Revisa el correo y crea primero la cuenta.';
end;
$$;
