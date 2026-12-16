import { parseServicePosition, sameServicePosition, serviceAreas, serviceIds, type ServicePosition } from '../service-areas';
import { getWeddingDatabase } from './supabase';

export async function readPositions(servicesOnly = false) {
  // A pre-migration installation still returns its saved markers, all horizontal.
  const query = getWeddingDatabase().from('wedding_table_positions').select('*');
  const { data, error } = await (servicesOnly ? query.in('table_id', serviceIds) : query);
  if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw error;
  return new Map<string, ServicePosition>((data ?? []).map(row => [
    row.table_id, { x: row.x, y: row.y, rotation: row.rotation_deg ?? 0 }
  ]));
}

export async function readServiceAreas() {
  return serviceAreas(await readPositions(true));
}

export async function moveServiceArea(id: string, position: ServicePosition, previous: ServicePosition | null) {
  if (!parseServicePosition(id, position)) throw new Error('SEATING_INVALID_CHANGE');
  const db = getWeddingDatabase();

  // Keep coordinates and angle atomic. Use RETURNING so an old preview
  // or a later read cannot masquerade as the confirmed value.
  async function write(includeAngle: boolean) {
    const positions = db.from('wedding_table_positions');
    const coords = { x: position.x, y: position.y, ...(includeAngle && { rotation_deg: position.rotation }) };
    const query = previous
      ? positions.update(coords).eq('table_id', id).eq('x', previous.x).eq('y', previous.y)
      : positions.insert({ table_id: id, ...coords });
    if (previous && includeAngle) query.eq('rotation_deg', previous.rotation);
    return includeAngle ? query.select('table_id,x,y,rotation_deg') : query.select('table_id,x,y');
  }

  let result = await write(true);
  let legacy = false;
  if (result.error && ['PGRST204', '42703'].includes(result.error.code) && result.error.message.includes('rotation_deg')) {
    if (position.rotation || previous?.rotation) throw new Error('SERVICE_ROTATION_MISSING');
    legacy = true;
    result = await write(false);
  }
  const { data, error } = result;
  if (error && error.code !== '23505') throw error;
  if (data?.length) {
    const row = data[0];
    const rotation = legacy ? 0 : ('rotation_deg' in row ? row.rotation_deg : null);
    const saved = parseServicePosition(id, { x: row.x, y: row.y, rotation });
    if (row.table_id !== id || !saved || !sameServicePosition(saved, position)) throw new Error('SERVICE_POSITION_UNVERIFIED');
    return saved;
  }

  // An identical retry is safe after a lost response. Never replace another
  // editor's position if the previous coordinates or angle no longer match.
  const current = (await readPositions(true)).get(id);
  if (!current || !sameServicePosition(current, position)) throw new Error('SERVICE_POSITION_CHANGED');
  return current;
}
