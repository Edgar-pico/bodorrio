import { samePosition, type TablePosition } from '../salon-layout';
import { serviceAreas, serviceIds, validServicePosition } from '../service-areas';
import { getWeddingDatabase } from './supabase';

export async function readPositions(servicesOnly = false) {
  const query = getWeddingDatabase().from('wedding_table_positions').select('table_id,x,y');
  const { data, error } = await (servicesOnly ? query.in('table_id', serviceIds) : query);
  // Keep the default layout usable on installations awaiting the position migration.
  if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw error;
  return new Map<string, TablePosition>((data ?? []).map(row => [row.table_id, { x: row.x, y: row.y }]));
}

export async function readServiceAreas() {
  return serviceAreas(await readPositions(true));
}

// The regular table RPC checks the numbered guest tables. For the unnumbered
// markers, use the same compare-and-set semantics and the server-only table grant.
export async function moveServiceArea(id: string, position: TablePosition, previous: TablePosition | null) {
  if (!serviceIds.includes(id) || !validServicePosition(position)) throw new Error('SEATING_INVALID_CHANGE');
  const db = getWeddingDatabase();
  const positions = db.from('wedding_table_positions');
  const coords = { x: position.x, y: position.y };
  const write = previous
    ? positions.update(coords).eq('table_id', id).eq('x', previous.x).eq('y', previous.y)
    : positions.insert({ table_id: id, ...coords });

  const { data, error } = await write.select('table_id');
  if (error && error.code !== '23505') throw error;
  if (data?.length) return;
  // A retried request which has already reached the target position is successful.
  const current = (await readPositions(true)).get(id);
  if (!current || !samePosition(current, position)) throw new Error('SERVICE_POSITION_CHANGED');
}
