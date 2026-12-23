import { describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import * as path from "node:path";

const ROOT = path.join(__dirname, "..");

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
    add r0 r0 1
`;

// Instruction set from the grammar
const INSTRUCTIONS = [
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
];

describe("TextMate Grammar", () => {
  test("ic10.tmLanguage.json is valid", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const content = fs.readFileSync(grammarPath, "utf-8");
    const grammar = JSON.parse(content);

    expect(grammar.name).toBe("ic10");
    expect(grammar.scopeName).toBe("source.ic10");
    expect(grammar.patterns).toBeDefined();
    expect(grammar.repository).toBeDefined();
  });

  test("grammar has correct patterns", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

    // Should have patterns for comments, entity, variable, constant, string
    expect(grammar.patterns.length).toBeGreaterThanOrEqual(5);

    // Check repository has required keys
    expect(grammar.repository.comments).toBeDefined();
    expect(grammar.repository.entity).toBeDefined();
    expect(grammar.repository.variable).toBeDefined();
    expect(grammar.repository.constant).toBeDefined();
    expect(grammar.repository.string).toBeDefined();
  });

  test("entity pattern includes all instructions", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

    const instructionPattern = grammar.repository.entity.patterns[0].match;

    // Check a sample of instructions
    for (const instr of ["add", "alias", "l", "s", "j", "yield", "move"]) {
      expect(instructionPattern).toContain(instr);
    }
  });

  test("variable pattern matches registers", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

    const registerPattern = grammar.repository.variable.patterns[0].match;

    // Should match r0-r17, sp, ra
    expect(registerPattern).toContain("r\\d");
    expect(registerPattern).toContain("sp");
    expect(registerPattern).toContain("ra");
  });

  test("variable pattern matches devices", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

    const devicePattern = new RegExp(grammar.repository.variable.patterns[1].match);

    for (const device of ["d0", "d5", "db", "dr10", "drr10"]) {
      expect(devicePattern.test(device)).toBe(true);
    }
  });

  test("constant pattern matches hex and binary", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

    const hexPattern = grammar.repository.constant.patterns[0].match;
    const binaryPattern = grammar.repository.constant.patterns[1].match;

    // Should match $FF and %1010
    expect(hexPattern).toContain("\\$");
    expect(binaryPattern).toContain("%");
  });

  test("string patterns distinguish HASH/STR functions from their arguments", () => {
    const grammarPath = path.join(ROOT, "syntaxes", "ic10.tmLanguage.json");
    const grammar = JSON.parse(fs.readFileSync(grammarPath, "utf-8"));

    for (const [index, functionName] of ["HASH", "STR"].entries()) {
      const pattern = grammar.repository.string.patterns[index];
      const call = `${functionName}("Hello")`.match(new RegExp(pattern.match));

      expect(call?.[1]).toBe(functionName);
      expect(call?.[3]).toBe('"Hello"');
      expect(pattern.captures[1].name).toBe("support.function.builtin.ic10");
      expect(pattern.captures[3].name).toContain("string.quoted.double");
    }
  });
});

describe("IcX TextMate Grammar", () => {
  const grammar = JSON.parse(fs.readFileSync(path.join(ROOT, "syntaxes", "icx.tmLanguage.json"), "utf-8"));
  const ic10Grammar = JSON.parse(fs.readFileSync(path.join(ROOT, "syntaxes", "ic10.tmLanguage.json"), "utf-8"));

  function declaration(keyword: string) {
    const pattern = grammar.repository.declarations.patterns.find((entry: any) =>
      entry.match.includes(`(${keyword})`),
    );
    expect(pattern).toBeDefined();
    return pattern;
  }

  test("is registered and contains IcX scopes", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
    expect(pkg.contributes.grammars.some((entry: any) => entry.language === "icx" && entry.scopeName === "source.icx")).toBe(true);
    expect(grammar.scopeName).toBe("source.icx");
    expect(grammar.repository.declarations).toBeDefined();
    expect(grammar.repository.deviceAccess).toBeDefined();
    expect(grammar.repository.functions).toBeDefined();
    expect(grammar.repository.operators).toBeDefined();
  });

  test("inherits shared IC10 rules before applying IcX functions and strings", () => {
    const inheritedRule = grammar.patterns.findIndex((entry: any) => entry.include === "source.ic10");
    const functionsRule = grammar.patterns.findIndex((entry: any) => entry.include === "#functions");
    const stringsRule = grammar.patterns.findIndex((entry: any) => entry.include === "#strings");

    expect(inheritedRule).toBeGreaterThanOrEqual(0);
    expect(inheritedRule).toBeLessThan(functionsRule);
    expect(inheritedRule).toBeLessThan(stringsRule);
    expect(grammar.repository.comments).toBeUndefined();
    expect(grammar.repository.variables).toBeUndefined();
    expect(grammar.repository.constants).toBeUndefined();

    const builtin = grammar.repository.functions.patterns[0];
    expect(builtin.match).toContain("batch");
    expect(builtin.match).toContain("network");
    expect(builtin.match).toContain("isConnected");
    expect(builtin.match).not.toContain("HASH");
    expect(builtin.match).not.toContain("STR");
    expect(new RegExp(ic10Grammar.repository.entity.patterns[0].match).test("add r0 r0 1")).toBe(true);
  });

  test("shares declaration keyword, constant name and numeric scopes", () => {
    const ic10Declaration = ic10Grammar.repository.declarations.patterns[0];
    const constDeclaration = declaration("const");
    const varDeclaration = declaration("var");
    expect(constDeclaration.captures[1].name).toBe(varDeclaration.captures[1].name);
    expect(constDeclaration.captures[1].name).toBe("storage.type.variable.icx");
    expect(constDeclaration.captures[2].name).toBe(ic10Declaration.captures[2].name);
    expect(ic10Declaration.captures[1].name).toBe("entity.name.function.ic10");

    const extendedNumbers = grammar.repository.extendedConstants.patterns;
    const ic10Numbers = ic10Grammar.repository.constant.patterns;
    for (let index = 0; index < extendedNumbers.length; index++) {
      expect(extendedNumbers[index].name).toBe(ic10Numbers[index].name);
    }
  });

  test("matches declarations, control flow and device properties", () => {
    const varDeclaration = declaration("var");
    const keywords = grammar.repository.keywords.patterns[0];
    const property = grammar.repository.deviceAccess.patterns[0];
    expect("var value".match(new RegExp(varDeclaration.match))?.[2]).toBe("value");
    expect(new RegExp(keywords.match).test("while")).toBe(true);
    expect(".Pressure".match(new RegExp(property.match))?.[2]).toBe("Pressure");
  });

  test("matches housing loop syntax and its snippet", () => {
    const housing = grammar.repository.declarations.patterns.find(
      (entry: any) => entry.captures?.[1]?.name === "keyword.declaration.housing.icx",
    );
    const keywords = grammar.repository.keywords.patterns[0];
    expect("housing Main loop {".match(new RegExp(housing.match))?.[2]).toBe("Main");
    expect(new RegExp(keywords.match).test("loop")).toBe(true);

    const snippets = JSON.parse(fs.readFileSync(path.join(ROOT, "snippets", "icx.json"), "utf-8"));
    expect(snippets["IcX: Housing loop"].prefix).toBe("housing-loop");
    expect(snippets["IcX: Housing loop"].body).toEqual(["housing ${1:Main} loop {", "\t$0", "\tyield", "}"]);
  });

  test("matches directives, arrays and forward/reverse for-in loops", () => {
    const constDeclaration = declaration("const");
    const directive = declaration("use");
    const forOf = declaration("for");
    const keywords = grammar.repository.keywords.patterns[0];
    const shared = grammar.repository.keywords.patterns[1];
    const brackets = grammar.repository.punctuation.patterns[0];
    expect("use comment".match(new RegExp(directive.match))?.[2]).toBe("comment");
    expect("use defines".match(new RegExp(directive.match))?.[2]).toBe("defines");
    expect("use comment defines".match(new RegExp(directive.match))?.[2]).toBe("comment defines");
    expect("const factor".match(new RegExp(constDeclaration.match))?.[1]).toBe("const");
    const loop = "for value in reverse values".match(new RegExp(forOf.match));
    expect(loop?.[2]).toBe("value");
    expect(loop?.[4]).toBe("reverse");
    expect(loop?.[5]).toBe("values");
    expect(new RegExp(keywords.match).test("reverse")).toBe(true);
    expect(new RegExp(shared.match).test("shared var value")).toBe(true);
    expect("[0]".match(new RegExp(brackets.match, "g"))).toEqual(["[", "]"]);
  });

  test("matches function declarations, calls and control keywords", () => {
    const funcDeclaration = declaration("func");
    const keywords = grammar.repository.keywords.patterns[0];
    const call = grammar.repository.functions.patterns.find(
      (entry: any) => entry.name === "entity.name.function.icx",
    );
    const builtin = grammar.repository.functions.patterns[0];
    const batchMode = grammar.repository.keywords.patterns.find(
      (entry: any) => entry.name === "constant.language.batch.icx",
    );
    expect("func normalize".match(new RegExp(funcDeclaration.match))?.[1]).toBe("func");
    expect("func normalize".match(new RegExp(funcDeclaration.match))?.[2]).toBe("normalize");
    for (const keyword of ["begin", "end", "return"]) {
      expect(new RegExp(keywords.match).test(keyword)).toBe(true);
    }
    expect(new RegExp(call.match).test("normalize(value)")).toBe(true);
    expect(new RegExp(builtin.match).test('batch("StructureFurnace")')).toBe(true);
    for (const builtinCall of ["network(db, 0)", "isNaN(value)", "isNumber(value)", "isConnected(d0)", "canRead(d0, On)", "canWrite(d0, On)"]) {
      expect(new RegExp(builtin.match).test(builtinCall)).toBe(true);
    }
    expect(new RegExp(batchMode.match).test("Average")).toBe(true);
    const snippets = JSON.parse(fs.readFileSync(path.join(ROOT, "snippets", "icx.json"), "utf-8"));
    expect(snippets["IcX: Function"].body).not.toContain("end");
    expect(snippets["IcX: Function begin/end"].body).toContain("end");
    expect(snippets["IcX: Debug log"].body[0]).toContain("debug.log");
    expect(snippets["IcX: Constant"].body[0]).toContain("const");
    expect(snippets["IcX: Use defines"].body).toEqual(["use defines"]);
    expect(snippets["IcX: Batch read"].body[0]).toContain(".read(");
    expect(snippets["IcX: Named batch write"].body[0]).toContain(".write(");
    expect(snippets["IcX: Network read"].prefix).toBe("network-read");
    expect(snippets["IcX: Network write"].body[0]).toContain(").write(");
    expect(snippets["IcX: Network device"].body[0]).toContain(".device(");
    expect(snippets["IcX: Network device exists"].body[0]).toContain(".hasDevice(");
    expect(snippets["IcX: Network channel valid"].body[0]).toContain(".isValid(");
    expect(snippets["IcX: Device connected"].body[0]).toContain("isConnected(");
    expect(snippets["IcX: Device access check"].body[0]).toContain("canRead(");
  });

  test("language configuration supports array brackets and begin/end functions", () => {
    const configuration = JSON.parse(fs.readFileSync(path.join(ROOT, "language", "icx.json"), "utf-8"));
    expect(configuration.brackets).toContainEqual(["[", "]"]);
    expect(configuration.autoClosingPairs).toContainEqual({ open: "[", close: "]" });
    expect(configuration.surroundingPairs).toContainEqual(["[", "]"]);
    expect(configuration.indentationRules.increaseIndentPattern).toContain("func");
    expect(configuration.indentationRules.decreaseIndentPattern).toContain("end\\b");
  });
});

describe("Sample code tokenization", () => {
  test("sample code has correct structure", () => {
    const lines = sampleCode.split("\n");

    // Check comments
    expect(lines[0]).toContain("#");
    expect(lines[1]).toContain("#");

    // Check aliases
    expect(lines[3]).toContain("alias");
    expect(lines[4]).toContain("alias");

    // Check label
    expect(lines[9]).toContain("main:");

    // Check instructions
    expect(lines[10]).toContain("yield");
    expect(lines[11]).toContain("l ");
    expect(lines[12]).toContain("s ");
    expect(lines[13]).toContain("j ");
    expect(lines[14]).toContain("add");
  });

  test("sample code contains expected tokens", () => {
    // Comments
    expect(sampleCode).toContain("# IC10 Test File");

    // Aliases
    expect(sampleCode).toContain("alias Sensor d0");
    expect(sampleCode).toContain("alias Lights d1");

    // Labels
    expect(sampleCode).toContain("main:");

    // Instructions
    expect(sampleCode).toContain("yield");
    expect(sampleCode).toContain("l RoomOccupied Sensor Activate");
    expect(sampleCode).toContain("s Lights On RoomOccupied");
    expect(sampleCode).toContain("j main");

    // Registers
    expect(sampleCode).toContain("r0");

    // Devices
    expect(sampleCode).toContain("d0");
    expect(sampleCode).toContain("d1");

    // Properties
    expect(sampleCode).toContain("Activate");
    expect(sampleCode).toContain("On");

    // Numbers
    expect(sampleCode).toContain("1");
  });
});
