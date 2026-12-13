import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  type Edge,
  type EdgeTypes,
  MiniMap,
  type Node,
  type NodeTypes,
  type OnBeforeDelete,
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
import { buildNetworkEdges } from "../logic/chain-layout";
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
  const commitNodePositions = useEditorStore((s) => s.commitNodePositions);
  const lastAddedDeviceId = useEditorStore((s) => s.lastAddedDeviceId);
  const clearLastAddedDevice = useEditorStore((s) => s.clearLastAddedDevice);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const deleteSelection = useEditorStore((s) => s.deleteSelection);
  const connectPorts = useEditorStore((s) => s.connectPorts);
  const disconnectEdge = useEditorStore((s) => s.disconnectEdge);
  const connections = useEditorStore((s) => s.connections);

  const [contextMenu, setContextMenu] = useState<ContextMenuItem | null>(null);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);
  const fitViewCalled = useRef(false);

  const [dragSourcePort, setDragSourcePort] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const devices = Array.from(builder.Devices.values());

  // biome-ignore lint/correctness/useExhaustiveDependencies: version triggers recalculation
  const initialNodes: Node[] = useMemo(() => {
    return devices.map((device, index) => ({
      id: `device-${device.id}`,
      type: "device",
      position: nodePositions[device.id] ?? { x: (index % 4) * 180, y: Math.floor(index / 4) * 160 },
      data: { device },
      selected: selectedNodeId === `device-${device.id}` || lastAddedDeviceId === device.id,
    }));
  }, [version, selectedNodeId, nodePositions, lastAddedDeviceId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: version triggers recalculation
  const initialEdges: Edge[] = useMemo(() => {
    return buildNetworkEdges(builder, connections);
  }, [version, connections]);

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

  useEffect(() => {
    if (lastAddedDeviceId === null || !reactFlowInstance) return;
    const position = nodePositions[lastAddedDeviceId];
    if (!position) return;
    const timer = setTimeout(() => {
      void reactFlowInstance.setCenter(position.x + 70, position.y + 60, {
        zoom: reactFlowInstance.getZoom(),
        duration: 150,
      });
      clearLastAddedDevice();
    }, 50);
    return () => clearTimeout(timer);
  }, [lastAddedDeviceId, reactFlowInstance, nodePositions, clearLastAddedDevice]);

  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      onNodesChange(changes);
    },
    [onNodesChange],
  );

  const handleNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node, draggedNodes: Node[]) => {
      const movedNodes = draggedNodes.length > 0 ? draggedNodes : [node];
      const positions = Object.fromEntries(
        movedNodes.map((movedNode) => [
          Number.parseInt(movedNode.id.replace("device-", ""), 10),
          { ...movedNode.position },
        ]),
      );
      commitNodePositions(positions);
    },
    [commitNodePositions],
  );

  const handleBeforeDelete: OnBeforeDelete = useCallback(
    ({ nodes: deletedNodes, edges: deletedEdges }) => {
      const deviceIds = deletedNodes.map((node) => parseDeviceId(node.id)).filter((id): id is number => id !== null);
      const edgeSelections = deletedEdges.flatMap((edge) => {
        if (!edge.data) return [];
        const data = edge.data as {
          networkId: string;
          sourcePort: string;
          targetPort: string;
          sourceDeviceId: number;
          targetDeviceId: number;
        };
        return [
          {
            networkId: data.networkId,
            sourceDeviceId: data.sourceDeviceId,
            sourcePort: data.sourcePort,
            targetDeviceId: data.targetDeviceId,
            targetPort: data.targetPort,
          },
        ];
      });
      deleteSelection(deviceIds, edgeSelections);
      return false;
    },
    [deleteSelection],
  );

  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      const removeChanges = changes.filter((c): c is { type: "remove"; id: string } => c.type === "remove");
      if (removeChanges.length > 0) {
        for (const change of removeChanges) {
          const edgeData = edges.find((e) => e.id === change.id);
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
      }
      onEdgesChange(changes);
    },
    [onEdgesChange, edges, disconnectEdge],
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
    (_: React.MouseEvent, _edge: Edge) => {
      setSelectedNode(null);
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
        onBeforeDelete={handleBeforeDelete}
        onNodeDragStop={handleNodeDragStop}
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
        connectOnClick={false}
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
