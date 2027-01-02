// Generator script for TextMate grammars
// Generates IC10 and IcX grammars from @stationeers-ic/ic10 package data
// Run with: node tools/generate-grammar.js

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONSTS, INSTRUCTIONS } = require("@stationeers-ic/ic10");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SCHEMA = "https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json";

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function alternation(values) {
  return values
    .sort((left, right) => right.length - left.length || left.localeCompare(right))
    .map(escapeRegExp)
    .join("|");
}

const instructionPattern = `\\b(${alternation(Object.keys(INSTRUCTIONS))})\\b`;
const constantPattern = `\\b(${alternation(Object.keys(CONSTS))})\\b`;

function stringFunctionPattern(functionName) {
  const id = functionName.toLowerCase();
  return {
    name: `meta.function-call.${id}.ic10`,
    match: `\\b(${functionName})(\\()("(?:\\\\.|[^"\\\\])*")(\\))`,
    captures: {
      1: { name: "support.function.builtin.ic10" },
      2: { name: "punctuation.definition.function-call.begin.ic10" },
      3: { name: `string.quoted.double.${id}.ic10` },
      4: { name: "punctuation.definition.function-call.end.ic10" },
    },
  };
}

function createIc10Grammar() {
  return {
    $schema: SCHEMA,
    name: "ic10",
    scopeName: "source.ic10",
    foldingStartMarker: "^#\\s{0,1}Section:\\s{0,}\\w+$",
    foldingStopMarker: "^#\\s{0,1}endSection$",
    patterns: [
      { include: "#comments" },
      { include: "#declarations" },
      { include: "#branchTarget" },
      { include: "#entity" },
      { include: "#variable" },
      { include: "#constant" },
      { include: "#string" },
    ],
    repository: {
      comments: {
        patterns: [
          {
            begin: "#",
            beginCaptures: { 0: { name: "punctuation.definition.comment.ic10" } },
            end: "$",
            name: "comment.line.number-sign.ic10",
          },
        ],
      },
      declarations: {
        patterns: [
          {
            match: "\\b(alias|define)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "entity.name.function.ic10" },
              2: { name: "variable.other.declaration.ic10" },
            },
          },
        ],
      },
      entity: {
        patterns: [
          { name: "entity.name.function.ic10", match: instructionPattern },
          { name: "entity.name.tag.ic10", match: "^\\s*\\w+\\s*:" },
        ],
      },
      branchTarget: {
        patterns: [
          {
            match: "\\b(j|jal)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "entity.name.function.ic10" },
              2: { name: "entity.name.tag.ic10" },
            },
          },
        ],
      },
      variable: {
        patterns: [
          { name: "variable.parameter.ic10", match: "\\b(r\\d+|sp|ra)\\b" },
          { name: "variable.parameter.ic10", match: "\\b(d\\d+|db|drr?\\d+)\\b" },
        ],
      },
      constant: {
        patterns: [
          { name: "constant.numeric.hex.ic10", match: "\\$[0-9a-fA-F]+" },
          { name: "constant.numeric.binary.ic10", match: "%[01]+" },
          { name: "constant.numeric.ic10", match: "\\b\\d+(?:\\.\\d+)?\\b" },
          { name: "support.constant.ic10", match: constantPattern },
        ],
      },
      string: {
        patterns: [stringFunctionPattern("HASH"), stringFunctionPattern("STR")],
      },
    },
  };
}

