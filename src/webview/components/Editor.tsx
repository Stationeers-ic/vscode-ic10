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
  const environment = useEditorStore((s) => s.environment);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const nodePositions = useEditorStore((s) => s.nodePositions);
  const setNodePosition = useEditorStore((s) => s.setNodePosition);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const _removeNetwork = useEditorStore((s) => s.removeNetwork);

  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [_reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);

  // Calculate default position for a device
  const getDefaultPosition = useCallback(
    (deviceId: number, _index: number) => {
      // Check if we have a persisted position
      if (nodePositions[deviceId]) {
        return nodePositions[deviceId];
      }
      // Calculate new position based on existing nodes
      const existingCount = environment.devices.filter((d) => d.id !== deviceId && nodePositions[d.id]).length;
      const cols = Math.ceil(Math.sqrt(Math.max(existingCount + 1, 4)));
      const nodeWidth = 140;
      const nodeHeight = 120;
      const gapX = 40;
      const gapY = 40;

      const col = existingCount % cols;
      const row = Math.floor(existingCount / cols);

      return {
        x: col * (nodeWidth + gapX),
        y: row * (nodeHeight + gapY),
      };
    },
    [nodePositions, environment.devices],
  );

  // Convert devices to React Flow nodes
  const initialNodes: Node[] = useMemo(() => {
    return environment.devices.map((device, index) => ({
      id: `device-${device.id}`,
      type: "device",
      position: getDefaultPosition(device.id, index),
      data: { device },
      selected: selectedNodeId === `device-${device.id}`,
    }));
  }, [environment.devices, selectedNodeId, getDefaultPosition]);

  // Convert network connections to edges
  const initialEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    const processedPairs = new Set<string>();

    console.log("[Editor] Calculating edges, devices:", environment.devices.length);
    environment.devices.forEach((device) => {
      device.ports.forEach((port) => {
        if (!port.network) return;

        environment.devices.forEach((otherDevice) => {
          if (otherDevice.id === device.id) return;

          const otherPort = otherDevice.ports.find((p) => p.network === port.network);
          if (!otherPort) return;

          const pairKey = [Math.min(device.id, otherDevice.id), Math.max(device.id, otherDevice.id), port.network].join(
            "-",
          );

          if (!processedPairs.has(pairKey)) {
            processedPairs.add(pairKey);
            console.log("[Editor] Edge found:", { source: device.id, target: otherDevice.id, network: port.network });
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

    console.log("[Editor] Total edges:", edges.length);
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

  // Handle node position changes (drag) - persist to store
  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      onNodesChange(changes);

      // Persist position changes to store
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

  // Context menu handlers
  const handleNodeContextMenu = useCallback((event: React.MouseEvent, node: Node) => {
    event.preventDefault();
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      type: "node",
      id: node.id,
    });
  }, []);

  const handleEdgeContextMenu = useCallback((event: React.MouseEvent, edge: Edge) => {
    event.preventDefault();
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      type: "edge",
      id: edge.id,
    });
  }, []);

  const handlePaneContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    // Don't show context menu on empty pane
  }, []);

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      window.addEventListener("click", handleClick);
      return () => window.removeEventListener("click", handleClick);
    }
  }, [contextMenu]);

  // Context menu actions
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
      // Parse edge ID: "edge-{sourceId}-{targetId}-{networkId}"
      // Network ID may contain hyphens, so split carefully
      const edgeContent = contextMenu.id.replace("edge-", "");
      const firstDash = edgeContent.indexOf("-");
      const secondDash = edgeContent.indexOf("-", firstDash + 1);

      if (firstDash !== -1 && secondDash !== -1) {
        const sourceId = Number.parseInt(edgeContent.substring(0, firstDash), 10);
        const targetId = Number.parseInt(edgeContent.substring(firstDash + 1, secondDash), 10);
        const networkId = edgeContent.substring(secondDash + 1);

        if (!Number.isNaN(sourceId) && !Number.isNaN(targetId) && networkId) {
          const store = useEditorStore.getState();
          const sourceDevice = store.environment.devices.find((d) => d.id === sourceId);
          const targetDevice = store.environment.devices.find((d) => d.id === targetId);

          if (sourceDevice && targetDevice) {
            const newSourcePorts = sourceDevice.ports.map((p) => (p.network === networkId ? { ...p, network: "" } : p));
            const newTargetPorts = targetDevice.ports.map((p) => (p.network === networkId ? { ...p, network: "" } : p));

            store.updateDevice(sourceId, { ports: newSourcePorts });
            store.updateDevice(targetId, { ports: newTargetPorts });
          }
        }
      }
    }
    setContextMenu(null);
  }, [contextMenu]);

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
          <div style={{ fontSize: "12px" }}>Click "+ Add" in the Devices tab to add devices</div>
        </div>
      )}
    </div>
  );
}
