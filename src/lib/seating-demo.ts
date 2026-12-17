import { sameServicePosition, serviceAreas, type ServicePosition } from './service-areas';
import { initialPosition, samePosition } from './salon-layout';
import type { SeatingChange, SeatingPerson, SeatingPlan } from './seating';

const storageKey = 'bodorrio.seating-demo.v1';

const individualNames = ['Ana Torres', 'Diego Lozano', 'Lucía Pérez', 'Mateo Díaz', 'Sofía Ríos', 'Gabriel Vega'];
const people: SeatingPerson[] = individualNames.map((name, index) => ({
  id: `invitado-${index + 1}`,
  name,
  invitationName: name,
  invitationCode: `DEMO-0${index + 1}`,
  kind: 'adult',
  requiresName: false
}));
people.push(
  { id: 'grupo-1-adulto-1', name: 'Adulto 1', invitationName: 'Familia Reyes', invitationCode: 'DEMO-07', kind: 'adult', requiresName: true },
  { id: 'grupo-1-adulto-2', name: 'Adulto 2', invitationName: 'Familia Reyes', invitationCode: 'DEMO-07', kind: 'adult', requiresName: true },
  { id: 'grupo-1-nino-1', name: 'Niño/a 1', invitationName: 'Familia Reyes', invitationCode: 'DEMO-07', kind: 'child', requiresName: true },
  { id: 'grupo-2-adulto-1', name: 'Adulto 1', invitationName: 'Familia Ibarra', invitationCode: 'DEMO-08', kind: 'adult', requiresName: true },
  { id: 'grupo-2-nino-1', name: 'Niño/a 1', invitationName: 'Familia Ibarra', invitationCode: 'DEMO-08', kind: 'child', requiresName: true }
);

function createDemoPlan(): SeatingPlan {
  const tables: SeatingPlan['tables'] = Array.from({ length: 20 }, (_, index) => ({
    id: `mesa-${index + 1}`,
    number: index + 1,
    shape: index < 10 ? 'round' : 'square',
    seats: Array.from({ length: 10 }, (_, seatIndex) => ({
      id: `mesa-${index + 1}-silla-${seatIndex + 1}`,
      number: seatIndex + 1,
      personId: null,
      personName: null
    }))
  }));

  tables[0].seats[0].personId = people[0].id;
  tables[0].seats[0].personName = people[0].name;
  tables[10].seats[2].personId = people[1].id;
  tables[10].seats[2].personName = people[1].name;

  return { tables, people, areas: serviceAreas() };
}

export function getDemoSeatingPlan(): SeatingPlan {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return createDemoPlan();
  const plan = JSON.parse(saved) as SeatingPlan;
  // Reuse positions from earlier demos, including plans saved before service areas.
  const positions = new Map<string, ServicePosition>();
  for (const area of plan.areas ?? []) if (area.position) {
    positions.set(area.id, { ...area.position, rotation: area.position.rotation ?? 0 });
  }
  plan.areas = serviceAreas(positions);
  return plan;
}

export function changeDemoSeatingPlan(change: SeatingChange): SeatingPlan {
  const plan = getDemoSeatingPlan();

  if (change.action === 'renumber') {
    const table = plan.tables.find(t => t.id === change.tableId);
    const other = plan.tables.find(t => t.number === change.newNumber);
    if (table?.number === change.newNumber &&
        (plan.tables.find(t => t.number === change.expectedNumber)?.id ?? null) === change.otherTableId) return plan;
    if (!table || table.number !== change.expectedNumber || (other?.id ?? null) !== change.otherTableId) {
      throw new Error('La numeración cambió. Actualiza el plano y vuelve a intentarlo.');
    }
    table.position ??= initialPosition(table.number);
    if (other) {
      other.position ??= initialPosition(other.number);
      other.number = change.expectedNumber;
    }
    table.number = change.newNumber;
    plan.tables.sort((a, b) => a.number - b.number);
  } else if (change.action === 'move-area') {
    const area = plan.areas.find(item => item.id === change.areaId);
    if (!area || (!sameServicePosition(area.position, change.previousPosition) && !sameServicePosition(area.position, change.position))) {
      throw new Error('Esta zona cambió de posición. Actualiza el plano e inténtalo de nuevo.');
    }
    area.position = change.position;
  } else if (change.action === 'shape' || change.action === 'move') {
    const table = plan.tables.find((item) => item.id === change.tableId);
    if (!table) throw new Error('La mesa ya no está disponible.');
    if (change.action === 'shape') {
      table.shape = change.shape;
    } else {
      const current = table.position ?? null;
      if (!samePosition(current, change.previousPosition) && !samePosition(current, change.position)) {
        throw new Error('Esta mesa cambió de posición. Actualiza el plano e inténtalo de nuevo.');
      }
      table.position = change.position;
    }
  } else {
    const seats = plan.tables.flatMap((table) => table.seats);
    const seat = seats.find((item) => item.id === change.seatId);
    if (!seat || seat.personId !== change.previousPersonId) {
      throw new Error('Esta silla cambió. Actualiza el plano y vuelve a intentarlo.');
    }

    if (change.action === 'assign') {
      const person = plan.people.find((item) => item.id === change.personId);
      if (!person) throw new Error('El pase ya no está confirmado.');
      if (seats.some((item) => item.id !== seat.id && item.personId === person.id)) {
        throw new Error('Esta persona ya tiene una silla asignada.');
      }

      const personName = person.requiresName ? change.personName?.trim() : person.name;
      if (!personName || [...personName].length < 2 || [...personName].length > 120) throw new Error('Escribe el nombre de la persona que usará este pase.');
      seat.personId = person.id;
      seat.personName = personName;
    } else {
      seat.personId = null;
      seat.personName = null;
    }
  }

  localStorage.setItem(storageKey, JSON.stringify(plan));
  return plan;
}
