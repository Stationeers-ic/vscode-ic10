// Shared styles for IC10 webview components - eliminates inline style duplication
import type { CSSProperties } from "react";

// ==================== Panel Styles ====================

export const panelContainer: CSSProperties = {
  height: "100%",
  borderLeft: "1px solid var(--vscode-widget-border)",
  backgroundColor: "var(--vscode-editorWidget-background)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
};

export const panelHeader: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "8px 12px",
  borderBottom: "1px solid var(--vscode-widget-border)",
};

// ==================== Button Styles ====================

export const iconButton: CSSProperties = {
  background: "none",
  border: "none",
  color: "var(--vscode-foreground)",
  cursor: "pointer",
  padding: "4px",
  fontSize: "14px",
};

export const addButton: CSSProperties = {
  padding: "4px 8px",
  backgroundColor: "var(--vscode-button-background)",
  color: "var(--vscode-button-foreground)",
  border: "none",
  borderRadius: "2px",
  cursor: "pointer",
  fontSize: "12px",
};

export const deleteButton: CSSProperties = {
  background: "none",
  border: "none",
  color: "var(--vscode-errorForeground)",
  cursor: "pointer",
  padding: "2px 6px",
  fontSize: "12px",
  opacity: 0.6,
};

export const dangerButton: CSSProperties = {
  padding: "8px",
  backgroundColor: "var(--vscode-errorForeground)",
  color: "var(--vscode-editor-background)",
  border: "none",
  borderRadius: "2px",
  cursor: "pointer",
  fontSize: "12px",
  fontWeight: 600,
};

// ==================== Input Styles ====================

export const textInput: CSSProperties = {
  width: "100%",
  padding: "6px 8px",
  backgroundColor: "var(--vscode-input-background)",
  color: "var(--vscode-input-foreground)",
  border: "1px solid var(--vscode-input-border)",
  borderRadius: "2px",
  fontSize: "12px",
};

export const selectInput: CSSProperties = {
  width: "100%",
  padding: "4px 8px",
  backgroundColor: "var(--vscode-input-background)",
  color: "var(--vscode-input-foreground)",
  border: "1px solid var(--vscode-input-border)",
  borderRadius: "2px",
  fontSize: "11px",
};

// ==================== Tab Styles ====================

export const tabBar: CSSProperties = {
  display: "flex",
  borderBottom: "1px solid var(--vscode-widget-border)",
};

export const tabButton: CSSProperties = {
  flex: 1,
  padding: "8px",
  background: "transparent",
  border: "none",
  borderBottom: "2px solid transparent",
  color: "var(--vscode-foreground)",
  cursor: "pointer",
  fontSize: "12px",
  fontWeight: 400,
};

export const tabButtonActive: CSSProperties = {
  ...tabButton,
  background: "var(--vscode-tab-activeBackground)",
  borderBottom: "2px solid var(--vscode-focusBorder)",
  color: "var(--vscode-tab-activeForeground)",
  fontWeight: 600,
};

// ==================== List Item Styles ====================

export const listItem: CSSProperties = {
  display: "block",
  width: "100%",
  padding: "8px",
  border: "1px solid var(--vscode-widget-border)",
  borderRadius: "4px",
  backgroundColor: "var(--vscode-editor-background)",
  cursor: "pointer",
  transition: "background-color 0.15s",
  textAlign: "left",
  color: "var(--vscode-foreground)",
  fontSize: "inherit",
};

export const listItemSelected: CSSProperties = {
  ...listItem,
  border: "1px solid var(--vscode-focusBorder)",
  backgroundColor: "var(--vscode-list-activeSelectionBackground)",
};

// ==================== Card Styles ====================

export const card: CSSProperties = {
  padding: "8px",
  border: "1px solid var(--vscode-widget-border)",
  borderRadius: "4px",
  backgroundColor: "var(--vscode-editor-background)",
};

// ==================== Text Styles ====================

export const label: CSSProperties = {
  fontSize: "11px",
  color: "var(--vscode-descriptionForeground)",
};

export const sectionTitle: CSSProperties = {
  fontWeight: 600,
};

export const emptyState: CSSProperties = {
  color: "var(--vscode-descriptionForeground)",
  fontSize: "12px",
  textAlign: "center",
  padding: "20px",
};

// ==================== Badge Styles ====================

export const badge: CSSProperties = {
  fontSize: "9px",
  padding: "1px 4px",
  backgroundColor: "var(--vscode-terminal-ansiGreen)",
  color: "#fff",
  borderRadius: "2px",
};

// ==================== Section Header ====================

export const sectionHeader: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "12px",
};

// ==================== Flex Layouts ====================

export const flexColumn: CSSProperties = {
  display: "flex",
  flexDirection: "column",
};

export const flexColumnGap: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

export const flexColumnGapSmall: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
};
