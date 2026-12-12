import { ReactFlowProvider } from "@xyflow/react";
import { useEffect } from "react";
import { Editor } from "./components/Editor";
import { SidePanel } from "./components/SidePanel";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useEditorStore } from "./store";
import type { PersistedState } from "./types";
import { getVsCodeApi } from "./vscode";
import "./App.css";

export function App() {
  const setBuilderFromJson = useEditorStore((s) => s.setBuilderFromJson);
  const getBuilderJson = useEditorStore((s) => s.getBuilderJson);
  const setNodePositions = useEditorStore((s) => s.setNodePositions);
  const sidePanelOpen = useEditorStore((s) => s.sidePanelOpen);
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const version = useEditorStore((s) => s.version);
  const nodePositions = useEditorStore((s) => s.nodePositions);
  const error = useEditorStore((s) => s.error);
  const setError = useEditorStore((s) => s.setError);

  useKeyboardShortcuts();

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === "loadEnvironment") {
        setBuilderFromJson(JSON.stringify(message.environment));
      } else if (message.type === "loadError") {
        setError(message.error);
      } else if (message.type === "saveResult") {
        setError(message.success ? null : message.error);
      } else if (message.type === "reload") {
        window.location.reload();
      } else if (message.type === "requestSave") {
        const vscode = getVsCodeApi();
        vscode.postMessage({ type: "save", json: getBuilderJson() });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [setBuilderFromJson, getBuilderJson, setError]);

  useEffect(() => {
    const vscode = getVsCodeApi();
    const savedState = vscode.getState() as PersistedState | undefined;
    if (savedState?.nodePositions) {
      setNodePositions(savedState.nodePositions);
    }
    vscode.postMessage({ type: "getEnvironment" });
  }, [setNodePositions]);

  useEffect(() => {
    const vscode = getVsCodeApi();
    vscode.setState({ nodePositions } satisfies PersistedState);
  }, [nodePositions]);

  useEffect(() => {
    if (version === 0) return;
    const timer = setTimeout(() => {
      const vscode = getVsCodeApi();
      vscode.postMessage({ type: "save", json: getBuilderJson() });
    }, 300);
    return () => clearTimeout(timer);
  }, [version, getBuilderJson]);

  return (
    <ReactFlowProvider>
      <div className="app">
        {error && (
          <div className="app__error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}
        <Editor />
        {sidePanelOpen && <SidePanel />}
        <button
          type="button"
          onClick={toggleSidePanel}
          className={`app__toggle-btn${sidePanelOpen ? " app__toggle-btn--open" : " app__toggle-btn--closed"}`}
          title={sidePanelOpen ? "Close panel" : "Open panel"}
        >
          {sidePanelOpen ? "›" : "‹"}
        </button>
      </div>
    </ReactFlowProvider>
  );
}
