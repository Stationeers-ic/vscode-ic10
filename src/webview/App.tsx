import { ReactFlowProvider } from "@xyflow/react";
import { useEffect } from "react";
import { Editor } from "./components/Editor";
import { SidePanel } from "./components/SidePanel";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useEditorStore } from "./store";
import type { PersistedState } from "./types";
import { getVsCodeApi } from "./vscode";

export function App() {
  const setBuilderFromJson = useEditorStore((s) => s.setBuilderFromJson);
  const getBuilderJson = useEditorStore((s) => s.getBuilderJson);
  const setNodePositions = useEditorStore((s) => s.setNodePositions);
  const sidePanelOpen = useEditorStore((s) => s.sidePanelOpen);
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const version = useEditorStore((s) => s.version);
  const nodePositions = useEditorStore((s) => s.nodePositions);

  // Register keyboard shortcuts
  useKeyboardShortcuts();

  // Listen for messages from extension host
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === "loadEnvironment") {
        setBuilderFromJson(JSON.stringify(message.environment));
      } else if (message.type === "reload") {
        window.location.reload();
      } else if (message.type === "requestSave") {
        const vscode = getVsCodeApi();
        vscode.postMessage({ type: "save", json: getBuilderJson() });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [setBuilderFromJson, getBuilderJson]);

  // Load initial state from VS Code
  useEffect(() => {
    const vscode = getVsCodeApi();
    const savedState = vscode.getState() as PersistedState | undefined;
    if (savedState?.nodePositions) {
      setNodePositions(savedState.nodePositions);
    }
    // Always request fresh environment from extension
    vscode.postMessage({ type: "getEnvironment" });
  }, [setNodePositions]);

  // Save node positions to VS Code state
  useEffect(() => {
    const vscode = getVsCodeApi();
    vscode.setState({ nodePositions } satisfies PersistedState);
  }, [nodePositions]);

  // Auto-save: send builder JSON to extension whenever version changes (debounced)
  useEffect(() => {
    if (version === 0) return; // Skip initial state
    const timer = setTimeout(() => {
      const vscode = getVsCodeApi();
      vscode.postMessage({ type: "save", json: getBuilderJson() });
    }, 300);
    return () => clearTimeout(timer);
  }, [version, getBuilderJson]);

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
