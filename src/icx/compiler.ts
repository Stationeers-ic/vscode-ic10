import * as path from "node:path";

import {
  compile,
  type Diagnostic as IcxCompilerDiagnostic,
  type GeneratedOutput,
  loadIcxEnvironmentForFile,
} from "@stationeers-ic/icx";
import * as vscode from "vscode";

import { createDebugVariables, getIcxManifestPath, getIcxOutputPath } from "./output";

export interface IcxCompiledOutput extends GeneratedOutput {
  path: string;
}

export interface IcxDocumentCompilation {
  sourcePath: string;
  manifestPath: string;
  diagnostics: IcxCompilerDiagnostic[];
  outputs: IcxCompiledOutput[];
}

const compilationEmitter = new vscode.EventEmitter<IcxDocumentCompilation>();
export const onDidCompileIcxDocument = compilationEmitter.event;

export async function compileIcxDocument(
  document: Pick<vscode.TextDocument, "uri" | "getText">,
  locale: string,
): Promise<IcxDocumentCompilation> {
  const sourcePath = document.uri.fsPath;
  const environment = loadIcxEnvironmentForFile(sourcePath);
  const sourceName = path.basename(sourcePath, path.extname(sourcePath));
  const result = await compile(document.getText(), { environment, sourceName, locale });
  const manifestPath = getIcxManifestPath(sourcePath);
  if (result.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    const compilation = { sourcePath, manifestPath, diagnostics: result.diagnostics, outputs: [] };
    compilationEmitter.fire(compilation);
    return compilation;
  }

  const outputs = result.outputs.map((output) => ({
    ...output,
    path: getIcxOutputPath(sourcePath, output.fileName),
  }));
  const encoder = new TextEncoder();
  for (const output of outputs) {
    await vscode.workspace.fs.writeFile(vscode.Uri.file(output.path), encoder.encode(`${output.code}\n`));
  }
  const manifest = {
    source: path.basename(sourcePath),
    outputs: outputs.map((output) => ({
      name: output.name,
      file: output.fileName,
      sourceMap: output.sourceMap,
      variables: createDebugVariables(result.analysis, output.name),
      consoleEvents: output.consoleEvents,
    })),
  };
  await vscode.workspace.fs.writeFile(
    vscode.Uri.file(manifestPath),
    encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
  );
  const compilation = { sourcePath, manifestPath, diagnostics: result.diagnostics, outputs };
  compilationEmitter.fire(compilation);
  return compilation;
}
