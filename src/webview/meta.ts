import type { NodePosition } from "./store";

// networkId → deviceId → timestamp (ms), used to migrate legacy layouts
export type ConnectionOrderEntry = Record<string, Record<number, number>>;

export interface ConnectionEndpoint {
  deviceId: number;
  port: string;
}

export interface ConnectionRecord {
  networkId: string;
  source: ConnectionEndpoint;
  target: ConnectionEndpoint;
}

export interface MetaData {
  nodePositions: Record<number, NodePosition>;
  connectionOrder: ConnectionOrderEntry;
  connections?: ConnectionRecord[];
}

export function encodeMeta(
  nodePositions: Record<number, NodePosition>,
  connectionOrder: ConnectionOrderEntry,
  connections: ConnectionRecord[] = [],
): string {
  return btoa(JSON.stringify({ editor: { nodePositions, connectionOrder, connections } }));
}

export function decodeMeta(encoded: string): MetaData | undefined {
  try {
    const parsed = JSON.parse(atob(encoded));
    return {
      nodePositions: parsed?.editor?.nodePositions ?? {},
      connectionOrder: parsed?.editor?.connectionOrder ?? {},
      connections: Array.isArray(parsed?.editor?.connections) ? parsed.editor.connections : undefined,
    };
  } catch {
    return undefined;
  }
}
