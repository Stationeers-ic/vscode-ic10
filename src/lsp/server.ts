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
import { type AnalyzeResult, analyzeCode } from "./ic10-analyzer";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

// Semantic token types
const tokenTypes = [
  "instruction",
  "register",
  "device",
  "alias",
  "label",
  "number",
  "comment",
  "property",
  "constant",
  "string",
];

const tokenModifiers = ["declaration", "definition"];

const semanticTokensLegend = {
  tokenTypes,
  tokenModifiers,
};

// Cache for analysis results
const analysisCache = new Map<string, AnalyzeResult>();

// Instruction set
const INSTRUCTIONS = new Set([
  "abs",
  "acos",
  "add",
  "alias",
  "and",
  "asin",
  "atan",
  "atan2",
  "bap",
  "bapal",
  "bapz",
  "bapzal",
  "bdns",
  "bdnsal",
  "bdnvl",
  "bdnvs",
  "bdse",
  "bdseal",
  "beq",
  "beqal",
  "beqz",
  "beqzal",
  "bge",
  "bgeal",
  "bgez",
  "bgezal",
  "bgt",
  "bgtal",
  "bgtz",
  "bgtzal",
  "ble",
  "bleal",
  "blez",
  "blezal",
  "blt",
  "bltal",
  "bltz",
  "bltzal",
  "bna",
  "bnaal",
  "bnan",
  "bnaz",
  "bnazal",
  "bne",
  "bneal",
  "bnez",
  "bnezal",
  "brap",
  "brapz",
  "brdns",
  "brdse",
  "breq",
  "breqz",
  "brge",
  "brgez",
  "brgt",
  "brgtz",
  "brle",
  "brlez",
  "brlt",
  "brltz",
  "brna",
  "brnan",
  "brnaz",
  "brne",
  "brnez",
  "ceil",
  "clr",
  "clrd",
  "cos",
  "define",
  "div",
  "exp",
  "ext",
  "floor",
  "get",
  "getd",
  "hcf",
  "ins",
  "j",
  "jal",
  "jr",
  "l",
  "lb",
  "lbn",
  "lbns",
  "lbs",
  "ld",
  "lerp",
  "log",
  "lr",
  "ls",
  "max",
  "min",
  "mod",
  "move",
  "mul",
  "nor",
  "not",
  "or",
  "peek",
  "poke",
  "pop",
  "pow",
  "push",
  "put",
  "putd",
  "rand",
  "rmap",
  "round",
  "s",
  "sap",
  "sapz",
  "sb",
  "sbn",
  "sbs",
  "sd",
  "sdns",
  "sdse",
  "select",
  "seq",
  "seqz",
  "sge",
  "sgez",
  "sgt",
  "sgtz",
  "sin",
  "sla",
  "sle",
  "sleep",
  "slez",
  "sll",
  "slt",
  "sltz",
  "sna",
  "snan",
  "snanz",
  "snaz",
  "sne",
  "snez",
  "sqrt",
  "sra",
  "srl",
  "ss",
  "sub",
  "tan",
  "trunc",
  "xor",
  "yield",
]);

// Device properties
const PROPERTIES = new Set([
  "activate",
  "airrelease",
  "bpm",
  "charge",
  "clearmemory",
  "color",
  "combustion",
  "combustioninput",
  "combustionlimiter",
  "combustionoutput",
  "completionratio",
  "contents",
  "elevatorlevel",
  "elevatorspeed",
  "error",
  "exportcount",
  "filtration",
  "flush",
  "forcewrite",
  "fuel",
  "harvest",
  "horizontal",
  "idle",
  "importcount",
  "linenumber",
  "lock",
  "maximum",
  "minimum",
  "mode",
  "on",
  "open",
  "output",
  "plant",
  "power",
  "poweractual",
  "powergeneration",
  "powerpotential",
  "powerrequired",
  "prefabhash",
  "pressure",
  "pressureair",
  "pressureexternal",
  "pressureinput",
  "pressureinternal",
  "pressureoutput",
  "pressuresetting",
  "ratio",
  "ratio carbondioxide",
  "ratio nitrogen",
  "ratio oxygen",
  "ratio volatiles",
  "ratio water",
  "reagents",
  "recipehash",
  "requiredpower",
  "rpm",
  "setting",
  "settingoutput",
  "signalid",
  "signalstrength",
  "solarangle",
  "solarirradiance",
  "temperature",
  "temperatureexternal",
  "temperatureinput",
  "temperatureoutput",
  "temperaturesetting",
  "throttle",
  "time",
  "totalmoles",
  "velocitymagnitude",
  "volume",
  "wattsreachingcontact",
]);

connection.onInitialize((_params: InitializeParams): InitializeResult => {
  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      completionProvider: {
        triggerCharacters: [" "],
      },
      semanticTokensProvider: {
        legend: semanticTokensLegend,
        full: true,
      },
    },
  };
});

documents.onDidChangeContent((change) => {
  validate(change.document);
});

connection.onCompletion((_params: CompletionParams): CompletionItem[] => {
  return getCompletions();
});

