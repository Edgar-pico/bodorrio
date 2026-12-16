import { boundPosition, salon, validPosition, type TablePosition } from './salon-layout';

export const serviceSize = { width: 62, height: 24 } as const;
export type ServiceArea = {
  id: string;
  name: string;
  lines: string[];
  isHeadTable: boolean;
  home: TablePosition;
  position: TablePosition | null;
};

const headTableId = '23839ad1-5e58-4d63-9341-672810a453df';
export const headTableColors = { fill: '#946123', border: '#6c4318' };
const serviceColors = { fill: '#315a55', border: '#21463f' };

export function areaColors(area: ServiceArea) {
  return area.isHeadTable ? headTableColors : serviceColors;
}

// Stable keys for wedding_table_positions. These markers have no guest table or seats.
const areas = [
  { id: '65291eb5-453f-429c-b8cb-e56988936994', lines: ['Grupo de', 'rock'], home: { x: 353, y: 43 } },
  { id: '85bd4647-406c-4e49-b076-9ddb08c5d5a9', lines: ['Sonido'], home: { x: 198, y: 43 } },
  { id: 'be4804db-bcb3-4de1-a277-0054ade904f8', lines: ['Dúo'], home: { x: 508, y: 43 } },
  { id: 'f0f1fb88-9103-4b5d-9bbe-788759331583', lines: ['Snacks'], home: { x: 642, y: 136 } },
  { id: 'f7ee0a2e-ac54-4cd2-a4a6-ab179923bb88', lines: ['Espadas'], home: { x: 642, y: 177 } },
  { id: '8160e97a-f7b7-40e8-b346-011d5ead2e5c', lines: ['Fresas con', 'crema y crepas'], home: { x: 642, y: 218 } },
  { id: '82360180-5d72-4f7d-8bc8-58660692055f', lines: ['Inflable'], home: { x: 70, y: 136 } },
  { id: headTableId, lines: ['Mesa', 'principal'], home: { x: 355, y: 94 } }
];

export const serviceIds = areas.map(area => area.id);

export function serviceAreas(positions?: ReadonlyMap<string, TablePosition>): ServiceArea[] {
  return areas.map(area => ({
    ...area, name: area.lines.join(' '), isHeadTable: area.id === headTableId, position: positions?.get(area.id) ?? null
  }));
}

export function boundServicePosition(x: number, y: number): TablePosition {
  const p = boundPosition(x, y); // Also enforce the database limits on the center.
  const half = serviceSize.width / 2;
  return { x: Math.max(half, Math.min(salon.width - half, p.x)), y: p.y };
}

export function validServicePosition(value: unknown): value is TablePosition {
  return validPosition(value) && boundServicePosition(value.x, value.y).x === value.x;
}
