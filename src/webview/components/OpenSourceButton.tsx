import type { MouseEvent, ReactNode } from "react";

import { getVsCodeApi } from "../vscode";
import "./OpenSourceButton.css";

interface OpenSourceButtonProps {
  source: string | undefined;
  kind: "chip" | "plugin";
  label?: string;
  children?: ReactNode;
  className?: string;
}

export function OpenSourceButton({ source, kind, label, children, className = "" }: OpenSourceButtonProps) {
  const title = label ?? `Open ${kind} source`;
  const openSource = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!source?.trim()) return;
    getVsCodeApi().postMessage({ type: "openSource", source, kind });
  };

  return (
    <button
      type="button"
      onClick={openSource}
      disabled={!source?.trim()}
      className={`open-source-button nodrag ${className}`.trim()}
      title={source ? `${title}: ${source}` : `No ${kind} source assigned`}
      aria-label={label ?? `Open ${kind} source`}
    >
      {children ?? "↗"}
    </button>
  );
}