connection.onRequest("textDocument/semanticTokens/full", async (params) => {
  const document = documents.get(params.textDocument.uri);
  if (!document) {
    return { data: [] };
  }

  const text = document.getText();

  // Check cache
  const cached = analysisCache.get(text);
  if (cached) {
    return getSemanticTokensFromAnalysis(text, cached);
  }

  // Analyze the code
  try {
    const analysis = await analyzeCode(text);
    analysisCache.set(text, analysis);
    return getSemanticTokensFromAnalysis(text, analysis);
  } catch (e) {
    console.error("Analysis failed:", e);
    return { data: [] };
  }
});

function getSemanticTokensFromAnalysis(text: string, analysis: AnalyzeResult): { data: number[] } {
  const builder = new SemanticTokensBuilder();
  const lines = text.split("\n");

  // Get aliases and labels from analysis
  const aliases = new Set(Object.keys(analysis.aliases));
  const labels = new Set(Object.keys(analysis.labels));

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];

    // Skip empty lines
    if (/^\s*$/.test(line)) {
      continue;
    }

    // Comments
    const commentMatch = line.match(/(#.*)/);
    if (commentMatch) {
      const startChar = line.indexOf("#");
      builder.push(lineIdx, startChar, commentMatch[1].length, 6, 0); // comment
      continue;
    }

    // Label definition
    const labelMatch = line.match(/^\s*(\w+)\s*:/);
    if (labelMatch) {
      builder.push(lineIdx, 0, line.length, 4, 1); // label, declaration
      continue;
    }

    // Get code part (remove comments)
    const codePart = line.split("#")[0].trim();
    if (!codePart) {
      continue;
    }

    const parts = codePart.split(/\s+/);
    const instruction = parts[0].toLowerCase();
    const instructionStart = line.indexOf(parts[0]);

    // Instruction
    if (INSTRUCTIONS.has(instruction)) {
      builder.push(lineIdx, instructionStart, parts[0].length, 0, 0); // instruction
    }

    // Process arguments
    for (let argIdx = 1; argIdx < parts.length; argIdx++) {
      const arg = parts[argIdx];
      const argStart = line.indexOf(arg, instructionStart + parts[0].length);

      if (argStart === -1) {
        continue;
      }

      const argLower = arg.toLowerCase();

      // Alias (from analysis)
      if (aliases.has(argLower)) {
        builder.push(lineIdx, argStart, arg.length, 3, 1); // alias, declaration
      }
      // Registers (r0-r17, sp, ra)
      else if (/^r\d+$/.test(argLower) || argLower === "sp" || argLower === "ra") {
        builder.push(lineIdx, argStart, arg.length, 1, 0); // register
      }
      // Devices (d0-d5, db, drN, drrN)
      else if (/^d\d+$/.test(argLower) || argLower === "db" || /^dr\d+$/.test(argLower) || /^drr\d+$/.test(argLower)) {
        builder.push(lineIdx, argStart, arg.length, 2, 0); // device
      }
      // Properties
      else if (PROPERTIES.has(argLower)) {
        builder.push(lineIdx, argStart, arg.length, 7, 0); // property
      }
      // Numbers (decimal, hex $FF, binary %1010)
      else if (/^\d+(\.\d+)?$/.test(arg) || /^\$[0-9a-fA-F]+$/i.test(arg) || /^%[01]+$/.test(arg)) {
        builder.push(lineIdx, argStart, arg.length, 5, 0); // number
      }
      // Strings (HASH(), STR())
      else if (/^HASH\(/i.test(arg) || /^STR\(/i.test(arg)) {
        builder.push(lineIdx, argStart, arg.length, 9, 0); // string
      }
      // Constants (nan, pi, etc.)
      else if (/^(nan|ninf|pi|pinf|deg2rad|rad2deg)$/i.test(argLower)) {
        builder.push(lineIdx, argStart, arg.length, 8, 0); // constant
      }
      // Labels (jump targets)
      else if (labels.has(argLower)) {
        builder.push(lineIdx, argStart, arg.length, 4, 0); // label
      }
    }
  }

  return builder.build();
}

async function validate(document: TextDocument): Promise<void> {
  const text = document.getText();
  const diagnostics: Diagnostic[] = [];

  try {
    const analysis = await analyzeCode(text);

    // Convert analysis errors to diagnostics
    for (const error of analysis.errors) {
      // Map severity levels
      let severity: 1 | 2 | 3 | 4 = 2; // Warning by default
      if (error.severity === "error" || error.severity === "strong" || error.severity === "critical") {
        severity = 1; // Error
      } else if (error.severity === "weak") {
        severity = 4; // Information
      }

      // Use start and length for precise range, or fall back to line-only
      const startChar = error.start || 0;
      let endChar = error.length ? startChar + error.length : Number.MAX_SAFE_INTEGER;

      // If start is 0 and length is 0 or undefined, underline the whole line
      if (startChar === 0 && (!error.length || error.length === 0)) {
        endChar = Number.MAX_SAFE_INTEGER;
      }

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

  connection.sendDiagnostics({
    uri: document.uri,
    diagnostics,
  });
}

documents.listen(connection);
connection.listen();
