import type { ServiceArea } from './service-areas';
import type { TablePosition } from './salon-layout';
import type { TableShape } from './seating';

export type FloorTable = { number: number; shape: TableShape; position: TablePosition | null; chairs: number[] };
export type ReceptionPass = { table: number | null; chair: number | null; name: string | null; kind: 'adult' | 'child'; ordinal: number };
export type GuestLocation = { tables: FloorTable[]; areas: ServiceArea[]; passes: ReceptionPass[] };
export type Party = {
  name: string; code: string; mode: 'individual' | 'group';
  adults: number; children: number; allowedAdults: number; allowedChildren: number;
  confirmedAt: string | null; note: string | null;
  contacts: { name: string; phone: string }[]; passes: ReceptionPass[];
};
export type ReceptionReport = { tables: FloorTable[]; areas: ServiceArea[]; invitations: Party[] };

export function passKind(pass: ReceptionPass) { return pass.kind === 'adult' ? 'Adulto' : 'Niño'; }
export function passName(pass: ReceptionPass) { return pass.name || (passKind(pass) + ' ' + pass.ordinal + ' · Nombre por registrar'); }
export function reportRows(report: ReceptionReport) {
  return report.invitations.flatMap(party => party.passes.map(pass => ({ party, pass })));
}
export function confirmationDate(value: string | null) {
  return value ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' }).format(new Date(value)) : 'Sin fecha';
}
