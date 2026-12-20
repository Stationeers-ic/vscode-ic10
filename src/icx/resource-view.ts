import * as path from "node:path";

import * as vscode from "vscode";

import { t } from "../i18n";
import { type IcxDocumentCompilation, onDidCompileIcxDocument } from "./compiler";
import { escapeHtml, renderResourceUsage, resourceUsageDocument } from "./resource-usage";

export const ICX_RESOURCE_VIEW_ID = "icx.resourceUsage";

export class IcxResourceUsageView implements vscode.WebviewViewProvider {
  private view?: vscode.WebviewView;
  private activeSourcePath?: string;
  private readonly compilations = new Map<string, IcxDocumentCompilation>();

  constructor(context: vscode.ExtensionContext) {
    this.activeSourcePath = activeIcxSourcePath(vscode.window.activeTextEditor?.document);
    context.subscriptions.push(
      onDidCompileIcxDocument((compilation) => {
        this.compilations.set(compilation.sourcePath, compilation);
        if (compilation.sourcePath === this.activeSourcePath) this.render();
      }),
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        this.activeSourcePath = activeIcxSourcePath(editor?.document);
        this.render();
      }),
    );
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: false };
    view.onDidDispose(() => {
      if (this.view === view) this.view = undefined;
    });
    this.render();
  }

  private render(): void {
    if (!this.view) return;
    const sourcePath = this.activeSourcePath;
    const compilation = sourcePath ? this.compilations.get(sourcePath) : undefined;
    let body: string;
    if (!compilation) {
      body = `<p class="message">${escapeHtml(t("resourceEmpty"))}</p>`;
    } else if (compilation.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
      body = `<p class="message">${escapeHtml(t("compileFailed"))}</p>`;
    } else if (compilation.outputs.length === 0) {
      body = `<p class="message">${escapeHtml(t("resourceNoOutputs"))}</p>`;
    } else {
      body = `<div class="source">${escapeHtml(path.basename(compilation.sourcePath))}</div>`;
      body += renderResourceUsage(compilation.outputs, {
        lines: t("resourceLines"),
        registers: t("registers"),
        stack: t("stack"),
        free: (count) => t("resourceFree", { count }),
      });
    }
    this.view.webview.html = resourceUsageDocument(body);
  }
}

function activeIcxSourcePath(document?: Pick<vscode.TextDocument, "languageId" | "uri">): string | undefined {
  return document?.languageId === "icx" && document.uri.scheme === "file" ? document.uri.fsPath : undefined;
}
