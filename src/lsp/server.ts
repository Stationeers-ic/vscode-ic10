// IC10 Language Server - provides diagnostics, semantic highlighting, completions, hover,
// go-to-definition, references, symbols, rename, formatting, and code actions
import {
  type CodeAction,
  CodeActionKind,
  createConnection,
  type Diagnostic,
  type DocumentSymbol,
  type InitializeParams,
  type InitializeResult,
  type Location,
  ProposedFeatures,
  TextDocumentSyncKind,
  TextDocuments,
  type TextEdit,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { getCodeActions } from "./code-actions";
import { createCompletionHandler } from "./completion";
import { formatDocument } from "./formatting";
import { createHoverHandler } from "./hover";
import { type AnalyzeResult, analyzeCode } from "./ic10-analyzer";
import { buildSemanticTokens } from "./semantic-tokens";
import { findAllReferencesWithDefinition, resolveSymbolAtPosition } from "./symbols";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

let vscodeLocale = "en";

const semanticTokensLegend = {
  tokenTypes: [
    "instruction",
    "register",
    "device",
    "variable",
    "label",
    "number",
    "comment",
    "property",
    "constant",
    "string",
  ],
  tokenModifiers: ["declaration", "definition"],
};

const analysisCache = new Map<string, AnalyzeResult>();
const documentAnalysisCache = new Map<string, AnalyzeResult>();

connection.onInitialize((params: InitializeParams): InitializeResult => {
  if (params.locale) {
    vscodeLocale = params.locale;
  }

  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      completionProvider: {
        triggerCharacters: [" "],
      },
      hoverProvider: true,
      definitionProvider: true,
      referencesProvider: true,
      documentSymbolProvider: true,
      renameProvider: true,
      documentFormattingProvider: true,
      codeActionProvider: {
        codeActionKinds: [CodeActionKind.QuickFix],
      },
      semanticTokensProvider: {
        legend: semanticTokensLegend,
        full: true,
      },
    },
  };
});

documents.onDidChangeContent((change) => {
  documentAnalysisCache.delete(change.document.uri);
  validate(change.document);
});

// Context-aware completions
connection.onCompletion(
  createCompletionHandler(
    documents,
    (uri) => documentAnalysisCache.get(uri),
    () => vscodeLocale,
  ),
);

// Enhanced hover
connection.onHover(
  createHoverHandler(
    documents,
    (uri) => documentAnalysisCache.get(uri),
    () => vscodeLocale,
  ),
);

// Go to Definition
connection.onDefinition((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return null;

  const analysis = documentAnalysisCache.get(params.textDocument.uri);
  if (!analysis) return null;

  const text = document.getText();
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return null;

  return {
    uri: params.textDocument.uri,
    range: {
      start: { line: symbol.definitionLine, character: 0 },
      end: { line: symbol.definitionLine, character: Number.MAX_SAFE_INTEGER },
    },
  };
});

// Find All References
connection.onReferences((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];

  const analysis = documentAnalysisCache.get(params.textDocument.uri);
  if (!analysis) return [];

  const text = document.getText();
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return [];

  const locations: Location[] = [];
  const refs = findAllReferencesWithDefinition(text, symbol.name, symbol.kind);

  for (const ref of refs) {
    locations.push({
      uri: params.textDocument.uri,
      range: {
        start: { line: ref.line, character: ref.startChar },
        end: { line: ref.line, character: ref.endChar },
      },
    });
  }

  return locations;
});

// Document Symbols
connection.onDocumentSymbol((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];

  const analysis = documentAnalysisCache.get(params.textDocument.uri);
  if (!analysis) return [];

  const symbols: DocumentSymbol[] = [];
  const text = document.getText();
  const lines = text.split("\n");

  // Labels
  for (const [name, lineNum] of Object.entries(analysis.labels)) {
    const num = Number(lineNum);
    if (num < 0 || num >= lines.length) continue;

    const lineText = lines[num] || "";
    const endLine = findSymbolEndLine(lines, num);

    symbols.push({
      name: `${name}:`,
      kind: 12, // SymbolKind.Function
      range: {
        start: { line: num, character: 0 },
        end: { line: endLine, character: lineText.length || 1 },
      },
      selectionRange: {
        start: { line: num, character: 0 },
        end: { line: num, character: name.length },
      },
    });
  }

  // Aliases
  for (const [name, value] of Object.entries(analysis.aliases)) {
    if (name === "sp" || name === "ra") continue;

    const defLine = findDefinitionLine(lines, "alias", name);
    const lineText = lines[defLine] || "";
    const charIdx = lineText.indexOf(name);
    if (charIdx < 0) continue;

    symbols.push({
      name: `${name} → ${value}`,
      kind: 13, // SymbolKind.Variable
      range: {
        start: { line: defLine, character: 0 },
        end: { line: defLine, character: lineText.length },
      },
      selectionRange: {
        start: { line: defLine, character: charIdx },
        end: { line: defLine, character: charIdx + name.length },
      },
    });
  }

  // Defines
  for (const [name, value] of Object.entries(analysis.defines)) {
    const defLine = findDefinitionLine(lines, "define", name);
    const lineText = lines[defLine] || "";
    const charIdx = lineText.indexOf(name);
    if (charIdx < 0) continue;

    symbols.push({
      name: `${name} = ${value}`,
      kind: 14, // SymbolKind.Constant
      range: {
        start: { line: defLine, character: 0 },
        end: { line: defLine, character: lineText.length },
      },
      selectionRange: {
        start: { line: defLine, character: charIdx },
        end: { line: defLine, character: charIdx + name.length },
      },
    });
  }

  return symbols;
});

