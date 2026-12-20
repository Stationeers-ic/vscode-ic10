import * as path from "node:path";

import type { AnalysisResult } from "@stationeers-ic/icx";

export interface IcxDebugVariable {
  name: string;
  housing: string;
  declarationStart: number;
  scopeStart: number;
  scopeEnd: number;
  shared?: boolean;
  arrayLength?: number;
  location:
    | { kind: "register"; register: string }
    | { kind: "memory"; address: number; device?: string }
    | { kind: "constant"; value: number };
}

export interface IcxDebugVariableValue {
  value: number | number[];
  location: string;
  shared?: boolean;
  housing?: string;
}

export function createDebugVariables(analysis: AnalysisResult, housingName: string): IcxDebugVariable[] {
  const housing = analysis.housings.find((candidate) => candidate.name === housingName);
  if (!housing) return [];
  const constants = new Map([...analysis.globalDefines, ...housing.defines]);
  const debugConstants = Array.from(constants.values(), (symbol): IcxDebugVariable => ({
    name: symbol.name,
    housing: housingName,
    declarationStart: symbol.declaration?.span.start ?? symbol.span.start,
    scopeStart: housing.span.start,
    scopeEnd: housing.span.end,
    location: { kind: "constant", value: symbol.numericValue ?? Number(symbol.value) },
  }));
  const remoteShared = analysis.housings
    .filter((candidate) => candidate !== housing)
    .flatMap((candidate) => candidate.variables.filter((symbol) => symbol.shared));
  const variables = [...housing.variables, ...remoteShared].flatMap((symbol): IcxDebugVariable[] => {
    if (symbol.internal || !symbol.location) return [];
    const location = symbol.location;
    const remote = housing.remotes.find((candidate) => candidate.target === symbol.housing);
    return [
      {
        name: symbol.name,
        housing: symbol.housing.name,
        declarationStart: symbol.declaration.span.start,
        scopeStart: symbol.scope.span.start,
        scopeEnd: symbol.scope.span.end,
        shared: symbol.shared,
        arrayLength: symbol.arrayLength,
        location:
          location.kind === "register"
            ? { kind: location.kind, register: location.register }
            : { kind: location.kind, address: location.address, device: location.device ?? remote?.device },
      },
    ];
  });
  return [...debugConstants, ...variables];
}

export function getIcxOutputPath(sourcePath: string, outputFileName: string): string {
  return path.join(path.dirname(sourcePath), outputFileName);
}

export function getIcxManifestPath(sourcePath: string): string {
  const sourceName = path.basename(sourcePath, path.extname(sourcePath));
  return path.join(path.dirname(sourcePath), `${sourceName}.m.json`);
}
