import { boundPosition, salon, validPosition, type TablePosition } from './salon-layout';

export type AreaSize = { width: number; height: number };
const standardSize: AreaSize = { width: 62, height: 24 };
const buffetSize: AreaSize = { width: 62, height: 17 };
export type ServicePosition = TablePosition & { rotation: number };

export type ServiceArea = {
  id: string;
  name: string;
  lines: string[];
  isHeadTable: boolean;
  isBuffet: boolean;
  home: TablePosition;
  position: ServicePosition | null;
};

const headTableId = '23839ad1-5e58-4d63-9341-672810a453df';
export const headTableColors = { fill: '#946123', border: '#6c4318' };
export const buffetColors = { fill: '#405978', border: '#243c5e' };
const serviceColors = { fill: '#315a55', border: '#21463f' };

export function areaColors(area: ServiceArea) {
  return area.isHeadTable ? headTableColors : area.isBuffet ? buffetColors : serviceColors;
}

export function serviceSizeFor(area: Pick<ServiceArea, 'isBuffet'>): AreaSize {
  return area.isBuffet ? buffetSize : standardSize;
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
  { id: headTableId, lines: ['Mesa', 'principal'], home: { x: 355, y: 94 } },
  { id: '7d527dbe-21fc-4c55-8b5a-c77722531dd3', lines: ['Buffetera 1'], home: { x: 70, y: 200 }, isBuffet: true },
  { id: '9bbada02-4cf2-4ba3-a949-ca23ebaae273', lines: ['Buffetera 2'], home: { x: 70, y: 264 }, isBuffet: true },
  { id: 'e2f95d65-b2d9-42d6-8470-48cf6bf3d9a7', lines: ['Buffetera 3'], home: { x: 70, y: 328 }, isBuffet: true }
];

export const serviceIds = areas.map(area => area.id);

export function serviceAreas(positions?: ReadonlyMap<string, ServicePosition>): ServiceArea[] {
  return areas.map(area => ({
    ...area, name: area.lines.join(' '), isHeadTable: area.id === headTableId,
    isBuffet: !!area.isBuffet, position: positions?.get(area.id) ?? null
  }));
}

// Axis-aligned footprint of the rotated marker in the coordinate system of the map.
export function serviceBounds(degrees: number, size: AreaSize) {
  const angle = degrees * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
  return { width: size.width * cos + size.height * sin, height: size.width * sin + size.height * cos };
}

export function boundServicePosition(x: number, y: number, degrees: number, size: AreaSize): ServicePosition {
  const rotation = ((Math.round(degrees) % 360) + 360) % 360;
  const { width, height } = serviceBounds(rotation, size);
  // An integer center must satisfy both the map edges and the Supabase coordinate limits.
  const p = boundPosition(x, y);
  const dx = Math.ceil(width / 2 - 1e-9), dy = Math.ceil(height / 2 - 1e-9);
  return {
    x: Math.max(dx, Math.min(salon.width - dx, p.x)),
    y: Math.max(dy, Math.min(salon.height - dy, p.y)),
    rotation
  };
}

export function sameServicePosition(a: ServicePosition | null, b: ServicePosition | null) {
  return a?.x === b?.x && a?.y === b?.y && a?.rotation === b?.rotation;
}

// A legacy center can satisfy the database limits even if the current marker
// would cross the border. Accept it for the compare-and-swap filter only.
export function parseStoredPosition(value: unknown): ServicePosition | null {
  if (!validPosition(value)) return null;
  // Older browsers sent just x and y before rotated markers were supported.
  const rotation = 'rotation' in value ? value.rotation : 0;
  if (typeof rotation !== 'number' || !Number.isInteger(rotation) || rotation < 0 || rotation > 359) return null;
  return { x: value.x, y: value.y, rotation };
}

export function parseServicePosition(id: string, value: unknown): ServicePosition | null {
  const area = areas.find(item => item.id === id);
  const pos = parseStoredPosition(value);
  if (!area || !pos) return null;
  const p = boundServicePosition(pos.x, pos.y, pos.rotation, serviceSizeFor({ isBuffet: !!area.isBuffet }));
  return sameServicePosition(p, pos) ? p : null;
}
