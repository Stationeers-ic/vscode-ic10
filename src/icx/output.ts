import * as path from "node:path";

export function getIcxOutputPath(sourcePath: string, outputFileName: string): string {
  return path.join(path.dirname(sourcePath), outputFileName);
}

export function getIcxManifestPath(sourcePath: string): string {
  const sourceName = path.basename(sourcePath, path.extname(sourcePath));
  return path.join(path.dirname(sourcePath), `${sourceName}.m.json`);
}
