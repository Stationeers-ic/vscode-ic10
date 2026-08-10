import { useEffect } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Editor } from "./components/Editor";
import { SidePanel } from "./components/SidePanel";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useEditorStore } from "./store";
import { getVsCodeApi } from "./vscode";

export function App() {
  const setEnvironment = useEditorStore((s) => s.setEnvironment);
  const setDeviceCatalog = useEditorStore((s) => s.setDeviceCatalog);
  const sidePanelOpen = useEditorStore((s) => s.sidePanelOpen);
  const environment = useEditorStore((s) => s.environment);

  // Register keyboard shortcuts
  useKeyboardShortcuts();

  // Listen for messages from extension host
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data;
      switch (message.type) {
        case "loadEnvironment":
          setEnvironment(message.environment);
          break;
        case "loadDeviceCatalog":
          setDeviceCatalog(message.devices);
          break;
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [setEnvironment, setDeviceCatalog]);

  // Load initial state from VS Code
  useEffect(() => {
    const vscode = getVsCodeApi();
    const savedState = vscode.getState();
    if (savedState) {
      setEnvironment(savedState);
    } else {
      // Request environment from extension
      vscode.postMessage({ type: "getEnvironment" });
    }
    // Request device catalog
    vscode.postMessage({ type: "getDeviceCatalog" });
  }, [setEnvironment, setDeviceCatalog]);

  // Save state on changes
  useEffect(() => {
    const vscode = getVsCodeApi();
    vscode.setState(environment);
  }, [environment]);

  // Handle save command
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data.type === "save") {
        const vscode = getVsCodeApi();
        vscode.postMessage({ type: "save", environment });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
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
      </div>
    </ReactFlowProvider>
  );
}
