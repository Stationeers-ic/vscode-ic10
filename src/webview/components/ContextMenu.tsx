import { useEffect } from "react";
import "./ContextMenu.css";

export interface ContextMenuItem {
  x: number;
  y: number;
  type: "node" | "edge";
}

interface ContextMenuProps extends ContextMenuItem {
  onSelect: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function ContextMenu({ x, y, type, onSelect, onDelete, onClose }: ContextMenuProps) {
  useEffect(() => {
    const handleClick = () => onClose();
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, [onClose]);

  const selectLabel = type === "node" ? "Edit Properties" : "Edit Network";
  const deleteLabel = type === "node" ? "Delete Device" : "Disconnect";

  return (
    <div className="context-menu" style={{ left: x, top: y }}>
      <button type="button" className="context-menu__item" onClick={onSelect}>
        {selectLabel}
      </button>
      <button type="button" className="context-menu__item context-menu__item--danger" onClick={onDelete}>
        {deleteLabel}
      </button>
    </div>
  );
}
