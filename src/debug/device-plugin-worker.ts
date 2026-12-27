export function runDevicePluginWorker() {
  const { parentPort, workerData } = require("node:worker_threads");
  const vm = require("node:vm");
  if (!parentPort) throw new Error("Device plugin worker requires a parent port");

  const contexts = new Map<number, any>();
  let itemHashes: Record<string, number> = {};

  const literal = (value: any): string => {
    if (value === undefined) return "void 0";
    if (typeof value === "number") {
      if (Number.isNaN(value)) return "NaN";
      if (value === Number.POSITIVE_INFINITY) return "Infinity";
      if (value === Number.NEGATIVE_INFINITY) return "-Infinity";
      return JSON.stringify(value);
    }
    if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(literal).join(",")}]`;
    if (typeof value === "object") {
      return `{${Object.entries(value)
        .map(([key, entry]) => `${JSON.stringify(key)}:${literal(entry)}`)
        .join(",")}}`;
    }
    throw new Error("Unsupported device snapshot value");
  };

  const respond = (requestId: number, result?: any, error?: unknown) => {
    parentPort.postMessage({
      requestId,
      ok: error === undefined,
      result,
      error:
        error === undefined
          ? undefined
          : typeof error === "object" && error && "message" in error
            ? String(error.message)
            : String(error),
    });
  };

  parentPort.on("message", async (message: any) => {
    const { requestId, type, payload } = message;
    try {
      if (type === "load") {
        if (payload.reset) contexts.clear();
        itemHashes = payload.itemHashes;
        for (const binding of payload.bindings) {
          const context = vm.createContext(Object.create(null), {
            codeGeneration: { strings: false, wasm: false },
          });
          vm.runInContext("globalThis.module={exports:{}};globalThis.exports=module.exports;", context, {
            timeout: 200,
          });
          vm.runInContext(
            `Object.defineProperty(globalThis,"__ic10Facade",{value:(${workerData.facadeSource}),writable:false,configurable:false});`,
            context,
            { timeout: 200 },
          );
          new vm.Script(binding.source, { filename: binding.path }).runInContext(context, { timeout: 200 });
          vm.runInContext(
            'if(typeof module.exports!=="function")throw new Error("Plugin must export a factory");globalThis.__instance=module.exports();if(!__instance||typeof __instance.tick!=="function")throw new Error("Plugin factory must return a tick object");',
            context,
            { timeout: 200 },
          );
          contexts.set(binding.bindingId, context);
        }
        respond(requestId, { count: contexts.size });
        return;
      }

      if (type === "tick") {
        const context = contexts.get(payload.bindingId);
        if (!context) throw new Error("Plugin instance is not loaded");
        const pending = vm.runInContext(
          `globalThis.__ic10Commands=[];globalThis.__ic10Context=__ic10Facade(${literal(payload.device)},__ic10Commands,${literal(itemHashes)},${literal(payload.now)},${literal(payload.deltaMs)},${literal(payload.tick)});Promise.resolve(__instance.tick(__ic10Context));`,
          context,
          { timeout: 500 },
        );
        await pending;
        const commands = vm.runInContext("__ic10Commands", context);
        if (!Array.isArray(commands) || commands.length > 1000) throw new Error("Invalid plugin command list");
        respond(requestId, commands);
        return;
      }

      if (type === "dispose") {
        for (const context of contexts.values()) {
          const pending = vm.runInContext(
            "globalThis.__instance.dispose?Promise.resolve(__instance.dispose()):Promise.resolve();",
            context,
            { timeout: 200 },
          );
          await pending;
        }
        contexts.clear();
        respond(requestId, { disposed: true });
        return;
      }

      throw new Error(`Unknown worker request ${String(type)}`);
    } catch (error) {
      try {
        respond(requestId, undefined, error);
      } catch (responseError) {
        parentPort.postMessage({
          requestId,
          ok: false,
          error: responseError instanceof Error ? responseError.message : String(responseError),
        });
      }
    }
  });
}
