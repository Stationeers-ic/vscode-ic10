// Test script for TextMate grammar patterns - runs without VS Code
// Usage: node test-grammar.js

const fs = require("fs");
const path = require("path");

// Sample IC10 code to test
const sampleCode = `# IC10 Test File
# This file is used to test the VS Code extension

alias Sensor d0
alias Lights d1

alias RoomOccupied r0
alias LightState r1

main:
    yield
    l RoomOccupied Sensor Activate
    s Lights On RoomOccupied
    j main
`;

// Load grammar
const grammarPath = path.join(__dirname, "syntaxes", "ic10.tmLanguage.json");
const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

console.log("=== TextMate Grammar Pattern Test ===\n");
console.log("Grammar:", grammar.name);
console.log("Scope:", grammar.scopeName);
console.log("");

// Convert TM patterns to regex
function patternToRegex(pattern) {
  if (pattern.match) {
    return new RegExp(pattern.match, "g");
  }
  return null;
}

// Test patterns from repository
console.log("=== Repository Patterns ===\n");

const repo = grammar.repository;

// Comments
if (repo.comments) {
  const pattern = repo.comments.patterns[0];
  const regex = new RegExp(pattern.begin + ".*$", "gm");
  console.log("COMMENTS pattern:", pattern.begin);
}

// Entity (instructions + labels)
if (repo.entity) {
  console.log("\nENTITY patterns:");
  for (const p of repo.entity.patterns) {
    if (p.match) {
      console.log("  -", p.name, ":", p.match.substring(0, 80) + "...");
    }
  }
}

// Variable (registers + devices)
if (repo.variable) {
  console.log("\nVARIABLE patterns:");
  for (const p of repo.variable.patterns) {
    if (p.match) {
      console.log("  -", p.name, ":", p.match);
    }
  }
}

// Constant
if (repo.constant) {
  console.log("\nCONSTANT patterns:");
  for (const p of repo.constant.patterns) {
    if (p.match) {
      console.log("  -", p.name, ":", p.match);
    }
  }
}

// String
if (repo.string) {
  console.log("\nSTRING patterns:");
  for (const p of repo.string.patterns) {
    if (p.match) {
      console.log("  -", p.name, ":", p.match);
    }
  }
}

console.log("\n=== Tokenizing Sample Code ===\n");

const lines = sampleCode.split("\n");

