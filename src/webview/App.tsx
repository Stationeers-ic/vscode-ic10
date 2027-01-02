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
  const setChipPinAliases = useEditorStore((s) => s.setChipPinAliases);
  const setChipSourceFiles = useEditorStore((s) => s.setChipSourceFiles);
  const setPluginSourceFiles = useEditorStore((s) => s.setPluginSourceFiles);
  const getBuilderJson = useEditorStore((s) => s.getBuilderJson);
  const setNodePositions = useEditorStore((s) => s.setNodePositions);
  const sidePanelOpen = useEditorStore((s) => s.sidePanelOpen);
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const dirtyRevision = useEditorStore((s) => s.dirtyRevision);
  const nodePositions = useEditorStore((s) => s.nodePositions);
  const error = useEditorStore((s) => s.error);
  const setError = useEditorStore((s) => s.setError);

  useKeyboardShortcuts();

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === "loadEnvironment") {
        setBuilderFromJson(JSON.stringify(message.environment));
        setChipPinAliases(message.chipPinAliases ?? {});
      } else if (message.type === "chipPinAliases") {
        setChipPinAliases(message.aliases ?? {});
      } else if (message.type === "chipFiles") {
        setChipSourceFiles(message.files);
      } else if (message.type === "pluginFiles") {
        setPluginSourceFiles(message.files);
      } else if (message.type === "loadError") {
        setError(message.error);
      } else if (message.type === "saveResult") {
        setError(message.success ? null : message.error);
      } else if (message.type === "reload") {
        window.location.reload();
      } else if (message.type === "requestSave") {
        try {
          const vscode = getVsCodeApi();
          vscode.postMessage({ type: "save", json: getBuilderJson() });
        } catch (error) {
          setError(`Could not save environment: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [setBuilderFromJson, setChipPinAliases, getBuilderJson, setError, setChipSourceFiles, setPluginSourceFiles]);

  useEffect(() => {
    const vscode = getVsCodeApi();
    const savedState = vscode.getState() as PersistedState | undefined;
    if (savedState?.nodePositions) {
      setNodePositions(savedState.nodePositions);
    }
    vscode.postMessage({ type: "getEnvironment" });
    vscode.postMessage({ type: "getChipFiles" });
    vscode.postMessage({ type: "getPluginFiles" });
  }, [setNodePositions]);

  useEffect(() => {
    const vscode = getVsCodeApi();
    vscode.setState({ nodePositions } satisfies PersistedState);
  }, [nodePositions]);

  useEffect(() => {
    if (dirtyRevision === 0) return;
    const timer = setTimeout(() => {
      try {
        const vscode = getVsCodeApi();
        vscode.postMessage({ type: "save", json: getBuilderJson() });
      } catch (error) {
        setError(`Could not save environment: ${error instanceof Error ? error.message : String(error)}`);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [dirtyRevision, getBuilderJson, setError]);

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
