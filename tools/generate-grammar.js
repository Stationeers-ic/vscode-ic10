// Generator script for TextMate grammars
// Generates IC10 and IcX grammars from @stationeers-ic/ic10 package data
// Run with: node tools/generate-grammar.js

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONSTS, INSTRUCTIONS } = require("@stationeers-ic/ic10");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const instructionNames = Object.keys(INSTRUCTIONS).sort();
const constantNames = Object.keys(CONSTS).sort();
const instructionPattern = `\\b(${instructionNames.join("|")})\\b`;
const constantPattern = `\\b(${constantNames.map((key) => key.replace(/\./g, "\\.")).join("|")})\\b`;

const grammar = {
  $schema: "https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json",
  name: "ic10",
  scopeName: "source.ic10",
  foldingStartMarker: "^#\\s{0,1}Section:\\s{0,}\\w+$",
  foldingStopMarker: "^#\\s{0,1}endSection$",
  patterns: [
    { include: "#comments" },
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
    entity: {
      patterns: [
        { name: "entity.name.function.ic10", match: instructionPattern },
        { name: "entity.name.tag.ic10", match: "^\\s*\\w+\\s*:" },
      ],
    },
    variable: {
      patterns: [
        { name: "variable.parameter.ic10", match: "\\b(r\\d{1,2}|sp|ra)\\b" },
        { name: "variable.parameter.ic10", match: "\\b(d[0-5]|db)\\b" },
      ],
    },
    constant: {
      patterns: [
        { name: "constant.numeric.hex.ic10", match: "\\$[0-9a-fA-F]+" },
        { name: "constant.numeric.binary.ic10", match: "%[01]+" },
        { name: "constant.numeric.ic10", match: "\\b\\d+(\\.\\d+)?\\b" },
        { name: "support.constant.ic10", match: constantPattern },
      ],
    },
    string: {
      patterns: [
        { name: "string.quoted.double.hash.ic10", match: 'HASH\\("[^"]*"\\)' },
        { name: "string.quoted.double.str.ic10", match: 'STR\\("[^"]*"\\)' },
      ],
    },
  },
};

const icxGrammar = {
  $schema: "https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json",
  name: "IcX",
  scopeName: "source.icx",
  patterns: [
    { include: "#comments" },
    { include: "#declarations" },
    { include: "#keywords" },
    { include: "#deviceAccess" },
    { include: "#functions" },
    { include: "#variables" },
    { include: "#constants" },
    { include: "#strings" },
    { include: "#punctuation" },
    { include: "#operators" },
  ],
  repository: {
    comments: {
      patterns: [{ name: "comment.line.number-sign.icx", match: "#.*$" }],
    },
    declarations: {
      patterns: [
        {
          match: "\\b(var|const)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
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
          match: "\\b(alias|define)\\s+([A-Za-z_][A-Za-z0-9_]*)\\b",
          captures: {
            1: { name: "keyword.declaration.ic10" },
            2: { name: "variable.other.declaration.icx" },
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
            "\\b(if|else|endif|while|endwhile|for|endfor|break|continue|func|begin|end|return|via|in|reverse|debug)\\b",
        },
        { name: "storage.modifier.shared.icx", match: "\\bshared\\b(?=\\s+var\\b)" },
        { name: "constant.language.boolean.icx", match: "\\b(true|false)\\b" },
        {
          name: "constant.language.ic10",
          match: "\\b(pi|tau|deg2rad|rad2deg|rgas|epsilon|nan|pinf|ninf)\\b",
        },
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
    functions: {
      patterns: [
        { name: "entity.name.function.ic10", match: instructionPattern },
        {
          name: "support.function.builtin.icx",
          match: "\\b(HASH|STR|batch|atan2|clamp|lerp|pow|sqrt)\\b(?=\\s*\\()",
        },
        {
          name: "entity.name.function.icx",
          match: "\\b[A-Za-z_][A-Za-z0-9_]*\\b(?=\\s*\\()",
        },
      ],
    },
    variables: {
      patterns: [
        { name: "variable.parameter.register.ic10", match: "\\b(r(?:1[0-7]|[0-9])|sp|ra)\\b" },
        { name: "variable.other.device.ic10", match: "\\b(d[0-5]|db|d+r\\d+)\\b" },
        { name: "entity.name.tag.ic10", match: "^\\s*[A-Za-z_]\\w*\\s*:" },
      ],
    },
    constants: {
      patterns: [
        { name: "constant.numeric.hex.ic10", match: "\\$[0-9a-fA-F_]+" },
        { name: "constant.numeric.binary.ic10", match: "%[01_]+" },
        {
          name: "constant.numeric.icx",
          match: "\\b(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?\\b",
        },
        { name: "support.constant.ic10", match: constantPattern },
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

fs.writeFileSync(path.join(ROOT, "syntaxes", "ic10.tmLanguage.json"), `${JSON.stringify(grammar, null, 2)}\n`);
fs.writeFileSync(path.join(ROOT, "syntaxes", "icx.tmLanguage.json"), `${JSON.stringify(icxGrammar, null, 2)}\n`);

console.log(
  `Generated IC10 and IcX grammars with ${instructionNames.length} instructions and ${constantNames.length} constants`,
);
