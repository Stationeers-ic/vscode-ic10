// Generator script for TextMate grammar
// Generates ic10.tmLanguage.json from @stationeers-ic/ic10 package data
// Run with: node tools/generate-grammar.js

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONSTS, INSTRUCTIONS } = require("@stationeers-ic/ic10");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");

// Get all instruction names
const instructionNames = Object.keys(INSTRUCTIONS).sort();

// Get all constant names
const constantNames = Object.keys(CONSTS).sort();

// Build instruction pattern
const instructionPattern = `\\b(${instructionNames.join("|")})\\b`;

// Build constant pattern - escape dots for regex
const constantPattern = `\\b(${constantNames.map((k) => k.replace(/\./g, "\\.")).join("|")})\\b`;

// Build grammar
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
          beginCaptures: {
            0: { name: "punctuation.definition.comment.ic10" },
          },
          end: "$",
          name: "comment.line.number-sign.ic10",
        },
      ],
    },
    entity: {
      patterns: [
        {
          name: "entity.name.function.ic10",
          match: instructionPattern,
        },
        {
          name: "entity.name.tag.ic10",
          match: "^\\s*\\w+\\s*:",
        },
      ],
    },
    variable: {
      patterns: [
        {
          name: "variable.parameter.ic10",
          match: "\\b(r\\d{1,2}|sp|ra)\\b",
        },
        {
          name: "variable.parameter.ic10",
          match: "\\b(d[0-5]|db)\\b",
        },
      ],
    },
    constant: {
      patterns: [
        {
          name: "constant.numeric.hex.ic10",
          match: "\\$[0-9a-fA-F]+",
        },
        {
          name: "constant.numeric.binary.ic10",
          match: "%[01]+",
        },
        {
          name: "constant.numeric.ic10",
          match: "\\b\\d+(\\.\\d+)?\\b",
        },
        {
          name: "support.constant.ic10",
          match: constantPattern,
        },
      ],
    },
    string: {
      patterns: [
        {
          name: "string.quoted.double.hash.ic10",
          match: 'HASH\\("[^"]*"\\)',
        },
        {
          name: "string.quoted.double.str.ic10",
          match: 'STR\\("[^"]*"\\)',
        },
      ],
    },
  },
};

// Write grammar file
const outputPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
fs.writeFileSync(outputPath, JSON.stringify(grammar, null, 2));

console.log("Generated grammar with:");
console.log(`  - ${instructionNames.length} instructions`);
console.log(`  - ${constantNames.length} constants`);
console.log(`  Written to: ${outputPath}`);
