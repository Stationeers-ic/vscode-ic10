import type { GeneratedOutput, ResourceUsage } from "@stationeers-ic/icx";

export type ResourceColor = "safe" | "warning" | "danger" | "critical";

export interface ResourceUsageLabels {
  lines: string;
  registers: string;
  stack: string;
  free: (count: number) => string;
}

export function resourceColor(usage: ResourceUsage): ResourceColor {
  const remainingPercent = usage.limit > 0 ? (usage.remaining / usage.limit) * 100 : 0;
  if (remainingPercent >= 50) return "safe";
  if (remainingPercent >= 25) return "warning";
  if (remainingPercent > 1) return "danger";
  return "critical";
}

export function renderResourceUsage(outputs: GeneratedOutput[], labels: ResourceUsageLabels): string {
  return outputs
    .map(
      (output) => `<section class="housing">
  <h2>${escapeHtml(output.name)}</h2>
  ${renderMetric("IC10", labels.lines, output.memUsage.lines, labels)}
  ${renderMetric("Registers", labels.registers, output.memUsage.registers, labels)}
  ${renderMetric("Stack", labels.stack, output.memUsage.stack, labels)}
</section>`,
    )
    .join("\n");
}

export function resourceUsageDocument(body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    :root { color-scheme: light dark; }
    body {
      padding: 8px 12px 16px;
      color: var(--vscode-sideBar-foreground);
      background: var(--vscode-sideBar-background);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
    }
    .source { margin: 0 0 12px; opacity: 0.75; }
    .housing { margin: 0 0 18px; }
    .housing h2 { margin: 0 0 10px; font-size: 1.05em; font-weight: 600; }
    .metric { margin: 0 0 10px; }
    .metric__header { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
    .metric__value { font-variant-numeric: tabular-nums; opacity: 0.85; }
    .usage-bar {
      height: 4px;
      overflow: hidden;
      border-radius: 2px;
      background: var(--vscode-input-background);
    }
    .usage-bar__fill { height: 100%; border-radius: 2px; }
    .usage-bar__fill--safe { background: #22c55e; }
    .usage-bar__fill--warning { background: #eab308; }
    .usage-bar__fill--danger { background: #ef4444; }
    .usage-bar__fill--critical { background: #7f1d1d; }
    .metric__remaining { margin-top: 3px; font-size: 0.9em; opacity: 0.65; }
    .message { margin: 8px 0; line-height: 1.45; opacity: 0.8; }
  </style>
</head>
<body>${body}</body>
</html>`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderMetric(id: string, label: string, usage: ResourceUsage, labels: ResourceUsageLabels): string {
  const usedPercent = usage.limit > 0 ? Math.min(100, Math.max(0, (usage.used / usage.limit) * 100)) : 0;
  const color = resourceColor(usage);
  const valueText = `${usage.used} / ${usage.limit}, ${labels.free(usage.remaining)}`;
  return `<div class="metric">
    <div class="metric__header"><span>${escapeHtml(label)}</span><span class="metric__value">${usage.used} / ${usage.limit}</span></div>
    <div class="usage-bar" role="progressbar" aria-label="${escapeHtml(id)}" aria-valuemin="0" aria-valuemax="${usage.limit}" aria-valuenow="${Math.min(usage.used, usage.limit)}" aria-valuetext="${escapeHtml(valueText)}">
      <div class="usage-bar__fill usage-bar__fill--${color}" style="width: ${formatPercent(usedPercent)}%"></div>
    </div>
    <div class="metric__remaining">${escapeHtml(labels.free(usage.remaining))}</div>
  </div>`;
}

function formatPercent(value: number): string {
  return String(Number(value.toFixed(2)));
}
