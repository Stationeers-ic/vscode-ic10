import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  type EdgeTypes,
  MiniMap,
  type Node,
  type NodePositionChange,
  type NodeTypes,
  type OnEdgesChange,
  type OnNodesChange,
  ReactFlow,
  type ReactFlowInstance,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@xyflow/react/dist/style.css";
import { useEditorStore } from "../store";
import { DeviceNode } from "./DeviceNode";
import { NetworkEdge } from "./NetworkEdge";

const nodeTypes: NodeTypes = {
  device: DeviceNode,
};

const edgeTypes: EdgeTypes = {
  network: NetworkEdge,
};

interface ContextMenu {
  x: number;
  y: number;
  type: "node" | "edge" | "pane";
  id?: string;
}

export function Editor() {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const nodePositions = useEditorStore((s) => s.nodePositions);
  const setNodePosition = useEditorStore((s) => s.setNodePosition);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);

  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [_reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);

  const devices = Array.from(builder.Devices.values());

  // Calculate default position for a device
  const getDefaultPosition = useCallback(
    (deviceId: number, _index: number) => {
      if (nodePositions[deviceId]) {
        return nodePositions[deviceId];
      }
      const existingCount = devices.filter((d) => d.id !== deviceId && nodePositions[d.id]).length;
      const cols = Math.ceil(Math.sqrt(Math.max(existingCount + 1, 4)));
      const nodeWidth = 140;
      const nodeHeight = 120;
      const gapX = 40;
      const gapY = 40;
      const col = existingCount % cols;
      const row = Math.floor(existingCount / cols);
      return { x: col * (nodeWidth + gapX), y: row * (nodeHeight + gapY) };
    },
    [nodePositions, devices],
  );

  // Convert devices to React Flow nodes
  const initialNodes: Node[] = useMemo(() => {
    return devices.map((device, index) => ({
      id: `device-${device.id}`,
      type: "device",
      position: getDefaultPosition(device.id, index),
      data: { device },
      selected: selectedNodeId === `device-${device.id}`,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, getDefaultPosition, devices.map]);

  // Convert network connections to edges using Network.devices
  const initialEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    const processedPairs = new Set<string>();

    for (const [, network] of builder.Networks) {
      const networkDevices = Array.from(network.devices);
      for (let i = 0; i < networkDevices.length; i++) {
        for (let j = i + 1; j < networkDevices.length; j++) {
          const devA = networkDevices[i];
          const devB = networkDevices[j];
          const pairKey = [Math.min(devA.id, devB.id), Math.max(devA.id, devB.id), network.id].join("-");
          if (!processedPairs.has(pairKey)) {
            processedPairs.add(pairKey);
            edges.push({
              id: `edge-${pairKey}`,
              source: `device-${devA.id}`,
              target: `device-${devB.id}`,
              type: "network",
              data: { networkId: network.id },
            });
          }
        }
      }
    }
    return edges;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builder.Networks]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
  }, [initialNodes, setNodes]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

  // Handle node position changes (drag) - persist to store
  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      onNodesChange(changes);
      changes.forEach((change) => {
        if (change.type === "position" && change.position !== undefined) {
          const positionChange = change as NodePositionChange;
          const deviceId = Number.parseInt(positionChange.id.replace("device-", ""), 10);
          if (!Number.isNaN(deviceId) && positionChange.position) {
            setNodePosition(deviceId, positionChange.position);
          }
        }
      });
    },
    [onNodesChange, setNodePosition],
  );

  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      onEdgesChange(changes);
    },
    [onEdgesChange],
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      setSelectedNode(node.id);
      setContextMenu(null);
    },
    [setSelectedNode],
  );

  const handleEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      const networkId = (edge.data as { networkId?: string })?.networkId;
      if (networkId) {
        setSelectedNode(`network-${networkId}`);
      }
      setContextMenu(null);
    },
    [setSelectedNode],
  );

  const handlePaneClick = useCallback(() => {
    setSelectedNode(null);
    setContextMenu(null);
  }, [setSelectedNode]);

  const handleNodeContextMenu = useCallback((event: React.MouseEvent, node: Node) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY, type: "node", id: node.id });
  }, []);

  const handleEdgeContextMenu = useCallback((event: React.MouseEvent, edge: Edge) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY, type: "edge", id: edge.id });
  }, []);

  const handlePaneContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
  }, []);

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      window.addEventListener("click", handleClick);
      return () => window.removeEventListener("click", handleClick);
    }
  }, [contextMenu]);

  const handleDeleteNode = useCallback(() => {
    if (contextMenu?.id?.startsWith("device-")) {
      const deviceId = Number.parseInt(contextMenu.id.replace("device-", ""), 10);
      if (!Number.isNaN(deviceId)) {
        removeDevice(deviceId);
        setSelectedNode(null);
      }
    }
    setContextMenu(null);
  }, [contextMenu, removeDevice, setSelectedNode]);

  const handleDeleteEdge = useCallback(() => {
    if (contextMenu?.id?.startsWith("edge-")) {
      // Extract networkId from edge data
      const edgeData = edges.find((e) => e.id === contextMenu.id);
      const networkId = (edgeData?.data as { networkId?: string })?.networkId;
      if (networkId) {
        removeNetwork(networkId);
      }
    }
    setContextMenu(null);
  }, [contextMenu, edges, removeNetwork]);

  const handleSelectNode = useCallback(() => {
    if (contextMenu?.id) {
      setSelectedNode(contextMenu.id);
    }
    setContextMenu(null);
  }, [contextMenu, setSelectedNode]);

  return (
    <div ref={reactFlowWrapper} style={{ flex: 1, height: "100%", position: "relative" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        onNodeContextMenu={handleNodeContextMenu}
        onEdgeContextMenu={handleEdgeContextMenu}
        onPaneContextMenu={handlePaneContextMenu}
        onInit={setReactFlowInstance}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        snapToGrid
        snapGrid={[15, 15]}
        deleteKeyCode={["Backspace", "Delete"]}
        multiSelectionKeyCode="Shift"
        selectionOnDrag
        panOnDrag={[1, 2]}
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

      {/* Context Menu */}
      {contextMenu && (
        <div
          style={{
            position: "fixed",
            left: contextMenu.x,
            top: contextMenu.y,
            backgroundColor: "var(--vscode-editorWidget-background)",
            border: "1px solid var(--vscode-widget-border)",
            borderRadius: "4px",
            padding: "4px 0",
            minWidth: "150px",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.3)",
            zIndex: 1000,
          }}
        >
          {contextMenu.type === "node" && (
            <>
              <button
                type="button"
                onClick={handleSelectNode}
                style={{
                  width: "100%",
                  padding: "6px 12px",
                  background: "none",
                  border: "none",
                  textAlign: "left",
                  cursor: "pointer",
                  color: "var(--vscode-foreground)",
                  fontSize: "12px",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vscode-list-hoverBackground)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                Edit Properties
              </button>
              <button
                type="button"
                onClick={handleDeleteNode}
                style={{
                  width: "100%",
                  padding: "6px 12px",
                  background: "none",
                  border: "none",
                  textAlign: "left",
                  cursor: "pointer",
                  color: "var(--vscode-errorForeground)",
                  fontSize: "12px",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vscode-list-hoverBackground)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                Delete Device
              </button>
            </>
          )}
          {contextMenu.type === "edge" && (
            <>
              <button
                type="button"
                onClick={handleSelectNode}
                style={{
                  width: "100%",
                  padding: "6px 12px",
                  background: "none",
                  border: "none",
                  textAlign: "left",
                  cursor: "pointer",
                  color: "var(--vscode-foreground)",
                  fontSize: "12px",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vscode-list-hoverBackground)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                Edit Network
              </button>
              <button
                type="button"
                onClick={handleDeleteEdge}
                style={{
                  width: "100%",
                  padding: "6px 12px",
                  background: "none",
                  border: "none",
                  textAlign: "left",
                  cursor: "pointer",
                  color: "var(--vscode-errorForeground)",
                  fontSize: "12px",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--vscode-list-hoverBackground)")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                Disconnect
              </button>
            </>
          )}
        </div>
      )}

      {/* Empty state */}
      {builder.Devices.size === 0 && (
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
          <div style={{ fontSize: "12px" }}>Click "+ Add" in the Devices tab to add devices</div>
        </div>
      )}
    </div>
  );
}
