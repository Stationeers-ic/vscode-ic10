import type { NodePosition } from "./store";

// networkId → deviceId → timestamp (ms)
export type ConnectionOrderEntry = Record<string, Record<number, number>>;

export interface MetaData {
  nodePositions: Record<number, NodePosition>;
  connectionOrder: ConnectionOrderEntry;
}

export function encodeMeta(nodePositions: Record<number, NodePosition>, connectionOrder: ConnectionOrderEntry): string {
  return btoa(JSON.stringify({ editor: { nodePositions, connectionOrder } }));
}

export function decodeMeta(encoded: string): MetaData | undefined {
  try {
    const parsed = JSON.parse(atob(encoded));
    return {
      nodePositions: parsed?.editor?.nodePositions ?? {},
      connectionOrder: parsed?.editor?.connectionOrder ?? {},
    };
  } catch {
    return undefined;
  }
}
