import { validPosition } from '../salon-layout';
import { serviceAreas, parseServicePosition, parseStoredPosition } from '../service-areas';
import { moveServiceArea, readPositions } from './floor-positions';
import type { SeatingChange, SeatingPerson, SeatingPlan, TableShape } from '../seating';
import { getWeddingDatabase } from './supabase';

type AttendeeKind = SeatingPerson['kind'];

type SeatingSnapshot = {
  guests: {
    id: string;
    invitationName: string;
    invitationCode: string;
    invitationMode: 'individual' | 'group';
    confirmedAdults: number;
    confirmedChildren: number;
  }[];
  tables: {
    id: string;
    number: number;
    shape: TableShape;
    seats: {
      id: string;
      number: number;
      guestId: string | null;
      kind: AttendeeKind | null;
      ordinal: number | null;
      name: string | null;
    }[];
  }[];
};

const uuidPattern = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const uuidRegex = new RegExp(`^${uuidPattern}$`, 'i');
const personIdRegex = new RegExp(`^(${uuidPattern}):(adult|child):([1-9]|1[0-9]|20)$`);

function parsePersonId(value: unknown) {
  const id = typeof value === 'string' ? value.toLowerCase() : '';
  const parts = personIdRegex.exec(id);
  if (!parts) return null;
  return { id, guestId: parts[1], kind: parts[2], ordinal: Number(parts[3]) };
}

function parseUuid(value: unknown) {
  return typeof value === 'string' && uuidRegex.test(value) ? value.toLowerCase() : null;
}

function validTableNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 20;
}

export function parseSeatingChange(value: unknown): SeatingChange | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;

  if (body.action === 'renumber') {
    const tableId = parseUuid(body.tableId);
    const otherTableId = parseUuid(body.otherTableId);
    const { expectedNumber, newNumber } = body;
    if (!tableId || tableId === otherTableId || (!otherTableId && body.otherTableId !== null)
      || !validTableNumber(expectedNumber) || !validTableNumber(newNumber) || expectedNumber === newNumber) return null;
    return { action: 'renumber', tableId, expectedNumber, newNumber, otherTableId };
  }

  if (body.action === 'move-area') {
    const areaId = parseUuid(body.areaId);
    if (!areaId) return null;
    const position = parseServicePosition(areaId, body.position);
    const previousPosition = parseStoredPosition(body.previousPosition);
    if (!position || (body.previousPosition !== null && !previousPosition)) return null;
    return { action: 'move-area', areaId, position, previousPosition };
  }

  if (body.action === 'move') {
    const tableId = parseUuid(body.tableId);
    const { position, previousPosition } = body;
    if (!tableId || !validPosition(position) || (previousPosition !== null && !validPosition(previousPosition))) return null;
    return { action: 'move', tableId, position, previousPosition };
  }

  if (body.action === 'shape') {
    const tableId = parseUuid(body.tableId);
    if (!tableId || (body.shape !== 'round' && body.shape !== 'square')) return null;
    return { action: 'shape', tableId, shape: body.shape };
  }

  const seatId = parseUuid(body.seatId);
  const previous = parsePersonId(body.previousPersonId);
  if (!seatId || (!previous && body.previousPersonId !== null)) return null;

  if (body.action === 'release' && previous) {
    return { action: 'release', seatId, previousPersonId: previous.id };
  }
  if (body.action !== 'assign') return null;

  const person = parsePersonId(body.personId);
  if (!person || (body.personName !== undefined && typeof body.personName !== 'string')) return null;
  const personName = typeof body.personName === 'string' ? body.personName.trim() : undefined;
  if (personName && Array.from(personName).length > 120) return null;

  return { action: 'assign', seatId, personId: person.id, personName, previousPersonId: previous?.id ?? null };
}

