import type { NodePosition } from "./store";

export function encodeMeta(nodePositions: Record<number, NodePosition>): string {
  return btoa(JSON.stringify({ editor: { nodePositions } }));
}

export function decodeMeta(encoded: string): Record<number, NodePosition> | undefined {
  try {
    const parsed = JSON.parse(atob(encoded));
    return parsed?.editor?.nodePositions ?? undefined;
  } catch {
    return undefined;
  }
}
