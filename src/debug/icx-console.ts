import { CONSTS, crc32, stringToCode } from "@stationeers-ic/ic10";
import type { Expression, IcxConsoleEvent } from "@stationeers-ic/icx";

import type { IcxDebugVariableValue } from "../icx/output";

export interface IcxConsoleOutput {
  level: "log" | "warn" | "error";
  text: string;
  sourcePath: string;
  line: number;
  column: number;
}

interface ConsoleRuntime {
  getIcxVariableValue(expression: string): IcxDebugVariableValue | undefined;
  getRegisters(): Record<string, number>;
  getDevices(): Record<string, Record<string, unknown>>;
  getAliases(): Record<string, string>;
  getDefines(): Record<string, { type: string; value: string }>;
}

type ConsoleValue = {
  value: unknown;
  shared?: string;
};

const constants = CONSTS as Record<string, number>;

export function evaluateIcxConsoleEvent(
  event: IcxConsoleEvent & { constants?: Record<string, string> },
  sourcePath: string,
  source: string,
  runtime: ConsoleRuntime,
): IcxConsoleOutput {
  const evaluator = new IcxConsoleEvaluator(source, runtime, event.constants ?? {});
  const values = event.arguments.map((argument) => evaluator.format(argument));
  const before = source.slice(0, Math.max(0, Math.min(event.span.start, source.length)));
  const lastBreak = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("\r"));
  return {
    level: event.level,
    text: values.join(" "),
    sourcePath,
    line: before.split(/\r\n|\n|\r/).length,
    column: event.span.start - lastBreak,
  };
}

class IcxConsoleEvaluator {
  constructor(
    private readonly source: string,
    private readonly runtime: ConsoleRuntime,
    private readonly eventConstants: Record<string, string>,
  ) {}

  format(expression: Expression): string {
    const result = this.evaluate(expression);
    const value = formatValue(result.value);
    return result.shared ? `[shared ${result.shared}] ${value}` : value;
  }

  private evaluate(expression: Expression): ConsoleValue {
    switch (expression.kind) {
      case "NumberLiteral":
        return { value: parseNumber(expression.raw) };
      case "StringLiteral":
        return { value: parseString(expression) };
      case "BooleanLiteral":
        return { value: expression.value };
      case "ArrayLiteral":
      case "TupleExpression":
        return { value: expression.elements.map((element) => this.evaluate(element).value) };
      case "Identifier":
        return this.evaluateIdentifier(expression.name);
      case "MemberExpression":
        return this.evaluateMember(expression);
      case "IndexExpression": {
        const object = this.evaluate(expression.object);
        const index = this.evaluate(expression.index).value;
        if (!Array.isArray(object.value) || typeof index !== "number") return { value: undefined };
        return { value: object.value[index], shared: object.shared };
      }
      case "UnaryExpression": {
        const value = this.evaluate(expression.argument).value;
        if (typeof value !== "number") return { value: undefined };
        if (expression.operator === "!") return { value: value ? 0 : 1 };
        if (expression.operator === "-") return { value: -value };
        if (expression.operator === "+") return { value };
        return { value: ~value };
      }
      case "BinaryExpression":
        return this.evaluateBinary(expression);
      case "CallExpression":
        return this.evaluateCall(expression);
      case "AssignmentExpression":
      case "UpdateExpression":
        return { value: undefined };
      default:
        return { value: undefined };
    }
  }

  private evaluateIdentifier(name: string): ConsoleValue {
    const variable = this.runtime.getIcxVariableValue(name);
    if (variable) return withMetadata(variable);
    if (Object.hasOwn(this.eventConstants, name)) return { value: parseNumber(this.eventConstants[name]!) };
    if (Object.hasOwn(constants, name)) return { value: constants[name] };
    const namedConstants: Record<string, number> = {
      pi: Math.PI,
      tau: Math.PI * 2,
      deg2rad: Math.PI / 180,
      rad2deg: 180 / Math.PI,
      nan: Number.NaN,
      pinf: Number.POSITIVE_INFINITY,
      ninf: Number.NEGATIVE_INFINITY,
    };
    if (Object.hasOwn(namedConstants, name)) return { value: namedConstants[name] };
    const registers = this.runtime.getRegisters();
    if (Object.hasOwn(registers, name)) return { value: registers[name] };
    const devices = this.runtime.getDevices();
    if (devices[name]) return { value: devices[name] };
    const alias = this.runtime.getAliases()[name];
    if (alias) {
      if (devices[alias]) return { value: devices[alias] };
      if (Object.hasOwn(registers, alias)) return { value: registers[alias] };
    }
    const define = this.runtime.getDefines()[name];
    if (define) return { value: parseNumber(define.value) };
    return { value: undefined };
  }

  private evaluateMember(expression: Extract<Expression, { kind: "MemberExpression" }>): ConsoleValue {
    if (expression.object.kind === "Identifier") {
      const fullName = `${expression.object.name}.${expression.property.name}`;
      if (Object.hasOwn(constants, fullName)) return { value: constants[fullName] };
    }
    const sourceText = this.source.slice(expression.span.start, expression.span.end);
    const variable = this.runtime.getIcxVariableValue(sourceText);
    if (variable) return withMetadata(variable);
    const object = this.evaluate(expression.object).value;
    if (Array.isArray(object) && expression.property.name === "length") return { value: object.length };
    if (object && typeof object === "object") {
      return { value: (object as Record<string, unknown>)[expression.property.name] };
    }
    return { value: undefined };
  }

