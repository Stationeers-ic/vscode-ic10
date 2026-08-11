#!/usr/bin/env node

/**
 * Downloads ic-env.schema.json from @stationeers-ic/ic10 GitHub
 * and replaces "code" with "file" in chip schema for our format
 */

const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");

const SCHEMA_URL = "https://raw.githubusercontent.com/Stationeers-ic/ic10/refs/heads/main/src/Schemas/env.schema.json";
const outputPath = path.join(__dirname, "..", "schemas", "ic-env.schema.json");

function fetch(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(data));
      })
      .on("error", reject);
  });
}

async function main() {
  try {
    console.log("Downloading schema from GitHub...");
    const raw = await fetch(SCHEMA_URL);
    const schema = JSON.parse(raw);

    // Replace "code" with "file" in chip schema
    if (schema.properties?.chips?.items?.properties?.code) {
      schema.properties.chips.items.properties.code = undefined;
      schema.properties.chips.items.properties.file = {
        type: "string",
        description: "Path to IC10 code file (relative to this JSON file)",
      };
    }

    // Add meta field for editor metadata
    schema.properties.meta = {
      type: "string",
      description: "Base64-encoded editor metadata (node positions, viewport state)",
    };

    // Ensure schemas directory exists
    const schemasDir = path.dirname(outputPath);
    if (!fs.existsSync(schemasDir)) {
      fs.mkdirSync(schemasDir, { recursive: true });
    }

    // Write schema file
    fs.writeFileSync(outputPath, `${JSON.stringify(schema, null, 2)}\n`);
    console.log(`✓ Generated ${path.relative(process.cwd(), outputPath)}`);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

main();
