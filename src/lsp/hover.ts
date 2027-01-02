import { normalizeIc10Locale, rawIc10Hover } from "@stationeers-ic/icx/lsp/ic10-shared";
import type { Hover, TextDocumentPositionParams } from "vscode-languageserver";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { TextDocuments } from "vscode-languageserver/node";

import type { AnalyzeResult } from "./ic10-analyzer";

export function createHoverHandler(
  documents: TextDocuments<TextDocument>,
  getAnalysis?: (uri: string) => AnalyzeResult | undefined,
  getLocale: () => string = () => "en",
) {
  return (params: TextDocumentPositionParams): Hover | null => {
    const document = documents.get(params.textDocument.uri);
    if (!document) return null;
    return (
      rawIc10Hover(
        document,
        params.position,
        getAnalysis?.(params.textDocument.uri),
        normalizeIc10Locale(getLocale()),
      ) ?? null
    );
  };
}
