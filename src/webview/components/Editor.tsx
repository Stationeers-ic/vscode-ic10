import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  type Edge,
  type EdgeTypes,
  MiniMap,
  type Node,
  type NodePositionChange,
  type NodeTypes,
  type OnConnect,
  type OnConnectEnd,
  type OnConnectStart,
  type OnEdgesChange,
  type OnNodesChange,
  ReactFlow,
  type ReactFlowInstance,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@xyflow/react/dist/style.css";
import { DevicePorts } from "@stationeers-ic/ic10";
import { parseDeviceId } from "../constants";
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
  const version = useEditorStore((s) => s.version);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const nodePositions = useEditorStore((s) => s.nodePositions);
  const setNodePosition = useEditorStore((s) => s.setNodePosition);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const connectPorts = useEditorStore((s) => s.connectPorts);
  const disconnectEdge = useEditorStore((s) => s.disconnectEdge);

  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);
  const fitViewCalled = useRef(false);

  // Drag state for handle compatibility highlighting
  const [dragSourcePort, setDragSourcePort] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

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
  // biome-ignore lint/correctness/useExhaustiveDependencies: version triggers recalculation
  const initialNodes: Node[] = useMemo(() => {
    return devices.map((device, index) => ({
      id: `device-${device.id}`,
      type: "device",
      position: getDefaultPosition(device.id, index),
      data: { device },
      selected: selectedNodeId === `device-${device.id}`,
    }));
  }, [version, selectedNodeId, nodePositions]);

  // Generate edges from port-to-network mappings
  // biome-ignore lint/correctness/useExhaustiveDependencies: version triggers recalculation
  const initialEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    const seen = new Set<string>();

    const data = builder.toData();

    for (const deviceData of data.devices) {
      if (!deviceData.ports) continue;

      for (const portEntry of deviceData.ports) {
        const networkId = portEntry.network;
        const sourcePort = resolvePortName(portEntry.port, deviceData.id, builder);

        // Find all other devices on this network
        const network = builder.Networks.get(networkId);
        if (!network) continue;

        for (const otherDevice of network.devices) {
          if (otherDevice.id === deviceData.id) continue;

          // Find the other device's port on this network
          const otherDeviceData = data.devices.find((d) => d.id === otherDevice.id);
          if (!otherDeviceData?.ports) continue;

          for (const otherPortEntry of otherDeviceData.ports) {
            if (otherPortEntry.network !== networkId) continue;
            const targetPort = resolvePortName(otherPortEntry.port, otherDevice.id, builder);

            // Create unique key for this edge (order-independent)
            const minId = Math.min(deviceData.id, otherDevice.id);
            const maxId = Math.max(deviceData.id, otherDevice.id);
            const portKey =
              deviceData.id < otherDevice.id ? `${sourcePort}-${targetPort}` : `${targetPort}-${sourcePort}`;
            const edgeKey = `${minId}-${maxId}-${networkId}-${portKey}`;

            if (!seen.has(edgeKey)) {
              seen.add(edgeKey);
              edges.push({
                id: `edge-${edgeKey}`,
                source: `device-${deviceData.id}`,
                target: `device-${otherDevice.id}`,
                sourceHandle: sourcePort,
                targetHandle: targetPort,
                type: "network",
                data: {
                  networkId,
                  sourcePort,
                  targetPort,
                  sourceDeviceId: deviceData.id,
                  targetDeviceId: otherDevice.id,
                },
              });
            }
          }
        }
      }
    }

    return edges;
  }, [version]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
    // Fit view once when nodes first appear
    if (initialNodes.length > 0 && !fitViewCalled.current && reactFlowInstance) {
      fitViewCalled.current = true;
      setTimeout(() => reactFlowInstance.fitView({ padding: 0.2 }), 100);
    }
  }, [initialNodes, setNodes, reactFlowInstance]);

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

  // Connection handlers
  const handleConnectStart: OnConnectStart = useCallback((_event, params) => {
    const portName = params.handleId;
    if (portName) {
      setDragSourcePort(portName);
      setIsDragging(true);
    }
  }, []);

  const handleConnect: OnConnect = useCallback(
    (connection) => {
      setIsDragging(false);
      setDragSourcePort(null);

      const sourceDeviceId = parseDeviceId(connection.source);
      const targetDeviceId = parseDeviceId(connection.target);
      const sourcePort = connection.sourceHandle;
      const targetPort = connection.targetHandle;

      if (sourceDeviceId === null || targetDeviceId === null || !sourcePort || !targetPort) return;

      // Validate compatibility
      const sourceTypes = DevicePorts.getPortTypes(sourcePort as any);
      const targetTypes = DevicePorts.getPortTypes(targetPort as any);
      const isCompatible = sourceTypes.some((t) => targetTypes.includes(t));

      if (!isCompatible) return;

      connectPorts(sourceDeviceId, sourcePort, targetDeviceId, targetPort);
    },
    [connectPorts],
  );

  const handleConnectEnd: OnConnectEnd = useCallback(() => {
    setIsDragging(false);
    setDragSourcePort(null);
  }, []);

  // Check if a handle is compatible with the current drag source
  const isHandleCompatible = useCallback(
    (portName: string): boolean => {
      if (!dragSourcePort) return true;
      const sourceTypes = DevicePorts.getPortTypes(dragSourcePort as any);
      const targetTypes = DevicePorts.getPortTypes(portName as any);
      return sourceTypes.some((t) => targetTypes.includes(t));
    },
    [dragSourcePort],
  );

  // Apply drag state to handles via DOM
  useEffect(() => {
    if (!isDragging) return;

    const handles = document.querySelectorAll(".device-node__handle");
    for (const handle of handles) {
      const portId = handle.getAttribute("data-handleid") || handle.getAttribute("id");
      if (!portId) continue;

      if (isHandleCompatible(portId)) {
        handle.classList.remove("device-node__handle--disabled");
        handle.classList.add("device-node__handle--compatible");
      } else {
        handle.classList.add("device-node__handle--disabled");
        handle.classList.remove("device-node__handle--compatible");
      }
    }

    return () => {
      for (const handle of handles) {
        handle.classList.remove("device-node__handle--disabled", "device-node__handle--compatible");
      }
    };
  }, [isDragging, isHandleCompatible]);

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

  const handlePaneContextMenu = useCallback((event: MouseEvent | React.MouseEvent) => {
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
      const edgeData = edges.find((e) => e.id === contextMenu.id);
      if (edgeData?.data) {
        const { networkId, sourcePort, targetPort, sourceDeviceId, targetDeviceId } = edgeData.data as {
          networkId: string;
          sourcePort: string;
          targetPort: string;
          sourceDeviceId: number;
          targetDeviceId: number;
        };
        disconnectEdge(networkId, sourceDeviceId, sourcePort, targetDeviceId, targetPort);
      }
    }
    setContextMenu(null);
  }, [contextMenu, edges, disconnectEdge]);

  const handleSelectNode = useCallback(() => {
    if (contextMenu?.id) {
      setSelectedNode(contextMenu.id);
    }
    setContextMenu(null);
  }, [contextMenu, setSelectedNode]);

  return (
    <div ref={reactFlowWrapper as RefObject<HTMLDivElement>} style={{ flex: 1, height: "100%", position: "relative" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        onNodeContextMenu={handleNodeContextMenu}
        onEdgeContextMenu={handleEdgeContextMenu}
        onPaneContextMenu={handlePaneContextMenu}
        onInit={setReactFlowInstance}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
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

// Helper: resolve "default" port name to actual port name using the builder
function resolvePortName(portName: string, deviceId: number, builder: import("@stationeers-ic/ic10").Builer): string {
  if (portName !== "default") return portName;
  const device = builder.Devices.get(deviceId);
  if (!device) return "Connection";
  const portIndex = device.ports.getDataPortIndex();
  if (portIndex < 0) return "Connection";
  const allPorts = device.ports.getAllPorts();
  return allPorts.getByValue(portIndex) || "Connection";
}
