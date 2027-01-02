// Pure decision helper for lazy LSP client startup (unit-testable without vscode module).
export function shouldStartLanguageClient(
  languageId: string,
  openLanguageIds: Iterable<string>,
  alreadyStarted = false,
): boolean {
  if (alreadyStarted) return false;
  for (const openId of openLanguageIds) {
    if (openId === languageId) return true;
  }
  return false;
}
