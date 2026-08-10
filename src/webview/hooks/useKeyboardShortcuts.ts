import { useCallback, useEffect } from "react";
import { useEditorStore } from "../store";
import { getVsCodeApi } from "../vscode";

export function useKeyboardShortcuts() {
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const removeDevice = useEditorStore((s) => s.removeDevice);
  const _removeChip = useEditorStore((s) => s.removeChip);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const environment = useEditorStore((s) => s.environment);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const isInputFocused =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable;

      // Don't handle shortcuts when typing in inputs
      if (isInputFocused) {
        // Only handle Escape in inputs
        if (event.key === "Escape") {
          (target as HTMLElement).blur();
          event.preventDefault();
        }
        return;
      }

      // Space - Toggle side panel
      if (event.key === " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        toggleSidePanel();
        return;
      }

      // Delete/Backspace - Delete selected element
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedNodeId) {
          event.preventDefault();

          if (selectedNodeId.startsWith("device-")) {
            const deviceId = Number.parseInt(selectedNodeId.replace("device-", ""), 10);
            if (!Number.isNaN(deviceId)) {
              removeDevice(deviceId);
              setSelectedNode(null);
            }
          } else if (selectedNodeId.startsWith("network-")) {
            const networkId = selectedNodeId.replace("network-", "");
            removeNetwork(networkId);
            setSelectedNode(null);
          }
        }
        return;
      }

      // Escape - Deselect
      if (event.key === "Escape") {
        setSelectedNode(null);
        return;
      }

      // Ctrl+S - Save (send to VS Code)
      if ((event.ctrlKey || event.metaKey) && event.key === "s") {
        event.preventDefault();
        const env = useEditorStore.getState().environment;
        const vscode = getVsCodeApi();
        vscode.postMessage({ type: "save", environment: env });
        return;
      }

      // Ctrl+Z - Undo (placeholder, would need undo stack)
      if ((event.ctrlKey || event.metaKey) && event.key === "z" && !event.shiftKey) {
        // Undo not implemented yet
        return;
      }

      // Ctrl+Shift+Z or Ctrl+Y - Redo (placeholder)
      if (
        ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === "z") ||
        ((event.ctrlKey || event.metaKey) && event.key === "y")
      ) {
        // Redo not implemented yet
        return;
      }

      // Arrow keys - Navigate between devices
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        const devices = environment.devices;
        if (devices.length === 0) return;

        if (!selectedNodeId) {
          // Select first device
          setSelectedNode(`device-${devices[0].id}`);
          return;
        }

        if (!selectedNodeId.startsWith("device-")) return;

        const currentId = Number.parseInt(selectedNodeId.replace("device-", ""), 10);
        const currentIndex = devices.findIndex((d) => d.id === currentId);
        if (currentIndex === -1) return;

        let nextIndex: number;
        switch (event.key) {
          case "ArrowRight":
          case "ArrowDown":
            nextIndex = (currentIndex + 1) % devices.length;
            break;
          case "ArrowLeft":
          case "ArrowUp":
            nextIndex = (currentIndex - 1 + devices.length) % devices.length;
            break;
          default:
            return;
        }

        setSelectedNode(`device-${devices[nextIndex].id}`);
      }
    },
    [toggleSidePanel, selectedNodeId, removeDevice, removeNetwork, setSelectedNode, environment],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);
}
