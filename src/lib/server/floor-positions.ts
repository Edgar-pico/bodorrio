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

  // Save coordinates and rotation together. A stale drag must not undo another user's turn.
  async function write(includeAngle: boolean) {
    const positions = db.from('wedding_table_positions');
    const coords = { x: position.x, y: position.y, ...(includeAngle && { rotation_deg: position.rotation }) };
    if (!previous) return positions.insert({ table_id: id, ...coords }).select('table_id');
    let update = positions.update(coords).eq('table_id', id).eq('x', previous.x).eq('y', previous.y);
    if (includeAngle) update = update.eq('rotation_deg', previous.rotation);
    return update.select('table_id');
  }

  let result = await write(true);
  if (result.error && ['PGRST204', '42703'].includes(result.error.code) && result.error.message.includes('rotation_deg')) {
    if (position.rotation || previous?.rotation) throw new Error('SERVICE_ROTATION_MISSING');
    result = await write(false);
  }
  const { data, error } = result;
  if (error && error.code !== '23505') throw error;
  if (data?.length) return;
  const current = (await readPositions(true)).get(id);
  if (!current || !sameServicePosition(current, position)) throw new Error('SERVICE_POSITION_CHANGED');
}
