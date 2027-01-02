import { normalizeIc10Locale, rawIc10Completions } from "@stationeers-ic/icx/lsp/ic10-shared";
import type { CompletionItem, CompletionParams } from "vscode-languageserver";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { TextDocuments } from "vscode-languageserver/node";

import type { AnalyzeResult } from "./ic10-analyzer";

export function createCompletionHandler(
  documents: TextDocuments<TextDocument>,
  getAnalysis: (uri: string) => AnalyzeResult | undefined,
  getLocale: () => string = () => "en",
) {
  return (params: CompletionParams): CompletionItem[] => {
    const document = documents.get(params.textDocument.uri);
    if (!document) return [];
    return rawIc10Completions(
      document,
      params.position,
      getAnalysis(params.textDocument.uri),
      normalizeIc10Locale(getLocale()),
    );
  };
}
