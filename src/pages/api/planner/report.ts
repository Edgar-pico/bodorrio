import type { APIRoute } from 'astro';
import { getStaffSession } from '../../../lib/server/admin-auth';
import { json } from '../../../lib/server/http';
import { readServiceAreas } from '../../../lib/server/floor-positions';
import { getWeddingDatabase } from '../../../lib/server/supabase';

export const prerender = false;
export const GET: APIRoute = async ({ cookies }) => {
  if (!(await getStaffSession(cookies))) return json({ message: 'Inicia sesión para consultar la recepción.' }, 401);
  try {
    const { data, error } = await getWeddingDatabase().rpc('wedding_reception_report');
    if (error || !data) throw error;
    return json({ ...data, areas: await readServiceAreas() });
  } catch {
    return json({ message: 'No pudimos cargar el reporte de recepción. Revisa la migración de la vista planner e intenta de nuevo.' }, 503);
  }
};