// Rename Symbol
connection.onRenameRequest((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return null;

  const analysis = documentAnalysisCache.get(params.textDocument.uri);
  if (!analysis) return null;

  const text = document.getText();
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return null;

  const newName = params.newName;
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(newName)) return null;

  const edits: TextEdit[] = [];
  const refs = findAllReferencesWithDefinition(text, symbol.name, symbol.kind);

  for (const ref of refs) {
    edits.push({
      range: {
        start: { line: ref.line, character: ref.startChar },
        end: { line: ref.line, character: ref.endChar },
      },
      newText: newName,
    });
  }

  return { changes: { [params.textDocument.uri]: edits } };
});

// Document Formatting
connection.onDocumentFormatting((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];

  const text = document.getText();
  const formatted = formatDocument(text, {
    insertSpaces: params.options.insertSpaces,
    tabSize: params.options.tabSize,
  });

  if (formatted === text) return [];

  const lines = text.split("\n");
  return [
    {
      range: {
        start: { line: 0, character: 0 },
        end: { line: lines.length - 1, character: lines[lines.length - 1]?.length || 0 },
      },
      newText: formatted,
    },
  ];
});

// Code Actions
connection.onCodeAction((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];

  const analysis = documentAnalysisCache.get(params.textDocument.uri);
  if (!analysis) return [];

  const actions = getCodeActions(document, params.context.diagnostics, analysis);

  return actions.map((action) => {
    const codeAction: CodeAction = {
      title: action.title,
      kind: action.kind,
      diagnostics: action.diagnostics,
      edit: {
        changes: {
          [params.textDocument.uri]: [
            {
              range: {
                start: { line: action.line, character: action.startChar },
                end: { line: action.line, character: action.endChar },
              },
              newText: action.newText,
            },
          ],
        },
      },
    };
    return codeAction;
  });
});

// Semantic Tokens
connection.onRequest("textDocument/semanticTokens/full", async (params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return { data: [] };

  const text = document.getText();
  const cached = analysisCache.get(text);
  if (cached) return buildSemanticTokens(text, cached);

  try {
    const analysis = await analyzeCode(text, vscodeLocale);
    analysisCache.set(text, analysis);
    return buildSemanticTokens(text, analysis);
  } catch (e) {
    console.error("Analysis failed:", e);
    return { data: [] };
  }
});

// Validation
async function validate(document: TextDocument): Promise<void> {
  const text = document.getText();
  const diagnostics: Diagnostic[] = [];
  const approximateErrors: Array<{ line: number; message: string; severity: string; code: string }> = [];

  try {
    const analysis = await analyzeCode(text, vscodeLocale);
    documentAnalysisCache.set(document.uri, analysis);

    for (const error of analysis.errors) {
      let severity: 1 | 2 | 3 | 4 = 2;
      if (error.severity === "error" || error.severity === "strong" || error.severity === "critical") {
        severity = 1;
      } else if (error.severity === "weak") {
        severity = 4;
      }

      const hasExactRange =
        error.start !== undefined && error.start > 0 && error.length !== undefined && error.length > 0;

      if (hasExactRange) {
        const startChar = error.start;
        const endChar = startChar + error.length;
        diagnostics.push({
          severity,
          range: {
            start: { line: error.line, character: startChar },
            end: { line: error.line, character: endChar },
          },
          message: error.message,
          source: "ic10",
          code: error.code || undefined,
        });
      } else {
        approximateErrors.push({
          line: error.line,
          message: error.message,
          severity: error.severity || "error",
          code: error.code || "",
        });
      }
    }

    if (approximateErrors.length > 0) {
      connection.sendNotification("ic10/approximateErrors", {
        uri: document.uri,
        errors: approximateErrors,
      });
    }
  } catch (e) {
    console.error("Validation failed:", e);
  }

  connection.sendDiagnostics({ uri: document.uri, diagnostics });
}

function findDefinitionLine(lines: string[], type: string, name: string): number {
  const pattern = new RegExp(`^\\s*${type}\\s+${name}\\s+`, "i");
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i;
  }
  return 0;
}

function findSymbolEndLine(lines: string[], startLine: number): number {
  for (let i = startLine + 1; i < lines.length; i++) {
    if (/^\s*\w+\s*:/.test(lines[i])) return i - 1;
  }
  return lines.length - 1;
}

documents.listen(connection);
connection.listen();
