import { ReactFlowProvider } from "@xyflow/react";
import { useEffect } from "react";
import { Editor } from "./components/Editor";
import { SidePanel } from "./components/SidePanel";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { type NodePosition, useEditorStore } from "./store";
import type { IC10Environment } from "./types";
import { getVsCodeApi } from "./vscode";

interface PersistedState {
  environment: IC10Environment;
  nodePositions: Record<number, NodePosition>;
}

export function App() {
  const setEnvironment = useEditorStore((s) => s.setEnvironment);
  const setNodePositions = useEditorStore((s) => s.setNodePositions);
  const sidePanelOpen = useEditorStore((s) => s.sidePanelOpen);
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const environment = useEditorStore((s) => s.environment);
  const nodePositions = useEditorStore((s) => s.nodePositions);

  // Register keyboard shortcuts
  useKeyboardShortcuts();

  // Listen for messages from extension host
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === "loadEnvironment") {
        setEnvironment(message.environment);
      } else if (message.type === "requestSave") {
        // Extension requests save - send current environment
        const vscode = getVsCodeApi();
        const currentEnv = useEditorStore.getState().environment;
        console.log("[App] Requested save, sending environment");
        vscode.postMessage({ type: "save", environment: currentEnv });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [setEnvironment]);

  // Load initial state from VS Code
  useEffect(() => {
    const vscode = getVsCodeApi();
    const savedState = vscode.getState() as PersistedState | null;
    if (savedState?.environment) {
      setEnvironment(savedState.environment);
      if (savedState.nodePositions) {
        setNodePositions(savedState.nodePositions);
      }
    } else {
      // Request environment from extension
      vscode.postMessage({ type: "getEnvironment" });
    }
  }, [setEnvironment, setNodePositions]);

  // Save state on changes (persist webview state)
  useEffect(() => {
    const vscode = getVsCodeApi();
    vscode.setState({ environment, nodePositions } satisfies PersistedState);
  }, [environment, nodePositions]);

  // Auto-save: send environment to extension whenever it changes (debounced)
  useEffect(() => {
    // Skip initial state (empty environment)
    if (environment.chips.length === 0 && environment.devices.length === 0 && environment.networks.length === 0) {
      return;
    }
    const timer = setTimeout(() => {
      const vscode = getVsCodeApi();
      vscode.postMessage({ type: "save", environment });
    }, 300);
    return () => clearTimeout(timer);
  }, [environment]);

  return (
    <ReactFlowProvider>
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          overflow: "hidden",
        }}
      >
        <Editor />
        {sidePanelOpen && <SidePanel />}

        {/* Toggle panel button - always visible */}
        <button
          type="button"
          onClick={toggleSidePanel}
          style={{
            position: "absolute",
            right: sidePanelOpen ? "300px" : "0",
            top: "50%",
            transform: "translateY(-50%)",
            width: "20px",
            height: "40px",
            backgroundColor: "var(--vscode-editorWidget-background)",
            border: "1px solid var(--vscode-widget-border)",
            borderRight: sidePanelOpen ? "1px solid var(--vscode-widget-border)" : "none",
            borderRadius: sidePanelOpen ? "4px 0 0 4px" : "4px 0 0 4px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--vscode-foreground)",
            fontSize: "12px",
            zIndex: 100,
            transition: "right 0.2s",
          }}
          title={sidePanelOpen ? "Close panel" : "Open panel"}
        >
          {sidePanelOpen ? "›" : "‹"}
        </button>
      </div>
    </ReactFlowProvider>
  );
}
