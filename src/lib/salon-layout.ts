// Coordinate space of the cropped Salón María floor plan, in PDF points.
export const salon = { width: 710, height: 440, tableSize: 40 } as const;
export type TablePosition = { x: number; y: number };

export function initialPosition(number: number): TablePosition {
  const slot = Math.max(0, number - 1) % 20;
  return { x: [220, 294, 416, 490][slot % 4], y: 94 + Math.floor(slot / 4) * 46 };
}

export function boundPosition(x: number, y: number): TablePosition {
  const radius = salon.tableSize / 2;
  return {
    x: Math.max(radius, Math.min(salon.width - radius, Math.round(x))),
    y: Math.max(radius, Math.min(salon.height - radius, Math.round(y)))
  };
}

export function validPosition(value: unknown): value is TablePosition {
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return false;
  const { x, y } = value;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isInteger(x) || !Number.isInteger(y)) return false;
  const bounded = boundPosition(x, y);
  return bounded.x === x && bounded.y === y;
}

export function samePosition(a: TablePosition | null, b: TablePosition | null) {
  return a?.x === b?.x && a?.y === b?.y;
}

const squareSeats = [
  [27, 14], [50, 14], [73, 14], [86, 39], [86, 61],
  [73, 86], [50, 86], [27, 86], [14, 61], [14, 39]
];

export function seatPosition(shape: 'round' | 'square', index: number, total: number) {
  if (shape === 'square' && total === squareSeats.length) return squareSeats[index];
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return [50 + 36 * Math.cos(angle), 50 + 36 * Math.sin(angle)];
}
