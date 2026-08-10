import type { IC10Environment } from "./types";

interface VsCodeApi {
  postMessage(msg: unknown): void;
  getState(): IC10Environment | undefined;
  setState(state: IC10Environment): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let api: VsCodeApi | null = null;

export function getVsCodeApi(): VsCodeApi {
  if (!api) {
    console.log("[VSCode] Acquiring VS Code API");
    api = acquireVsCodeApi();
    console.log("[VSCode] VS Code API acquired");
  }
  return api;
}
