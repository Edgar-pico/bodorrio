import type { APIRoute } from 'astro';
import { json } from '../../../lib/server/http';
import { readServiceAreas } from '../../../lib/server/floor-positions';
import { getWeddingDatabase } from '../../../lib/server/supabase';

export const prerender = false;
export const POST: APIRoute = async ({ request }) => {
  let token: unknown;
  try { token = (await request.json()).token; } catch { return json({ message: 'Invitación no válida.' }, 400); }
  if (typeof token !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return json({ message: 'Invitación no válida.' }, 400);
  }
  try {
    const { data, error } = await getWeddingDatabase().rpc('wedding_invitation_location', { p_token: token });
    if (error) throw error;
    return data ? json({ ...data, areas: await readServiceAreas() }) : json({ message: 'La ubicación está disponible para invitaciones confirmadas a la recepción.' }, 404);
  } catch {
    return json({ message: 'No pudimos cargar tu ubicación. Intenta de nuevo.' }, 503);
  }
};