function createIcxGrammar() {
  return {
    $schema: SCHEMA,
    name: "IcX",
    scopeName: "source.icx",
    patterns: [
      { include: "#declarations" },
      { include: "#keywords" },
      { include: "#deviceAccess" },
      { include: "#extendedConstants" },
      { include: "#branchTarget" },
      { include: "#labels" },
      { include: "source.ic10" },
      { include: "#functions" },
      { include: "#strings" },
      { include: "#punctuation" },
      { include: "#operators" },
    ],
    repository: {
      declarations: {
        patterns: [
          {
            match: "\\b(const)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "storage.type.variable.icx" },
              2: { name: "variable.other.declaration.ic10" },
            },
          },
          {
            match: "\\b(var)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "storage.type.variable.icx" },
              2: { name: "variable.other.declaration.icx" },
            },
          },
          {
            match: "\\b(housing|remote)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "keyword.declaration.housing.icx" },
              2: { name: "entity.name.type.housing.icx" },
            },
          },
          {
            match: "\\b(use)\\s+((?:alias|comment|defines)(?:\\s+(?:alias|comment|defines))*)\\b",
            captures: {
              1: { name: "keyword.control.directive.icx" },
              2: { name: "keyword.other.directive.icx" },
            },
          },
          {
            match: "\\b(for)\\s+([A-Za-z_][A-Za-z0-9_]*)\\s+(in)\\s+(?:(reverse)\\s+)?([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "keyword.control.icx" },
              2: { name: "variable.other.declaration.icx" },
              3: { name: "keyword.control.icx" },
              4: { name: "keyword.control.icx" },
              5: { name: "variable.other.icx" },
            },
          },
          {
            match: "\\b(func)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "keyword.declaration.function.icx" },
              2: { name: "entity.name.function.icx" },
            },
          },
        ],
      },
      keywords: {
        patterns: [
          {
            name: "keyword.control.icx",
            match:
              "\\b(if|else|endif|while|endwhile|for|endfor|break|continue|func|begin|end|return|via|in|reverse|loop|debug)\\b",
          },
          { name: "storage.modifier.shared.icx", match: "\\bshared\\b(?=\\s+var\\b)" },
          { name: "constant.language.boolean.icx", match: "\\b(true|false)\\b" },
          {
            name: "constant.language.batch.icx",
            match: "\\b(Average|Sum|Minimum|Maximum|Count)\\b",
          },
        ],
      },
      deviceAccess: {
        patterns: [
          {
            match: "(\\.)([A-Za-z_][A-Za-z0-9_]*)",
            captures: {
              1: { name: "punctuation.accessor.icx" },
              2: { name: "support.function.property.icx" },
            },
          },
        ],
      },
      extendedConstants: {
        patterns: [
          { name: "constant.numeric.hex.ic10", match: "\\$[0-9a-fA-F_]+" },
          { name: "constant.numeric.binary.ic10", match: "%[01_]+" },
          {
            name: "constant.numeric.ic10",
            match: "\\b(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?\\b",
          },
        ],
      },
      branchTarget: {
        patterns: [
          {
            match: "\\b(j|jal)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
            captures: {
              1: { name: "entity.name.function.ic10" },
              2: { name: "entity.name.tag.ic10" },
            },
          },
        ],
      },
      labels: {
        patterns: [{ name: "entity.name.tag.ic10", match: "^\\s*[A-Za-z_][A-Za-z0-9_]*\\s*:" }],
      },
      functions: {
        patterns: [
          {
            name: "support.function.builtin.icx",
            match: "\\b(batch|network|isNaN|isNumber|isConnected|canRead|canWrite)\\b(?=\\s*\\()",
          },
          {
            name: "entity.name.function.icx",
            match: "\\b[A-Za-z_][A-Za-z0-9_]*\\b(?=\\s*\\()",
          },
        ],
      },
      strings: {
        patterns: [
          {
            name: "string.quoted.double.icx",
            begin: '"',
            end: '"',
            patterns: [{ name: "constant.character.escape.icx", match: "\\\\." }],
          },
          {
            name: "string.quoted.single.icx",
            begin: "'",
            end: "'",
            patterns: [{ name: "constant.character.escape.icx", match: "\\\\." }],
          },
        ],
      },
      punctuation: {
        patterns: [{ name: "punctuation.definition.array.brackets.icx", match: "\\[|\\]" }],
      },
      operators: {
        patterns: [
          {
            name: "keyword.operator.icx",
            match: "==|!=|>=|<=|&&|\\|\\||\\+\\+|--|\\+=|-=|\\*=|/=|%=|<<|>>|[+\\-*/%<>=!~&|^]",
          },
        ],
      },
    },
  };
}

function writeGrammar(filename, grammar) {
  fs.writeFileSync(path.join(ROOT, "syntaxes", filename), `${JSON.stringify(grammar, null, 2)}\n`);
}

writeGrammar("ic10.tmLanguage.json", createIc10Grammar());
writeGrammar("icx.tmLanguage.json", createIcxGrammar());

console.log(
  `Generated IC10 and IcX grammars with ${Object.keys(INSTRUCTIONS).length} instructions and ${Object.keys(CONSTS).length} constants`,
);
