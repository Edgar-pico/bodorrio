-- Ejecución manual en Supabase. Confirma todos los pases autorizados.
-- El historial y el cambio de estado se guardan en la misma operación.
WITH cambios AS (
  UPDATE public.wedding_guests
  SET confirmation_status = 'confirmed',
      confirmed_adults = allowed_adults,
      confirmed_children = allowed_children,
      confirmed_passes = allowed_passes,
      confirmed_at = now(),
      updated_at = now()
  WHERE is_active AND confirmation_status = 'pending'
    AND allowed_adults >= 0 AND allowed_children >= 0
    AND allowed_adults::int + allowed_children = allowed_passes
    AND ((invitation_type = 'reception' AND allowed_passes > 0)
      OR (invitation_type = 'ceremony_only' AND allowed_passes = 0))
  RETURNING id, invitation_type, confirmed_passes, confirmed_adults, confirmed_children
), historial AS (
  INSERT INTO public.wedding_confirmation_events
    (guest_id, previous_status, new_status, confirmed_passes, confirmed_adults, confirmed_children)
  SELECT id, 'pending', 'confirmed', confirmed_passes, confirmed_adults, confirmed_children
  FROM cambios
)
SELECT count(*) AS invitaciones_confirmadas,
       count(*) FILTER (WHERE invitation_type = 'ceremony_only') AS solo_ceremonia,
       coalesce(sum(confirmed_adults), 0) AS adultos,
       coalesce(sum(confirmed_children), 0) AS ninos,
       coalesce(sum(confirmed_passes), 0) AS pases_recepcion,
       (SELECT count(*) FROM public.wedding_guests
        WHERE is_active AND confirmation_status = 'pending') - count(*) AS por_revisar
FROM cambios;
