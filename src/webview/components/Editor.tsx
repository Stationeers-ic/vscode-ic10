import { useCallback, useMemo, useEffect } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
  type OnNodesChange,
  type OnEdgesChange,
  type NodePositionChange,
  type EdgeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { DeviceNode } from "./DeviceNode";
import { NetworkEdge } from "./NetworkEdge";
import { useEditorStore } from "../store";

const nodeTypes: NodeTypes = {
  device: DeviceNode,
};

const edgeTypes: EdgeTypes = {
  network: NetworkEdge,
};

// Calculate node positions to avoid overlap
function calculatePositions(deviceCount: number): Array<{ x: number; y: number }> {
  const positions: Array<{ x: number; y: number }> = [];
  const cols = Math.ceil(Math.sqrt(deviceCount));
  const nodeWidth = 120;
  const nodeHeight = 120;
  const gapX = 40;
  const gapY = 40;

  for (let i = 0; i < deviceCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    positions.push({
      x: col * (nodeWidth + gapX),
      y: row * (nodeHeight + gapY),
    });
  }

  return positions;
}

export function Editor() {
  const environment = useEditorStore((s) => s.environment);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);

  // Convert devices to React Flow nodes
  const initialNodes: Node[] = useMemo(() => {
    const positions = calculatePositions(environment.devices.length);
    return environment.devices.map((device, index) => ({
      id: `device-${device.id}`,
      type: "device",
      position: positions[index] || { x: 0, y: 0 },
      data: { device },
      selected: selectedNodeId === `device-${device.id}`,
    }));
  }, [environment.devices, selectedNodeId]);

  // Convert network connections to edges
  const initialEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    const processedPairs = new Set<string>();

    environment.devices.forEach((device) => {
      device.ports.forEach((port) => {
        if (!port.network) return; // Skip unassigned ports

        // Find other devices on the same network
        environment.devices.forEach((otherDevice) => {
          if (otherDevice.id === device.id) return;

          const otherPort = otherDevice.ports.find((p) => p.network === port.network);
          if (!otherPort) return;

          const pairKey = [Math.min(device.id, otherDevice.id), Math.max(device.id, otherDevice.id), port.network].join("-");

          if (!processedPairs.has(pairKey)) {
            processedPairs.add(pairKey);
            edges.push({
              id: `edge-${pairKey}`,
              source: `device-${device.id}`,
              target: `device-${otherDevice.id}`,
              type: "network",
              data: { networkId: port.network },
            });
          }
        });
      });
    });

    return edges;
  }, [environment.devices]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Sync nodes when environment changes
  useEffect(() => {
    setNodes(initialNodes);
  }, [initialNodes, setNodes]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

  // Handle node position changes (drag)
  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      onNodesChange(changes);

      // Persist position changes to store
      changes.forEach((change) => {
        if (change.type === "position" && change.position) {
          const positionChange = change as NodePositionChange;
          const deviceId = positionChange.id.replace("device-", "");
          // Positions could be persisted to environment if needed
        }
      });
    },
    [onNodesChange],
  );

  // Handle edge changes
  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      onEdgesChange(changes);
    },
    [onEdgesChange],
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      setSelectedNode(node.id);
    },
    [setSelectedNode],
  );

  const handleEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      const networkId = (edge.data as { networkId?: string })?.networkId;
      if (networkId) {
        setSelectedNode(`network-${networkId}`);
      }
    },
    [setSelectedNode],
  );

  const handlePaneClick = useCallback(() => {
    setSelectedNode(null);
  }, [setSelectedNode]);

  const handleDelete = useCallback(
    (elements: { nodes: Node[]; edges: Edge[] }) => {
      // Handle delete key press
      elements.nodes.forEach((node) => {
        const deviceId = node.id.replace("device-", "");
        const id = Number.parseInt(deviceId, 10);
        if (!Number.isNaN(id)) {
          useEditorStore.getState().removeDevice(id);
        }
      });
    },
    [],
  );

  return (
    <div style={{ flex: 1, height: "100%", position: "relative" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        snapToGrid
        snapGrid={[15, 15]}
        deleteKeyCode={["Backspace", "Delete"]}
        multiSelectionKeyCode="Shift"
        selectionOnDrag
        panOnDrag={[1, 2]} // Middle and right mouse button
        selectNodesOnDrag={false}
        style={{ background: "var(--vscode-editor-background)" }}
        proOptions={{ hideAttribution: true }}
      >
        <Controls
          style={{
            backgroundColor: "var(--vscode-editorWidget-background)",
            border: "1px solid var(--vscode-editorWidget-border)",
          }}
        />
        <MiniMap
          nodeColor={(node) => {
            if (node.type === "device") return "var(--vscode-activityBarBadge-background)";
            return "var(--vscode-badge-background)";
          }}
          style={{
            backgroundColor: "var(--vscode-editorWidget-background)",
            border: "1px solid var(--vscode-editorWidget-border)",
          }}
          pannable
          zoomable
        />
        <Background variant={BackgroundVariant.Dots} gap={15} size={1} color="var(--vscode-widget-border)" />
      </ReactFlow>

      {/* Empty state */}
      {environment.devices.length === 0 && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            textAlign: "center",
            color: "var(--vscode-descriptionForeground)",
            pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: "48px", marginBottom: "16px", opacity: 0.3 }}> </div>
          <div style={{ fontSize: "16px", marginBottom: "8px" }}>No devices added</div>
          <div style={{ fontSize: "12px" }}>
            Click "+ Add" in the Devices tab to add devices
          </div>
        </div>
      )}
    </div>
  );
}
