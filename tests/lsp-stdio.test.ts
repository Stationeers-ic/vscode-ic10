import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import * as path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const SERVER_BUNDLE = path.join(ROOT, "out", "lsp", "server.js");

interface PublishDiagnosticsParams {
  uri: string;
  version?: number;
  diagnostics: Array<{ range: { start: { line: number; character: number } }; message: string }>;
}

class RpcClient {
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (value: any) => void; reject: (err: Error) => void; timer: Timer }>();
  private readonly inbox: Array<{ method: string; params: any }> = [];
  private readonly waiters: Array<{
    method: string;
    predicate: (params: any) => boolean;
    resolve: (params: any) => void;
    timer: Timer;
  }> = [];

  stderrText = "";

  constructor(readonly child: ChildProcessWithoutNullStreams) {
    child.stdout.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.readMessages();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      this.stderrText += chunk.toString();
    });
  }

  request(method: string, params: unknown, timeoutMs = 10_000): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Request ${method} timed out. stderr: ${this.stderrText.slice(-2000)}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.send({ jsonrpc: "2.0", id, method, params });
    });
  }

  notify(method: string, params?: unknown): void {
    this.send({ jsonrpc: "2.0", method, ...(params !== undefined ? { params } : {}) });
  }

  waitForNotification(
    method: string,
    predicate: (params: any) => boolean = () => true,
    timeoutMs = 10_000,
  ): Promise<any> {
    const existingIndex = this.inbox.findIndex((m) => m.method === method && predicate(m.params));
    if (existingIndex >= 0) {
      const [match] = this.inbox.splice(existingIndex, 1);
      return Promise.resolve(match.params);
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(entry);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error(`Notification ${method} timed out. stderr: ${this.stderrText.slice(-2000)}`));
      }, timeoutMs);
      const entry = { method, predicate, resolve, timer };
      this.waiters.push(entry);
    });
  }

  drainNotifications(method: string): void {
    for (let i = this.inbox.length - 1; i >= 0; i--) {
      if (this.inbox[i].method === method) this.inbox.splice(i, 1);
    }
  }

  inboxNotifications(method: string): any[] {
    return this.inbox.filter((m) => m.method === method).map((m) => m.params);
  }

  private send(message: unknown): void {
    const body = Buffer.from(JSON.stringify(message));
    this.child.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
    this.child.stdin.write(body);
  }

  private readMessages(): void {
    while (true) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd < 0) return;
      const header = this.buffer.slice(0, headerEnd).toString();
      const match = header.match(/Content-Length:\s*(\d+)/i);
      if (!match) {
        this.buffer = this.buffer.slice(headerEnd + 4);
        continue;
      }
      const length = Number(match[1]);
      if (this.buffer.length < headerEnd + 4 + length) return;
      const body = this.buffer.slice(headerEnd + 4, headerEnd + 4 + length).toString("utf-8");
      this.buffer = this.buffer.slice(headerEnd + 4 + length);

      const message = JSON.parse(body);
      if (message.id !== undefined && this.pending.has(message.id)) {
        const entry = this.pending.get(message.id)!;
        this.pending.delete(message.id);
        clearTimeout(entry.timer);
        if (message.error) {
          entry.reject(new Error(`LSP error for ${message.id}: ${JSON.stringify(message.error)}`));
        } else {
          entry.resolve(message.result);
        }
      } else if (message.method) {
        let delivered = false;
        for (let i = 0; i < this.waiters.length; i++) {
          const w = this.waiters[i];
          if (w.method === message.method && w.predicate(message.params)) {
            this.waiters.splice(i, 1);
            clearTimeout(w.timer);
            w.resolve(message.params);
            delivered = true;
            break;
          }
        }
        if (!delivered) this.inbox.push({ method: message.method, params: message.params });
      }
    }
  }
}

