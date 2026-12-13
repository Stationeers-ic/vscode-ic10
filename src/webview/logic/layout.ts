import type { NodePosition } from "../store";

const COLUMN_COUNT = 4;
const COLUMN_WIDTH = 180;
const ROW_HEIGHT = 160;

function positionKey(position: NodePosition): string {
  return `${position.x}:${position.y}`;
}

function gridPosition(index: number): NodePosition {
  return {
    x: (index % COLUMN_COUNT) * COLUMN_WIDTH,
    y: Math.floor(index / COLUMN_COUNT) * ROW_HEIGHT,
  };
}

export function nextNodePosition(positions: Record<number, NodePosition>): NodePosition {
  const occupied = new Set(Object.values(positions).map(positionKey));
  let index = 0;
  while (occupied.has(positionKey(gridPosition(index)))) index++;
  return gridPosition(index);
}

export function ensureNodePositions(
  deviceIds: Iterable<number>,
  restored: Record<number, NodePosition>,
): Record<number, NodePosition> {
  const ids = new Set(deviceIds);
  const positions: Record<number, NodePosition> = {};
  for (const [id, position] of Object.entries(restored)) {
    if (ids.has(Number(id)) && Number.isFinite(position?.x) && Number.isFinite(position?.y)) {
      positions[Number(id)] = { x: position.x, y: position.y };
    }
  }

  for (const id of [...ids].sort((a, b) => a - b)) {
    if (!positions[id]) {
      positions[id] = nextNodePosition(positions);
    }
  }
  return positions;
}
