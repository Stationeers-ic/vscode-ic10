// IC10 Language Server - provides diagnostics, semantic highlighting, completions, and hover
// This file is the entry point for the LSP server process
import { CONSTS, DEVICES, INSTRUCTIONS } from "@stationeers-ic/ic10";
import { TextDocument } from "vscode-languageserver-textdocument";
import {
  type CompletionItem,
  type CompletionParams,
  type Diagnostic,
  type InitializeParams,
  type InitializeResult,
  ProposedFeatures,
  SemanticTokensBuilder,
  TextDocumentSyncKind,
  TextDocuments,
  createConnection,
} from "vscode-languageserver/node";
import { getCompletions } from "./completion";
import { createHoverHandler } from "./hover";
import { type AnalyzeResult, analyzeCode } from "./ic10-analyzer";
import { buildSemanticTokens } from "./semantic-tokens";

// Create LSP connection and document manager
const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

// VS Code locale (captured from initialization params)
let vscodeLocale = "en";

// Semantic token legend - defines token types and modifiers for syntax highlighting
const semanticTokensLegend = {
  tokenTypes: [
    "instruction",
    "register",
    "device",
    "variable", // alias → variable for VS Code default color support
    "label",
    "number",
    "comment",
    "property",
    "constant",
    "string",
  ],
  tokenModifiers: ["declaration", "definition"],
};

// Cache for analysis results to avoid re-analyzing unchanged documents
const analysisCache = new Map<string, AnalyzeResult>();

// Pre-computed lookup sets for fast semantic token classification
const INSTRUCTION_SET = new Set(Object.keys(INSTRUCTIONS));

const PROPERTIES_SET = new Set<string>();
for (const device of Object.values(DEVICES)) {
  if (device.logics) {
    for (const logic of device.logics) {
      PROPERTIES_SET.add(logic.name.toLowerCase());
    }
  }
}

const CONSTANTS_SET = new Set(Object.keys(CONSTS).map((k) => k.toLowerCase()));

// Initialize LSP server with supported capabilities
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
      semanticTokensProvider: {
        legend: semanticTokensLegend,
        full: true,
      },
    },
  };
});

// Validate document on content change
documents.onDidChangeContent((change) => {
  validate(change.document);
});

// Provide completions when triggered
connection.onCompletion((_params: CompletionParams): CompletionItem[] => {
  return getCompletions();
});

// Provide hover information for instructions
connection.onHover(createHoverHandler(documents));

// Handle semantic tokens request - returns cached analysis or runs new analysis
connection.onRequest("textDocument/semanticTokens/full", async (params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) {
    return { data: [] };
  }

  const text = document.getText();

  // Return cached result if available
  const cached = analysisCache.get(text);
  if (cached) {
    return buildSemanticTokens(text, cached);
  }

  // Analyze code and cache result
  try {
    const analysis = await analyzeCode(text, vscodeLocale);
    analysisCache.set(text, analysis);
    return buildSemanticTokens(text, analysis);
  } catch (e) {
    console.error("Analysis failed:", e);
    return { data: [] };
  }
});

// Convert analysis errors to LSP diagnostics
async function validate(document: TextDocument): Promise<void> {
  console.error("[SERVER] validate called for:", document.uri);
  const text = document.getText();
  const diagnostics: Diagnostic[] = [];

  try {
    const analysis = await analyzeCode(text, vscodeLocale);

    for (const error of analysis.errors) {
      // Map error severity to LSP severity levels
      let severity: 1 | 2 | 3 | 4 = 2;
      if (error.severity === "error" || error.severity === "strong" || error.severity === "critical") {
        severity = 1; // Error
      } else if (error.severity === "weak") {
        severity = 4; // Information
      }

      // Calculate error range - use start/length if available, otherwise underline whole line
      const startChar = error.start || 0;
      let endChar = error.length ? startChar + error.length : Number.MAX_SAFE_INTEGER;

      if (startChar === 0 && (!error.length || error.length === 0)) {
        endChar = Number.MAX_SAFE_INTEGER;
      }

      // DEBUG: log what we're sending to VS Code
      console.error("[SERVER] Sending diagnostic - line:", error.line, "start:", startChar, "end:", endChar);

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
    }
  } catch (e) {
    console.error("Validation failed:", e);
  }

  // Send diagnostics to VS Code
  connection.sendDiagnostics({
    uri: document.uri,
    diagnostics,
  });
}

// Start listening for connections
documents.listen(connection);
connection.listen();
