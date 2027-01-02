export type PinAliases = Record<string, string[]>;

const PIN_TARGET_PATTERN = /^d[0-5]$/i;

function stripComment(line: string): string {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && line[i - 1] !== "\\") {
      inQuotes = !inQuotes;
    } else if (char === "#" && !inQuotes) {
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * Extracts current d0–d5 device-pin aliases from IC10 source.
 * Only pins with at least one alias are present in the returned map.
 */
export function extractPinAliases(code: string): PinAliases {
  const pinMap = new Map<string, string[]>();
  const pinByAlias = new Map<string, string>();

  for (const rawLine of code.split(/\r?\n/)) {
    const line = stripComment(rawLine).trim();
    if (!line) continue;
    const tokens = line.split(/\s+/);
    if (tokens[0]?.toLowerCase() !== "alias" || tokens.length < 3) continue;

    const aliasName = tokens[1];
    if (!aliasName) continue;

    const previousPin = pinByAlias.get(aliasName);
    if (previousPin) {
      const remaining = pinMap.get(previousPin)?.filter((name) => name !== aliasName) ?? [];
      if (remaining.length > 0) pinMap.set(previousPin, remaining);
      else pinMap.delete(previousPin);
    }

    const target = tokens[2];
    if (!PIN_TARGET_PATTERN.test(target)) {
      pinByAlias.delete(aliasName);
      continue;
    }

    const pin = target.toLowerCase();
    const names = pinMap.get(pin) ?? [];
    names.push(aliasName);
    pinMap.set(pin, names);
    pinByAlias.set(aliasName, pin);
  }

  const result: PinAliases = {};
  for (const [pin, names] of pinMap) {
    if (names.length > 0) result[pin] = names;
  }
  return result;
}
