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
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { DeviceNode } from "./DeviceNode";
import { EmptyState } from "./EmptyState";
import { NetworkEdge } from "./NetworkEdge";
import "./Editor.css";

const nodeTypes: NodeTypes = {
  device: DeviceNode,
};

const edgeTypes: EdgeTypes = {
  network: NetworkEdge,
};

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

  const [contextMenu, setContextMenu] = useState<ContextMenuItem | null>(null);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);
  const fitViewCalled = useRef(false);

  const [dragSourcePort, setDragSourcePort] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const devices = Array.from(builder.Devices.values());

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

        const network = builder.Networks.get(networkId);
        if (!network) continue;

        for (const otherDevice of network.devices) {
          if (otherDevice.id === deviceData.id) continue;

          const otherDeviceData = data.devices.find((d) => d.id === otherDevice.id);
          if (!otherDeviceData?.ports) continue;

          for (const otherPortEntry of otherDeviceData.ports) {
            if (otherPortEntry.network !== networkId) continue;
            const targetPort = resolvePortName(otherPortEntry.port, otherDevice.id, builder);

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
    if (initialNodes.length > 0 && !fitViewCalled.current && reactFlowInstance) {
      fitViewCalled.current = true;
      setTimeout(() => reactFlowInstance.fitView({ padding: 0.2 }), 100);
    }
  }, [initialNodes, setNodes, reactFlowInstance]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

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

      const sourceType = DevicePorts.getPortTypes(sourcePort as any);
      const targetType = DevicePorts.getPortTypes(targetPort as any);
      const isCompatible = sourceType === targetType;

      if (!isCompatible) return;

      connectPorts(sourceDeviceId, sourcePort, targetDeviceId, targetPort);
    },
    [connectPorts],
  );

  const handleConnectEnd: OnConnectEnd = useCallback(() => {
    setIsDragging(false);
    setDragSourcePort(null);
  }, []);

  const isHandleCompatible = useCallback(
    (portName: string): boolean => {
      if (!dragSourcePort) return true;
      const sourceType = DevicePorts.getPortTypes(dragSourcePort as any);
      const targetType = DevicePorts.getPortTypes(portName as any);
      return sourceType === targetType;
    },
    [dragSourcePort],
  );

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
    <div ref={reactFlowWrapper as RefObject<HTMLDivElement>} className="editor">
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

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          type={contextMenu.type}
          onSelect={handleSelectNode}
          onDelete={contextMenu.type === "node" ? handleDeleteNode : handleDeleteEdge}
          onClose={() => setContextMenu(null)}
        />
      )}

      {builder.Devices.size === 0 && (
        <EmptyState icon=" " title="No devices added" description='Click "+ Add" in the Devices tab to add devices' />
      )}
    </div>
  );
}

function resolvePortName(portName: string, deviceId: number, builder: import("@stationeers-ic/ic10").Builer): string {
  if (portName !== "default") return portName;
  const device = builder.Devices.get(deviceId);
  if (!device) return "Data Input";
  const portIndex = device.ports.getDataPortIndex();
  if (portIndex < 0) return "Data Input";
  const allPorts = device.ports.getAllPorts();
  for (const [name, index] of allPorts) {
    if (index === portIndex) return name;
  }
  return "Data Input";
}