describe("IC10 LSP stdio integration", () => {
  let child: ChildProcessWithoutNullStreams;
  let client: RpcClient;
  const uri = "file:///tmp/ic10-lsp-stdio-fixture.ic10";

  beforeAll(async () => {
    const build = Bun.spawn(["bun", "tools/bundle.ts"], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    const buildCode = await build.exited;
    if (buildCode !== 0) {
      throw new Error(`Bundle failed (${buildCode}): ${await new Response(build.stderr).text()}`);
    }

    child = spawn(process.execPath, [SERVER_BUNDLE, "--stdio"], {
      cwd: ROOT,
      stdio: ["pipe", "pipe", "pipe"],
    });
    client = new RpcClient(child);

    const initResult = await client.request("initialize", {
      processId: process.pid,
      locale: "en",
      rootUri: null,
      capabilities: { textDocument: { publishDiagnostics: { relatedInformation: true } } },
      initializationOptions: { linting: { enabled: true, severity: "error" }, locale: "en" },
    });
    expect(initResult.capabilities.renameProvider).toEqual({ prepareProvider: true });
    expect(initResult.capabilities.documentSymbolProvider).toBe(true);
    client.notify("initialized", {});
  }, 30_000);

  afterAll(async () => {
    if (!child) return;
    try {
      client.notify("exit");
    } catch {
      // Already closed.
    }
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await Promise.race([exited, Bun.sleep(2000)]);
    if (child.exitCode === null) child.kill("SIGKILL");
  });

  test("publishes versioned diagnostics on the real 0-based error line, not line 0 with repeated text", async () => {
    const text = ["        BadProp:", "alias Valve d0", "l r0 d0 BadProp", "loop:", "j loop"].join("\n");
    client.notify("textDocument/didOpen", {
      textDocument: { uri, languageId: "ic10", version: 1, text },
    });

    const published = (await client.waitForNotification(
      "textDocument/publishDiagnostics",
      (p: PublishDiagnosticsParams) => p.uri === uri && p.version === 1,
    )) as PublishDiagnosticsParams;

    expect(published.version).toBe(1);
    expect(published.diagnostics.length).toBeGreaterThan(0);
    expect(published.diagnostics.some((d) => d.range.start.line === 2)).toBe(true);
    expect(published.diagnostics.some((d) => d.range.start.line === 0)).toBe(false);
    expect(published.diagnostics.some((d) => d.message.includes("[IC10 line 2]"))).toBe(true);
  }, 20_000);

  test("rapid edits only leave latest-version diagnostics", async () => {
    client.drainNotifications("textDocument/publishDiagnostics");

    client.notify("textDocument/didChange", {
      textDocument: { uri, version: 2 },
      contentChanges: [{ text: "l r0 d0 BadProp\nmove\n" }],
    });
    client.notify("textDocument/didChange", {
      textDocument: { uri, version: 3 },
      contentChanges: [{ text: "move r0 r1\nyield\n" }],
    });

    const published = (await client.waitForNotification(
      "textDocument/publishDiagnostics",
      (p: PublishDiagnosticsParams) => p.uri === uri && p.version === 3 && p.diagnostics.length === 0,
    )) as PublishDiagnosticsParams;
    expect(published.diagnostics).toEqual([]);

    await Bun.sleep(450);
    const allForUri = client
      .inboxNotifications("textDocument/publishDiagnostics")
      .filter((p: PublishDiagnosticsParams) => p.uri === uri) as PublishDiagnosticsParams[];
    for (const p of allForUri) {
      expect(p.version ?? 3).toBe(3);
      expect(p.diagnostics).toEqual([]);
    }
  }, 20_000);

  test("linting toggle disables diagnostics immediately and re-enables validation", async () => {
    client.drainNotifications("textDocument/publishDiagnostics");
    client.notify("textDocument/didChange", {
      textDocument: { uri, version: 4 },
      contentChanges: [{ text: "l r0 d0 BadProp\n" }],
    });
    await client.waitForNotification(
      "textDocument/publishDiagnostics",
      (p: PublishDiagnosticsParams) => p.uri === uri && p.version === 4 && p.diagnostics.length > 0,
    );

    client.drainNotifications("textDocument/publishDiagnostics");
    client.notify("workspace/didChangeConfiguration", {
      settings: { ic10: { linting: { enabled: false } } },
    });
    const cleared = (await client.waitForNotification(
      "textDocument/publishDiagnostics",
      (p: PublishDiagnosticsParams) => p.uri === uri && p.diagnostics.length === 0,
    )) as PublishDiagnosticsParams;
    expect(cleared.diagnostics).toEqual([]);

    client.drainNotifications("textDocument/publishDiagnostics");
    client.notify("textDocument/didChange", {
      textDocument: { uri, version: 5 },
      contentChanges: [{ text: "s LED Color 0 0 1\n" }],
    });
    await Bun.sleep(500);
    const whileOff = client
      .inboxNotifications("textDocument/publishDiagnostics")
      .filter((p: PublishDiagnosticsParams) => p.uri === uri) as PublishDiagnosticsParams[];
    expect(whileOff.every((p) => p.diagnostics.length === 0)).toBe(true);

    client.notify("workspace/didChangeConfiguration", {
      settings: { ic10: { linting: { enabled: true, severity: "error" } } },
    });
    const restored = (await client.waitForNotification(
      "textDocument/publishDiagnostics",
      (p: PublishDiagnosticsParams) => p.uri === uri && p.diagnostics.length > 0,
    )) as PublishDiagnosticsParams;
    expect(restored.diagnostics.length).toBeGreaterThan(0);
  }, 20_000);

  test("serves symbols, completion, prepareRename, rename, semantic tokens and clean close", async () => {
    const text = ["alias Valve d0", "loop:", "l ", "s Valve On r0", "j loop"].join("\n");
    client.drainNotifications("textDocument/publishDiagnostics");
    client.notify("textDocument/didChange", {
      textDocument: { uri, version: 6 },
      contentChanges: [{ text }],
    });

    const symbols = await client.request("textDocument/documentSymbol", { textDocument: { uri } });
    expect(Array.isArray(symbols)).toBe(true);
    expect(symbols.some((s: any) => s.name.startsWith("Valve"))).toBe(true);
    expect(symbols.some((s: any) => s.name === "loop:")).toBe(true);
    for (const s of symbols) {
      expect(s.selectionRange.start.line).toBeGreaterThanOrEqual(s.range.start.line);
      expect(s.selectionRange.end.line).toBeLessThanOrEqual(s.range.end.line);
    }

    const completion = await client.request("textDocument/completion", {
      textDocument: { uri },
      position: { line: 2, character: 2 },
    });
    const completionItems = Array.isArray(completion) ? completion : completion?.items;
    expect(Array.isArray(completionItems)).toBe(true);
    expect(completionItems.some((item: any) => item.label === "r0")).toBe(true);

    const prepared = await client.request("textDocument/prepareRename", {
      textDocument: { uri },
      position: { line: 3, character: 4 },
    });
    expect(prepared.placeholder).toBe("Valve");
    expect(prepared.range.start.line).toBe(3);

    const edit = await client.request("textDocument/rename", {
      textDocument: { uri },
      position: { line: 3, character: 4 },
      newName: "Pump",
    });
    const textEdits = edit?.changes?.[uri];
    expect(Array.isArray(textEdits)).toBe(true);
    expect(textEdits.length).toBeGreaterThanOrEqual(2);
    expect(textEdits.every((e: any) => e.newText === "Pump")).toBe(true);

    const tokens = await client.request("textDocument/semanticTokens/full", { textDocument: { uri } });
    expect(Array.isArray(tokens.data)).toBe(true);
    expect(tokens.data.length).toBeGreaterThan(0);

    client.notify("textDocument/didClose", { textDocument: { uri } });
    await Bun.sleep(200);
    expect(child.exitCode).toBeNull();
  }, 20_000);
});
