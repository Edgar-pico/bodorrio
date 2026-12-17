import type { APIRoute } from 'astro';
import { getAdminSession } from '../../../lib/server/admin-auth';
import { hasSameOrigin, json } from '../../../lib/server/http';
import { changeSeatingPlan, getSeatingPlan, parseSeatingChange } from '../../../lib/server/seating';

export const prerender = false;

const sessionExpired = () => json({ message: 'Tu sesión venció. Inicia sesión nuevamente.' }, 401);

function seatingSetupResponse(error: unknown, moving = false) {
  if (!error || typeof error !== 'object' || !('code' in error) || !['PGRST202', 'PGRST205', '42P01'].includes(String(error.code))) return null;

  return json({
    code: 'SEATING_SCHEMA_UNAVAILABLE',
    message: moving
      ? 'Para guardar posiciones, ejecuta supabase/migrations/202612020001_wedding_table_positions.sql en el SQL Editor de tu proyecto Supabase.'
      : 'Supabase no encuentra las funciones del plano. Ejecuta supabase/migrations/202608110005_reception_seating.sql en el SQL Editor del proyecto indicado en SUPABASE_URL. Si ya aplicaste la migración, recarga la caché de PostgREST.'
  }, 503);
}


export const GET: APIRoute = async ({ cookies }) => {
  if (!(await getAdminSession(cookies))) return sessionExpired();

  try {
    return json(await getSeatingPlan());
  } catch (error) {
    console.error('Administrator seating plan failed', error);
    return seatingSetupResponse(error) ?? json({ message: 'No pudimos cargar el plano de mesas.' }, 503);
  }
};

const writeErrors = new Map<string, { message: string; status: number }>([
  ['SEATING_INVALID_CHANGE', { message: 'Revisa los datos del cambio.', status: 400 }],
  ['SEATING_NUMBER_CHANGED', { message: 'La numeración cambió en otra sesión. Revisa las dos mesas y elige el número de nuevo.', status: 409 }],
  ['SEATING_RENUMBER_MISSING', { message: 'Ejecuta 202612170001_cambiar_numero_mesas.sql en el SQL Editor del proyecto de Supabase y vuelve a intentarlo.', status: 503 }],
  ['SEATING_INVALID_NAME', { message: 'Escribe un nombre de entre 2 y 120 caracteres para este pase.', status: 400 }],
  ['SEATING_TARGET_NOT_FOUND', { message: 'La mesa o la silla ya no está disponible.', status: 404 }],
  ['SEATING_PERSON_UNAVAILABLE', { message: 'Este pase ya no está confirmado para la recepción. Actualiza el plano.', status: 409 }],
  ['SEATING_PERSON_ALREADY_SEATED', { message: 'Este invitado ya tiene una silla asignada. Actualiza el plano.', status: 409 }],
  ['SERVICE_POSITION_CHANGED', { message: 'Otra persona movió o giró este rectángulo. Revisa el croquis actualizado e inténtalo de nuevo.', status: 409 }],
  ['SERVICE_ROTATION_MISSING', { message: 'Supabase no reconoce rotation_deg. Ejecuta 202612150002_guardar_rotacion_croquis.sql en el proyecto de la app y reintenta.', status: 503 }],
  ['SERVICE_POSITION_UNVERIFIED', { message: 'Supabase devolvió una posición o un giro diferente. Revisa la actualización del croquis y vuelve a intentarlo.', status: 503 }],
  ['SEATING_POSITION_CHANGED', { message: 'Otra persona movió esta mesa. Revisa su posición actual e inténtalo de nuevo.', status: 409 }],
  ['SEATING_CHANGED', { message: 'Otra acción cambió esta silla. Actualiza el plano e inténtalo de nuevo.', status: 409 }]
]);

export const PATCH: APIRoute = async ({ request, cookies }) => {
  if (!hasSameOrigin(request)) return json({ message: 'Solicitud no permitida.' }, 403);
  if (!(await getAdminSession(cookies))) return sessionExpired();
  if (Number(request.headers.get('content-length') ?? 0) > 4096) {
    return json({ message: 'La solicitud es demasiado grande.' }, 413);
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ message: 'La solicitud es demasiado grande.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ message: 'La solicitud no es válida.' }, 400);
  }

  const change = parseSeatingChange(body);
  if (!change) return json({ message: 'Revisa los datos del cambio.' }, 400);

  try {
    return json(await changeSeatingPlan(change));
  } catch (error) {
    const reason = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
    const knownError = writeErrors.get(reason);
    if (knownError) return json({ message: knownError.message }, knownError.status);

    console.error('Administrator seating change failed', error);
    if (change.action === 'renumber') {
      return json({ message: 'No se pudo confirmar la numeración. Actualiza el plano para verificarla.' }, 503);
    }
    return seatingSetupResponse(error, change.action === 'move' || change.action === 'move-area') ?? json({ message: 'No pudimos guardar el cambio en el plano.' }, 503);
  }
};

export const ALL: APIRoute = () => json({ message: 'Método no permitido.' }, 405);