  private evaluateBinary(expression: Extract<Expression, { kind: "BinaryExpression" }>): ConsoleValue {
    const left = this.evaluate(expression.left).value;
    if (expression.operator === "&&") return { value: left ? this.evaluate(expression.right).value : 0 };
    if (expression.operator === "||") return { value: left || this.evaluate(expression.right).value };
    const right = this.evaluate(expression.right).value;
    if (typeof left !== "number" || typeof right !== "number") return { value: undefined };
    switch (expression.operator) {
      case "+":
        return { value: left + right };
      case "-":
        return { value: left - right };
      case "*":
        return { value: left * right };
      case "/":
        return { value: left / right };
      case "%":
        return { value: left % right };
      case "<<":
        return { value: left << right };
      case ">>":
        return { value: left >> right };
      case "&":
        return { value: left & right };
      case "|":
        return { value: left | right };
      case "^":
        return { value: left ^ right };
      case "==":
        return { value: left === right ? 1 : 0 };
      case "!=":
        return { value: left !== right ? 1 : 0 };
      case ">":
        return { value: left > right ? 1 : 0 };
      case "<":
        return { value: left < right ? 1 : 0 };
      case ">=":
        return { value: left >= right ? 1 : 0 };
      case "<=":
        return { value: left <= right ? 1 : 0 };
      default:
        return { value: undefined };
    }
  }

  private evaluateCall(expression: Extract<Expression, { kind: "CallExpression" }>): ConsoleValue {
    if (expression.callee.kind !== "Identifier") return { value: undefined };
    const name = expression.callee.name;
    if (name === "HASH" || name === "STR") {
      const firstArgument = expression.arguments[0];
      if (!firstArgument) return { value: undefined };
      const argument = this.evaluate(firstArgument).value;
      if (typeof argument !== "string") return { value: undefined };
      return { value: name === "HASH" ? crc32(argument) : stringToCode(argument) };
    }
    const args = expression.arguments.map((argument) => this.evaluate(argument).value);
    if (!args.every((value) => typeof value === "number")) return { value: undefined };
    const values = args as number[];
    const [a = 0, b = 0, c = 0] = values;
    switch (name) {
      case "abs":
        return { value: Math.abs(a) };
      case "acos":
        return { value: Math.acos(a) };
      case "asin":
        return { value: Math.asin(a) };
      case "atan":
        return { value: Math.atan(a) };
      case "atan2":
        return { value: Math.atan2(a, b) };
      case "ceil":
        return { value: Math.ceil(a) };
      case "clamp":
        return { value: Math.min(Math.max(a, b), c) };
      case "cos":
        return { value: Math.cos(a) };
      case "exp":
        return { value: Math.exp(a) };
      case "floor":
        return { value: Math.floor(a) };
      case "lerp":
        return { value: a + (b - a) * c };
      case "log":
        return { value: Math.log(a) };
      case "max":
        return { value: Math.max(a, b) };
      case "min":
        return { value: Math.min(a, b) };
      case "pow":
        return { value: a ** b };
      case "rand":
        return { value: Math.random() };
      case "round":
        return { value: Math.round(a) };
      case "sgn":
        return { value: Math.sign(a) };
      case "sin":
        return { value: Math.sin(a) };
      case "sqrt":
        return { value: Math.sqrt(a) };
      case "tan":
        return { value: Math.tan(a) };
      case "trunc":
        return { value: Math.trunc(a) };
      default:
        return { value: undefined };
    }
  }
}

function withMetadata(result: IcxDebugVariableValue): ConsoleValue {
  return { value: result.value, shared: result.shared ? (result.housing ?? "unknown") : undefined };
}

function parseNumber(raw: string): number {
  const normalized = raw.replaceAll("_", "");
  if (normalized === "pinf") return Number.POSITIVE_INFINITY;
  if (normalized === "ninf") return Number.NEGATIVE_INFINITY;
  if (normalized === "nan") return Number.NaN;
  if (normalized.startsWith("$")) return Number.parseInt(normalized.slice(1), 16);
  if (normalized.startsWith("%")) return Number.parseInt(normalized.slice(1), 2);
  return Number(normalized);
}

function parseString(expression: Extract<Expression, { kind: "StringLiteral" }>): string {
  if (expression.raw.startsWith('"')) {
    try {
      return JSON.parse(expression.raw) as string;
    } catch {
      return expression.value;
    }
  }
  return expression.value.replace(/\\(['\\nrt])/g, (_match, escaped: string) => {
    if (escaped === "n") return "\n";
    if (escaped === "r") return "\r";
    if (escaped === "t") return "\t";
    return escaped;
  });
}

function formatValue(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `[${value.map((element) => formatNestedValue(element)).join(", ")}]`;
  return JSON.stringify(value, (_key, nested: unknown) => formatNestedValue(nested));
}

function formatNestedValue(value: unknown): unknown {
  if (typeof value === "number" && !Number.isFinite(value)) return String(value);
  return value;
}
