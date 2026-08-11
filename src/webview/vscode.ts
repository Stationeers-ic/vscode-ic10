import type { PersistedState } from "./types";

interface VsCodeApi {
  postMessage(msg: unknown): void;
  getState(): PersistedState | undefined;
  setState(state: PersistedState): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let api: VsCodeApi | null = null;

const isDevMode = typeof acquireVsCodeApi !== "function";

const devApi: VsCodeApi = {
  postMessage(msg) {
    console.log("[dev:postMessage]", msg);
  },
  getState() {
    return undefined;
  },
  setState(_state) {},
};

export function getVsCodeApi(): VsCodeApi {
  if (!api) {
    if (isDevMode) {
      console.log("[dev] VS Code API unavailable, using mock");
      api = devApi;
    } else {
      api = acquireVsCodeApi();
    }
  }
  return api;
}
