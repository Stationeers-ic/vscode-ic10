// IC10 Language Server - provides diagnostics, semantic highlighting, completions, hover,
// go-to-definition, references, symbols, rename, formatting, and code actions
import { TextDocument } from "vscode-languageserver-textdocument";
import {
  type CodeAction,
  CodeActionKind,
  createConnection,
  type Diagnostic,
  type InitializeParams,
  type InitializeResult,
  type Location,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
  type TextEdit,
} from "vscode-languageserver/node";

import { getCodeActions } from "./code-actions";
import { createCompletionHandler } from "./completion";
import { toDiagnostics } from "./diagnostics";
import { buildDocumentSymbols } from "./document-symbols";
import { formatDocument } from "./formatting";
import { createHoverHandler } from "./hover";
import { analyzeCode, type AnalyzeResult } from "./ic10-analyzer";
import {
  DEFAULT_LINTING_SETTINGS,
  type LintingSettings,
  type LintSeverity,
  parseLintingSettings,
} from "./lint-settings";
import { buildSemanticTokens } from "./semantic-tokens";
import {
  findAllReferencesWithDefinition,
  findSymbolSpanAtPosition,
  resolveSymbolAtPosition,
  scanDeclarationNames,
} from "./symbols";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

const VALIDATION_DEBOUNCE_MS = 150;

let vscodeLocale = "en";
let lintingEnabled = DEFAULT_LINTING_SETTINGS.enabled;
let lintingSeverity: LintSeverity = DEFAULT_LINTING_SETTINGS.severity;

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
    "registerAlias",
    "deviceAlias",
    "builtin",
  ],
  tokenModifiers: ["declaration", "definition"],
};

interface CachedDocumentAnalysis {
  version: number;
  analysis: AnalyzeResult;
}

const documentAnalysisCache = new Map<string, CachedDocumentAnalysis>();
const inFlightAnalyses = new Map<string, { version: number; promise: Promise<AnalyzeResult> }>();
const validationTimers = new Map<string, ReturnType<typeof setTimeout>>();
const validationSeq = new Map<string, number>();
let lintGeneration = 0;

function safeSendDiagnostics(params: { uri: string; version?: number; diagnostics: Diagnostic[] }): void {
  try {
    Promise.resolve(connection.sendDiagnostics(params)).catch(() => {});
  } catch {
    // Connection may be shutting down.
  }
}

function clearValidationTimer(uri: string): void {
  const timer = validationTimers.get(uri);
  if (timer !== undefined) {
    clearTimeout(timer);
    validationTimers.delete(uri);
  }
}

function clearAllValidationTimers(): void {
  for (const timer of validationTimers.values()) clearTimeout(timer);
  validationTimers.clear();
}

async function runValidation(uri: string): Promise<void> {
  const document = documents.get(uri);
  if (!document || !lintingEnabled) return;

  const version = document.version;
  const text = document.getText();
  const seq = (validationSeq.get(uri) ?? 0) + 1;
  validationSeq.set(uri, seq);
  const generation = lintGeneration;

  try {
    const analysis = await analyzeCode(text, vscodeLocale);
    if (validationSeq.get(uri) !== seq || generation !== lintGeneration) return;

    const currentDocument = documents.get(uri);
    if (!currentDocument || currentDocument.version !== version) return;

    documentAnalysisCache.set(uri, { version, analysis });
    if (!lintingEnabled) return;

    const diagnostics = toDiagnostics(analysis.errors, currentDocument.getText(), lintingSeverity);
    await Promise.resolve(connection.sendDiagnostics({ uri, version: currentDocument.version, diagnostics })).catch(
      () => {},
    );
  } catch (e) {
    console.error("Validation failed:", e);
  }
}

function scheduleValidation(document: TextDocument, immediate = false): void {
  clearValidationTimer(document.uri);
  if (!lintingEnabled) return;

  const timer = setTimeout(
    () => {
      validationTimers.delete(document.uri);
      void runValidation(document.uri);
    },
    immediate ? 0 : VALIDATION_DEBOUNCE_MS,
  );
  validationTimers.set(document.uri, timer);
}

function applyLintingSettings(next: LintingSettings): void {
  const wasEnabled = lintingEnabled;
  const changed = next.enabled !== lintingEnabled || next.severity !== lintingSeverity;
  lintingEnabled = next.enabled;
  lintingSeverity = next.severity;
  lintGeneration++;
  clearAllValidationTimers();

  if (!lintingEnabled) {
    for (const doc of documents.all()) {
      safeSendDiagnostics({ uri: doc.uri, version: doc.version, diagnostics: [] });
    }
    return;
  }

  if (changed || !wasEnabled) {
    for (const doc of documents.all()) {
      void runValidation(doc.uri);
    }
  }
}

// Version-matched analysis if available; otherwise derive lightweight symbol names synchronously from current text.
function getCurrentSymbolAnalysis(document: TextDocument): AnalyzeResult {
  const cached = documentAnalysisCache.get(document.uri);
  if (cached && cached.version === document.version) return cached.analysis;
  return scanDeclarationNames(document.getText());
}

