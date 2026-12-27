const forbiddenCapabilities: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\brequire\s*\(/, label: "module loading" },
  { pattern: /\bimport\s*\(/, label: "dynamic imports" },
  { pattern: /\bprocess\b/, label: "process access" },
  { pattern: /\bBuffer\b/, label: "binary Node.js access" },
  { pattern: /\bfetch\s*\(/, label: "network access" },
  { pattern: /\b(?:XMLHttpRequest|WebSocket|EventSource|importScripts)\b/, label: "network access" },
  { pattern: /\b(?:Deno|Bun)\b/, label: "host runtime access" },
  { pattern: /\b(?:Worker|SharedArrayBuffer|Atomics)\b/, label: "worker or shared-memory access" },
  { pattern: /\b(?:eval|Function)\s*\(/, label: "dynamic code execution" },
  { pattern: /\bWebAssembly\b/, label: "WebAssembly execution" },
  { pattern: /\b(?:setTimeout|setInterval|setImmediate)\s*\(/, label: "host timers" },
  { pattern: /\b(?:child_process|fs\/promises|node:|npm:|https?:\/\/)/, label: "external resources" },
];

export function assertSafeDevicePluginSource(source: string, label = "plugin"): void {
  if (Buffer.byteLength(source, "utf8") > 128 * 1024) {
    throw new Error(`${label}: source exceeds the 128 KiB limit`);
  }
  const withoutMetadata = source.replace(/\/\*\s*ic10-plugin\s*\r?\n[\s\S]*?\r?\n\s*\*\//, "");
  for (const capability of forbiddenCapabilities) {
    if (capability.pattern.test(withoutMetadata)) {
      throw new Error(`${label}: forbidden ${capability.label}`);
    }
  }
}
