import { useCallback, useEffect } from "react";
import { useEditorStore } from "../store";

export function useKeyboardShortcuts() {
  const toggleSidePanel = useEditorStore((s) => s.toggleSidePanel);
  const selectedNodeId = useEditorStore((s) => s.selectedNodeId);
  const _removeChip = useEditorStore((s) => s.removeChip);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);
  const setSelectedNode = useEditorStore((s) => s.setSelectedNode);
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);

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

      // Delete/Backspace - Delete a network selected in the Networks tab.
      // Graph nodes and edges are deleted atomically through React Flow's onBeforeDelete.
      if ((event.key === "Delete" || event.key === "Backspace") && selectedNodeId?.startsWith("network-")) {
        event.preventDefault();
        const networkId = selectedNodeId.replace("network-", "");
        removeNetwork(networkId);
        setSelectedNode(null);
        return;
      }

      // Escape - Deselect
      if (event.key === "Escape") {
        setSelectedNode(null);
        return;
      }

      // Ctrl+S, Ctrl+Z and Redo are handled by VS Code's document commands.

      // Arrow keys - Navigate between devices
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        const devices = Array.from(builder.Devices.values());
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
    [toggleSidePanel, selectedNodeId, removeNetwork, setSelectedNode, builder],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);
}
