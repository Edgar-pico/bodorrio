import type { ServiceArea, ServicePosition } from './service-areas';
import type { TablePosition } from './salon-layout';

export type TableShape = 'round' | 'square';
export type Seat = {
  id: string;
  number: number;
  personId: string | null;
  personName?: string | null;
};
export type SeatingTable = {
  id: string;
  number: number;
  shape: TableShape;
  position?: TablePosition | null;
  seats: Seat[];
};
export type SeatingPerson = {
  id: string;
  name: string;
  invitationName: string;
  invitationCode: string;
  kind: 'adult' | 'child';
  requiresName: boolean;
};
export type SeatingPlan = { tables: SeatingTable[]; people: SeatingPerson[]; areas: ServiceArea[] };
export type RenumberChange = {
  action: 'renumber';
  tableId: string;
  expectedNumber: number;
  newNumber: number;
  otherTableId: string | null;
};

export type SeatingChange =
  | RenumberChange
  | { action: 'move-area'; areaId: string; position: ServicePosition; previousPosition: ServicePosition | null }
  | { action: 'move'; tableId: string; position: TablePosition; previousPosition: TablePosition | null }
  | { action: 'assign'; seatId: string; personId: string; personName?: string; previousPersonId: string | null }
  | { action: 'release'; seatId: string; previousPersonId: string }
  | { action: 'shape'; tableId: string; shape: TableShape };
