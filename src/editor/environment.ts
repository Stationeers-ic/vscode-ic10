type EnvironmentChip = Record<string, unknown> & { id: number };

type EnvironmentWithChips = {
  chips?: EnvironmentChip[];
};

function chipFiles(environment: EnvironmentWithChips): Map<number, string | undefined> {
  return new Map(
    (environment.chips ?? []).map((chip) => [chip.id, typeof chip.file === "string" ? chip.file : undefined]),
  );
}

export function haveSameChipFiles(left: EnvironmentWithChips, right: EnvironmentWithChips): boolean {
  const leftFiles = chipFiles(left);
  const rightFiles = chipFiles(right);
  if (leftFiles.size !== rightFiles.size) return false;

  for (const [id, file] of leftFiles) {
    if (!rightFiles.has(id) || rightFiles.get(id) !== file) return false;
  }
  return true;
}

export function restoreChipFilePaths(environment: EnvironmentWithChips, current: EnvironmentWithChips): void {
  const currentFiles = chipFiles(current);
  for (const chip of environment.chips ?? []) {
    if (chip.code === undefined) continue;
    chip.file = chip.file ?? currentFiles.get(chip.id) ?? `chip${chip.id}.ic10`;
    delete chip.code;
  }
}
