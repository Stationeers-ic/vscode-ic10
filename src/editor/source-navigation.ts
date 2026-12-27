import * as fs from "node:fs";
import * as path from "node:path";

export type SourceKind = "chip" | "plugin";

export function resolveSourcePath(
  environmentPath: string,
  source: string,
  kind: SourceKind,
  fileExists: (filePath: string) => boolean = fs.existsSync,
): string {
  const filePath = path.resolve(path.dirname(environmentPath), source);
  if (kind !== "chip" || ![".ic", ".ic10"].includes(path.extname(filePath).toLowerCase())) return filePath;

  const icxPath = filePath.slice(0, -path.extname(filePath).length) + ".icx";
  return fileExists(icxPath) ? icxPath : filePath;
}
