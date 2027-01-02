export interface OrderPropertiesOptions {
  pinned: ReadonlySet<string> | readonly string[];
  hasData: (name: string) => boolean;
}

export interface OrderedProperties<T> {
  pinned: T[];
  populated: T[];
  unpopulated: T[];
}

export const INTERNAL_LOGIC_NAMES: ReadonlySet<string> = new Set(["PrefabHash"]);

export function propertyHasData(currentProps: ReadonlyMap<string, number>, name: string): boolean {
  return !INTERNAL_LOGIC_NAMES.has(name) && currentProps.has(name);
}

export function orderProperties<T extends { name: string }>(
  logics: readonly T[],
  options: OrderPropertiesOptions,
): OrderedProperties<T> {
  const pinnedSet = options.pinned instanceof Set ? options.pinned : new Set(options.pinned);
  const pinned: T[] = [];
  const populated: T[] = [];
  const unpopulated: T[] = [];

  for (const logic of logics) {
    if (pinnedSet.has(logic.name)) {
      pinned.push(logic);
    } else if (options.hasData(logic.name)) {
      populated.push(logic);
    } else {
      unpopulated.push(logic);
    }
  }

  return { pinned, populated, unpopulated };
}
