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
  pinnedProps?: Record<string, string[]>;
  [key: string]: unknown;
}

const KNOWN_EDITOR_KEYS = new Set(["nodePositions", "connectionOrder", "connections", "pinnedProps"]);

export function encodeMeta(meta: MetaData): string {
  const { nodePositions, connectionOrder, connections, pinnedProps, ...extras } = meta;
  const editor: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(extras)) {
    if (value !== undefined) editor[key] = value;
  }
  editor.nodePositions = nodePositions;
  editor.connectionOrder = connectionOrder;
  if (connections !== undefined) editor.connections = connections;
  if (pinnedProps !== undefined && Object.keys(pinnedProps).length > 0) editor.pinnedProps = pinnedProps;
  return btoa(JSON.stringify({ editor }));
}

export function decodeMeta(encoded: string): MetaData | undefined {
  try {
    const parsed = JSON.parse(atob(encoded));
    const editor = parsed?.editor;
    const extras: Record<string, unknown> = {};
    if (editor && typeof editor === "object" && !Array.isArray(editor)) {
      for (const [key, value] of Object.entries(editor)) {
        if (!KNOWN_EDITOR_KEYS.has(key)) extras[key] = value;
      }
    }

    const pinnedProps: Record<string, string[]> = {};
    const rawPinned = editor?.pinnedProps;
    if (rawPinned && typeof rawPinned === "object" && !Array.isArray(rawPinned)) {
      for (const [deviceId, names] of Object.entries(rawPinned)) {
        if (!Array.isArray(names)) continue;
        const validNames = names.filter((name): name is string => typeof name === "string");
        if (validNames.length > 0) pinnedProps[deviceId] = [...validNames];
      }
    }

    return {
      ...extras,
      nodePositions: editor?.nodePositions ?? {},
      connectionOrder: editor?.connectionOrder ?? {},
      connections: Array.isArray(editor?.connections) ? editor.connections : undefined,
      pinnedProps: Object.keys(pinnedProps).length > 0 ? pinnedProps : undefined,
    };
  } catch {
    return undefined;
  }
}
