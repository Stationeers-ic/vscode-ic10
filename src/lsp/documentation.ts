import { INSTRUCTIONS_MAP } from "./helpers";

function parseExampleArgs(example: string): { name: string; types: string[] }[] {
  const parts = example.split(/\s+/);
  if (parts.length < 2) return [];

  const args: { name: string; types: string[] }[] = [];
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const match = part.match(/^([a-zA-Z_]\w*)?\((.+)\)$/);
    if (match) {
      const name = match[1] || `arg${i}`;
      const types = match[2].split("|").map((type) => {
        switch (type) {
          case "r?":
            return "register";
          case "num":
            return "number";
          case "d?":
            return "device";
          case "id":
            return "device id";
          case "str":
            return "string";
          default:
            return type;
        }
      });
      args.push({ name, types });
    } else if (part === "r?") {
      args.push({ name: `arg${i}`, types: ["register"] });
    } else if (part === "device" || part.startsWith("device")) {
      args.push({ name: "device", types: ["device"] });
    } else if (part === "logicType") {
      args.push({ name: "logic", types: ["logic type"] });
    } else {
      args.push({ name: part, types: ["value"] });
    }
  }
  return args;
}

export function buildInstructionMarkdown(name: string): string | null {
  const instruction = INSTRUCTIONS_MAP[name.toLowerCase()];
  if (!instruction) return null;

  const lines = [`**${instruction.name}**`, "", instruction.description, "", "```ic10", instruction.example, "```"];
  const args = parseExampleArgs(instruction.example);
  if (args.length > 0) {
    lines.push("", "**Arguments:**");
    for (const arg of args) lines.push(`- \`${arg.name}\` — ${arg.types.join(" | ")}`);
  }
  return lines.join("\n");
}