async function serializeSeating(snapshot: SeatingSnapshot): Promise<SeatingPlan> {
  const positions = await readPositions();

  const people = snapshot.guests.flatMap((guest) => {
    const { id, invitationName, invitationCode, invitationMode, confirmedAdults, confirmedChildren } = guest;
    const requiresName = invitationMode !== 'individual' || confirmedAdults + confirmedChildren !== 1;
    const kinds = [
      { kind: 'adult', count: confirmedAdults, label: 'Adulto' },
      { kind: 'child', count: confirmedChildren, label: 'Niño' }
    ] as const;

    return kinds.flatMap(({ kind, count, label }) => Array.from({ length: count }, (_, index): SeatingPerson => ({
      id: `${id}:${kind}:${index + 1}`,
      name: requiresName ? `${label} ${index + 1}` : invitationName,
      invitationName,
      invitationCode,
      kind,
      requiresName
    })));
  });

  const peopleById = new Map(people.map((person) => [person.id, person]));
  // Keep guest tables on the original {x,y} API.
  function tablePosition(id: string) {
    const pos = positions.get(id);
    return pos ? { x: pos.x, y: pos.y } : null;
  }
  const tables = snapshot.tables.map(({ id, number, shape, seats }) => ({
    id,
    number,
    shape,
    position: tablePosition(id),
    seats: seats.map((seat) => {
      const person = peopleById.get(`${seat.guestId}:${seat.kind}:${seat.ordinal}`);
      return {
        id: seat.id,
        number: seat.number,
        personId: person?.id ?? null,
        personName: person ? (person.requiresName ? seat.name ?? person.name : person.name) : null
      };
    })
  }));

  return { tables, people, areas: serviceAreas(positions) };
}

export async function getSeatingPlan(): Promise<SeatingPlan> {
  const { data, error } = await getWeddingDatabase().rpc('admin_get_wedding_seating');
  if (error) throw error;
  return serializeSeating(data as SeatingSnapshot);
}

export async function changeSeatingPlan(change: SeatingChange): Promise<SeatingPlan> {
  if (change.action === 'renumber') {
    const { error } = await getWeddingDatabase().rpc('admin_renumber_wedding_table', {
      p_table_id: change.tableId,
      p_expected_number: change.expectedNumber,
      p_new_number: change.newNumber,
      p_other_table_id: change.otherTableId
    });
    if (error?.code === 'PGRST202' || error?.code === '42883') throw new Error('SEATING_RENUMBER_MISSING');
    if (error) throw error;
    return getSeatingPlan();
  }

  if (change.action === 'move-area') {
    // Read the rest of the plan before writing. The returned marker must come
    // directly from the write, even if a subsequent read would be delayed.
    const plan = await getSeatingPlan();
    const area = plan.areas.find(item => item.id === change.areaId);
    if (!area) throw new Error('SEATING_INVALID_CHANGE');
    area.position = await moveServiceArea(change.areaId, change.position, change.previousPosition);
    return plan;
  }

  if (change.action === 'move') {
    const { position, previousPosition } = change;
    const { error } = await getWeddingDatabase().rpc('admin_move_wedding_table', {
      p_table_id: change.tableId,
      p_x: position.x,
      p_y: position.y,
      p_previous_x: previousPosition?.x ?? null,
      p_previous_y: previousPosition?.y ?? null
    });
    if (error) throw error;
    return getSeatingPlan();
  }

  const args = {
    p_action: change.action,
    p_target_id: change.action === 'shape' ? change.tableId : change.seatId
  };
  let details: Record<string, string | number | null>;

  if (change.action === 'shape') {
    details = { p_shape: change.shape };
  } else if (change.action === 'release') {
    details = { p_previous_person_id: change.previousPersonId };
  } else {
    const person = parsePersonId(change.personId);
    if (!person) throw new Error('SEATING_INVALID_CHANGE');
    details = {
      p_previous_person_id: change.previousPersonId,
      p_guest_id: person.guestId,
      p_kind: person.kind,
      p_ordinal: person.ordinal,
      p_name: change.personName ?? null
    };
  }

  const { data, error } = await getWeddingDatabase().rpc('admin_change_wedding_seating', { ...args, ...details });
  if (error) throw error;
  return serializeSeating(data as SeatingSnapshot);
}
