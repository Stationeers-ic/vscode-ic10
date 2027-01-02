// Cached, execution-free instruction operand rules derived from instruction argument descriptors.
import { instructions } from "@stationeers-ic/ic10";
import { type ArgCalc, INSTRUCTION_ARG_CALCS } from "@stationeers-ic/icx/lsp/ic10-shared";

export { type ArgCalc, INSTRUCTION_ARG_CALCS };

export interface InstructionArgRule {
  name?: string;
  canBeAlias: boolean;
  canBeDefine: boolean;
  canBeConst: boolean;
  canBeLabel: boolean;
}

const rulesCache = new Map<string, InstructionArgRule[]>();

function fallbackRule(calc: ArgCalc | undefined): InstructionArgRule {
  switch (calc) {
    case "registerLink":
      return { canBeAlias: true, canBeDefine: false, canBeConst: false, canBeLabel: false };
    case "devicePin":
    case "devicePinOrId":
    case "deviceId":
      return { canBeAlias: true, canBeDefine: false, canBeConst: false, canBeLabel: false };
    case "logic":
    case "logicSlot":
    case "logicBatchMethod":
    case "logicReagentMode":
      return { canBeAlias: true, canBeDefine: true, canBeConst: true, canBeLabel: false };
    default:
      return { canBeAlias: true, canBeDefine: true, canBeConst: true, canBeLabel: true };
  }
}

export function getInstructionArgCalcs(instruction: string): ArgCalc[] {
  return INSTRUCTION_ARG_CALCS.get(instruction.toLowerCase()) ?? [];
}

export function getInstructionArgRules(instruction: string): InstructionArgRule[] {
  const key = instruction.toLowerCase();
  const cached = rulesCache.get(key);
  if (cached) return cached;

  const calcs = getInstructionArgCalcs(key);
  let result: InstructionArgRule[] | undefined;

  try {
    const entries = Object.entries(instructions) as Array<
      [string, { prototype?: { argumentList?: () => Array<Record<string, unknown>> } } | undefined]
    >;
    const cls = entries.find(([name]) => name.toLowerCase() === key)?.[1];
    if (cls?.prototype && typeof cls.prototype.argumentList === "function") {
      const list = cls.prototype.argumentList();
      if (Array.isArray(list) && list.length > 0) {
        result = list.map((item, index) => ({
          name: typeof item?.name === "string" ? item.name : undefined,
          canBeAlias: Boolean(item?.canBeAlias ?? fallbackRule(calcs[index]).canBeAlias),
          canBeDefine: Boolean(item?.canBeDefine ?? false),
          canBeConst: Boolean(item?.canBeConst ?? false),
          canBeLabel: Boolean(item?.canBeLabel ?? false),
        }));
      }
    }
  } catch {
    // Fall back to calculator-kind defaults below.
  }

  if (!result) {
    const count = Math.max(calcs.length, key === "alias" || key === "define" ? 2 : calcs.length);
    result = Array.from({ length: count }, (_, index) => fallbackRule(calcs[index]));
  }

  rulesCache.set(key, result);
  return result;
}