function getAnalysisForDocument(document: TextDocument): Promise<AnalyzeResult> {
  const cached = documentAnalysisCache.get(document.uri);
  if (cached && cached.version === document.version) return Promise.resolve(cached.analysis);

  const inflight = inFlightAnalyses.get(document.uri);
  if (inflight && inflight.version === document.version) return inflight.promise;

  const text = document.getText();
  const version = document.version;
  const promise = analyzeCode(text, vscodeLocale)
    .then((analysis) => {
      if (documents.get(document.uri)?.version === version) {
        documentAnalysisCache.set(document.uri, { version, analysis });
      }
      return analysis;
    })
    .finally(() => {
      if (inFlightAnalyses.get(document.uri)?.promise === promise) {
        inFlightAnalyses.delete(document.uri);
      }
    });
  inFlightAnalyses.set(document.uri, { version, promise });
  return promise;
}

connection.onInitialize((params: InitializeParams): InitializeResult => {
  if (params.locale) {
    vscodeLocale = params.locale;
  }
  const initOptions = params.initializationOptions as Record<string, unknown> | undefined;
  if (initOptions && typeof initOptions.locale === "string" && !params.locale) {
    vscodeLocale = initOptions.locale;
  }
  const parsed = parseLintingSettings(params.initializationOptions, DEFAULT_LINTING_SETTINGS);
  lintingEnabled = parsed.enabled;
  lintingSeverity = parsed.severity;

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
      renameProvider: { prepareProvider: true },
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
  scheduleValidation(change.document);
});

documents.onDidClose((event) => {
  const uri = event.document.uri;
  clearValidationTimer(uri);
  documentAnalysisCache.delete(uri);
  inFlightAnalyses.delete(uri);
  validationSeq.delete(uri);
  safeSendDiagnostics({ uri, diagnostics: [] });
});

try {
  connection.onDidChangeConfiguration((params) => {
    const next = parseLintingSettings(params, { enabled: lintingEnabled, severity: lintingSeverity });
    applyLintingSettings(next);
  });
} catch {
  // Configuration notifications unsupported by this client.
}

connection.onNotification("ic10/lintingChanged", (params: { enabled?: boolean; severity?: LintSeverity }) => {
  if (!params || typeof params !== "object") return;
  const next = parseLintingSettings(params, { enabled: lintingEnabled, severity: lintingSeverity });
  applyLintingSettings(next);
});

// Context-aware completions (use last-good analysis so aliases/labels stay available while typing).
connection.onCompletion(
  createCompletionHandler(
    documents,
    (uri) => documentAnalysisCache.get(uri)?.analysis,
    () => vscodeLocale,
  ),
);

connection.onHover(
  createHoverHandler(
    documents,
    (uri) => documentAnalysisCache.get(uri)?.analysis,
    () => vscodeLocale,
  ),
);

connection.onDefinition((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return null;

  const text = document.getText();
  const analysis = getCurrentSymbolAnalysis(document);
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return null;

  const lineLength = text.split("\n")[symbol.definitionLine]?.length ?? 0;
  return {
    uri: params.textDocument.uri,
    range: {
      start: { line: symbol.definitionLine, character: 0 },
      end: { line: symbol.definitionLine, character: lineLength },
    },
  };
});

connection.onReferences((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];

  const text = document.getText();
  const analysis = getCurrentSymbolAnalysis(document);
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return [];

  const refs = findAllReferencesWithDefinition(text, analysis, symbol);
  return refs.map((ref): Location => ({
    uri: params.textDocument.uri,
    range: {
      start: { line: ref.line, character: ref.startChar },
      end: { line: ref.line, character: ref.endChar },
    },
  }));
});

connection.onDocumentSymbol((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];
  const cached = documentAnalysisCache.get(params.textDocument.uri);
  const analysis = cached && cached.version === document.version ? cached.analysis : undefined;
  return buildDocumentSymbols(document.getText(), analysis);
});

connection.onPrepareRename((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return null;

  const text = document.getText();
  const analysis = getCurrentSymbolAnalysis(document);
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return null;

  const span = findSymbolSpanAtPosition(text, params.position.line, params.position.character);
  if (!span) return null;

  return {
    range: {
      start: { line: params.position.line, character: span.start },
      end: { line: params.position.line, character: span.end },
    },
    placeholder: symbol.name,
  };
});

connection.onRenameRequest((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return null;

  const text = document.getText();
  const analysis = getCurrentSymbolAnalysis(document);
  const symbol = resolveSymbolAtPosition(text, params.position.line, params.position.character, analysis);
  if (!symbol) return null;

  const newName = params.newName;
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(newName)) return null;

  const refs = findAllReferencesWithDefinition(text, analysis, symbol);
  const edits: TextEdit[] = refs.map((ref) => ({
    range: {
      start: { line: ref.line, character: ref.startChar },
      end: { line: ref.line, character: ref.endChar },
    },
    newText: newName,
  }));

  return { changes: { [params.textDocument.uri]: edits } };
});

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

connection.onCodeAction((params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return [];

  const analysis = getCurrentSymbolAnalysis(document);
  const actions = getCodeActions(document, params.context.diagnostics, analysis);

  return actions.map((action): CodeAction => ({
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
  }));
});

connection.onRequest("textDocument/semanticTokens/full", async (params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) return { data: [] };

  const text = document.getText();
  try {
    const analysis = await getAnalysisForDocument(document);
    return buildSemanticTokens(text, analysis);
  } catch (e) {
    console.error("Semantic token analysis failed:", e);
    return { data: [] };
  }
});

documents.listen(connection);
connection.listen();
