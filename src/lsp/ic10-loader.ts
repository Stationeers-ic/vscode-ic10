// IC10 Loader - communicates with the ESM analyzer script
import { type ChildProcess, spawn } from "node:child_process";
import * as path from "node:path";

interface AnalyzeResult {
  aliases: Record<string, string>;
  labels: Record<string, number>;
  defines: Record<string, string>;
  errors: Array<{ line: number; message: string; severity: string }>;
}

class IC10Loader {
  private process: ChildProcess | null = null;
  private ready = false;
  private pendingResolve: ((result: AnalyzeResult) => void) | null = null;
  private buffer = "";

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      const scriptPath = path.join(__dirname, "..", "..", "ic10-analyzer.mjs");
      this.process = spawn("node", ["--experimental-vm-modules", scriptPath]);

      this.process.stdout?.on("data", (data: Buffer) => {
        const output = data.toString();
        this.buffer += output;

        if (output.includes("READY")) {
          this.ready = true;
          resolve();
        }

        // Check for JSON result
        const lines = this.buffer.split("\n");
        for (const line of lines) {
          try {
            const result = JSON.parse(line) as AnalyzeResult;
            if (this.pendingResolve) {
              this.pendingResolve(result);
              this.pendingResolve = null;
            }
          } catch {
            // Not JSON, continue
          }
        }
      });

      this.process.stderr?.on("data", (data: Buffer) => {
        console.error("IC10 Analyzer error:", data.toString());
      });

      this.process.on("error", (err) => {
        reject(err);
      });

      this.process.on("exit", () => {
        this.ready = false;
      });

      // Timeout
      setTimeout(() => {
        if (!this.ready) {
          reject(new Error("Timeout waiting for IC10 Analyzer to start"));
        }
      }, 10000);
    });
  }

  async analyze(code: string): Promise<AnalyzeResult> {
    if (!this.process || !this.ready) {
      throw new Error("IC10 Analyzer not started");
    }

    return new Promise((resolve, reject) => {
      this.pendingResolve = resolve;

      // Send code
      this.process?.stdin?.write("---START---\n");
      const lines = code.split("\n");
      for (const line of lines) {
        this.process?.stdin?.write(`${line}\n`);
      }
      this.process?.stdin?.write("---END---\n");

      // Timeout
      setTimeout(() => {
        if (this.pendingResolve) {
          this.pendingResolve = null;
          reject(new Error("Timeout analyzing code"));
        }
      }, 5000);
    });
  }

  stop(): void {
    if (this.process) {
      this.process.kill();
      this.process = null;
      this.ready = false;
    }
  }
}

// Singleton instance
let instance: IC10Loader | null = null;

export async function getIC10Loader(): Promise<IC10Loader> {
  if (!instance) {
    instance = new IC10Loader();
    await instance.start();
  }
  return instance;
}

export function stopIC10Loader(): void {
  if (instance) {
    instance.stop();
    instance = null;
  }
}

export type { AnalyzeResult };