for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
  const line = lines[lineIdx];

  if (line.trim() === "") {
    console.log(`${lineIdx + 1}: (empty)`);
    continue;
  }

  console.log(`${lineIdx + 1}: ${line}`);

  // Test each pattern
  const tokens = [];

  // Check for comments
  const commentMatch = line.match(/#.*/);
  if (commentMatch) {
    tokens.push({
      start: line.indexOf(commentMatch[0]),
      text: commentMatch[0],
      type: "comment",
      scope: "comment.line.number-sign.ic10",
    });
  }

  // Check for label definition
  const labelMatch = line.match(/^\s*(\w+)\s*:/);
  if (labelMatch) {
    tokens.push({
      start: 0,
      text: line.trim(),
      type: "label",
      scope: "entity.name.tag.ic10",
    });
  }

  // Check for instructions
  const instrRegex = /\b(abs|acos|add|alias|and|asin|atan|atan2|bap|bapal|bapz|bapzal|bdns|bdnsal|bdnvl|bdnvs|bdse|bdseal|beq|beqal|beqz|beqzal|bge|bgeal|bgez|bgezal|bgt|bgtal|bgtz|bgtzal|ble|bleal|blez|blezal|blt|bltal|bltz|bltzal|bna|bnaal|bnan|bnaz|bnazal|bne|bneal|bnez|bnezal|brap|brapz|brdns|brdse|breq|breqz|brge|brgez|brgt|brgtz|brle|brlez|brlt|brltz|brna|brnan|brnaz|brne|brnez|ceil|clr|clrd|cos|define|div|exp|ext|floor|get|getd|hcf|ins|j|jal|jr|l|lb|lbn|lbns|lbs|ld|lerp|log|lr|ls|max|min|mod|move|mul|nor|not|or|peek|poke|pop|pow|push|put|putd|rand|rmap|round|s|sap|sapz|sb|sbn|sbs|sd|sdns|sdse|select|seq|seqz|sge|sgez|sgt|sgtz|sin|sla|sle|sleep|slez|sll|slt|sltz|sna|snan|snanz|snaz|sne|snez|sqrt|sra|srl|ss|sub|tan|trunc|xor|yield)\b/g;
  let match;
  while ((match = instrRegex.exec(line)) !== null) {
    // Don't add if it's part of a comment
    if (!commentMatch || match.index < line.indexOf(commentMatch[0])) {
      tokens.push({
        start: match.index,
        text: match[0],
        type: "instruction",
        scope: "entity.name.function.ic10",
      });
    }
  }

  // Check for registers
  const regRegex = /\b(r\d+|sp|ra)\b/g;
  while ((match = regRegex.exec(line)) !== null) {
    tokens.push({
      start: match.index,
      text: match[0],
      type: "register",
      scope: "variable.parameter.ic10",
    });
  }

  // Check for devices
  const devRegex = /\b(d\d|db)\b/g;
  while ((match = devRegex.exec(line)) !== null) {
    tokens.push({
      start: match.index,
      text: match[0],
      type: "device",
      scope: "variable.parameter.ic10",
    });
  }

  // Check for properties
  const propRegex = /\b(activate|on|off|pressure|temperature|power|setting|output|input|ratio|volume|color|error|mode|lock|open|idle|rpm|harvest|plant|fuel|charge|combustion|filtration|flush|forcewrite|exportcount|importcount|linenumber|elevatorlevel|elevatorspeed|solarangle|solarirradiance|signalid|signalstrength|wattsreachingcontact|requiredpower|returnfuelcost|recipehash|requesthash|prefabhash|totalmoles|velocitymagnitude|contents|completionratio|maximum|minimum|settingoutput|pressureoutput|temperatureoutput|combustionoutput|ratiooutput|output2|input2|airrelease|bpm|horizontal|vertical|interrogationprogress|nextweathereventtime|targetpadindex|targetx|targety|targetz|positionx|positiony|positionz|sizex|sizez|soundalert|stress|damage|efficiency|health|mature|growth|quantity|maxquantity|seeding|sortingclass|collectablegoods|reagents|occupanthash|occupied|chargeratio|poweractual|powergeneration|powerpotential|pressureair|pressureexternal|pressureinternal|pressuresetting|temperatureexternal|temperatureinput|temperaturesetting|pressurinput|temperatureinput|combustioninput|combustionlimiter|ratio carbondioxide|ratio nitrogen|ratio oxygen|ratio volatiles|ratio water|channel[0-7]|average|sum)\b/gi;
  while ((match = propRegex.exec(line)) !== null) {
    // Don't add if already matched as instruction or in comment
    if (!commentMatch || match.index < line.indexOf(commentMatch[0])) {
      const isInstr = tokens.some(
        (t) => t.type === "instruction" && t.start === match.index
      );
      if (!isInstr) {
        tokens.push({
          start: match.index,
          text: match[0],
          type: "property",
          scope: "keyword.other.property.ic10",
        });
      }
    }
  }

  // Check for numbers
  const numRegex = /\b\d+(\.\d+)?\b|\$[0-9a-fA-F]+|%[01]+/g;
  while ((match = numRegex.exec(line)) !== null) {
    tokens.push({
      start: match.index,
      text: match[0],
      type: "number",
      scope: "constant.numeric.ic10",
    });
  }

  // Check for strings (HASH, STR)
  const strRegex = /(HASH|STR)\("[^"]*"\)/g;
  while ((match = strRegex.exec(line)) !== null) {
    tokens.push({
      start: match.index,
      text: match[0],
      type: "string",
      scope: "string.quoted.double.ic10",
    });
  }

  // Sort tokens by position
  tokens.sort((a, b) => a.start - b.start);

  // Remove duplicates (same start position)
  const uniqueTokens = [];
  for (const t of tokens) {
    if (!uniqueTokens.some((ut) => ut.start === t.start)) {
      uniqueTokens.push(t);
    }
  }

  // Print tokens
  for (const t of uniqueTokens) {
    console.log(`    [${t.type}] "${t.text}" (${t.scope})`);
  }
  console.log("");
}

console.log("=== Summary ===\n");
console.log("Expected token types:");
console.log("  - Comments (#...): Gray");
console.log("  - Instructions (alias, l, s, j, yield): Magenta");
console.log("  - Labels (main:): Yellow");
console.log("  - Registers (r0, r1): Cyan");
console.log("  - Devices (d0, d1): Green");
console.log("  - Properties (Activate, On): Light Red");
console.log("  - Numbers: Blue");
console.log("  - Strings (HASH(), STR()): Green");
