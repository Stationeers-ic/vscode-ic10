import * as assert from "node:assert";
import * as vscode from "vscode";

suite("Extension Test Suite", () => {
  vscode.window.showInformationMessage("Start all tests.");

  test("Extension should be present", () => {
    assert.ok(vscode.extensions.getExtension("stationeers-ic.vscode-ic10"));
  });

  test("Should register ic10 language", async () => {
    const languages = await vscode.languages.getLanguages();
    assert.ok(languages.includes("ic10"));
  });

  test("Should open .ic10 file", async () => {
    const doc = await vscode.workspace.openTextDocument({
      language: "ic10",
      content: "# Test\nalias r0 d0\nl r0 d0 Activate",
    });
    assert.strictEqual(doc.languageId, "ic10");
  });
});
