import * as path from "node:path";
import { runTests } from "@vscode/test-electron";

async function main() {
  try {
    const extensionDevelopmentPath = path.resolve(__dirname, "../../");
    const extensionTestsPath = path.resolve(__dirname, "./suite/index");

    // Try to run tests with VS Code
    // This will download VS Code if not cached
    console.log("Starting VS Code test runner...");
    console.log(`Extension path: ${extensionDevelopmentPath}`);
    console.log(`Tests path: ${extensionTestsPath}`);

    await runTests({
      extensionDevelopmentPath,
      extensionTestsPath,
      launchArgs: [
        "--disable-extensions", // Disable other extensions for cleaner test
        "--disable-gpu", // Disable GPU acceleration
      ],
    });
  } catch (err) {
    console.error("Failed to run tests:", err);
    console.error("\nIf the test fails due to network issues, you can:");
    console.error("1. Run 'npm run open' to manually test the extension");
    console.error("2. Run 'npm run test:simple' for basic validation");
    process.exit(1);
  }
}

main();
