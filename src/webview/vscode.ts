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
    api = acquireVsCodeApi();
  }
  return api;
}
