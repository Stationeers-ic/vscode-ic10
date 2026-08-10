#!/usr/bin/env bun

/**
 * Downloads device data from assets.ic10.dev and bundles it for offline use.
 * Run: bun tools/generate-devices-data.js
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");
const OUTPUT_FILE = join(DATA_DIR, "devices.json");

const DEVICES_URL = "https://assets.ic10.dev/languages/EN/devices.json";

async function downloadDevices() {
  console.log("Downloading device data from assets.ic10.dev...");

  try {
    const response = await fetch(DEVICES_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    const devices = data.data || [];

    console.log(`Downloaded ${devices.length} devices`);

    // Ensure data directory exists
    if (!existsSync(DATA_DIR)) {
      mkdirSync(DATA_DIR, { recursive: true });
    }

    // Write bundled data
    writeFileSync(OUTPUT_FILE, JSON.stringify({ data: devices }, null, 2));

    console.log(`Bundled device data to ${OUTPUT_FILE}`);

    // Print summary
    const tags = new Set();
    const hasChipCount = devices.filter((d) => d.hasChip).length;
    const hasMemoryCount = devices.filter((d) => d.hasMemory).length;

    for (const d of devices) {
      if (d.tags) {
        for (const t of d.tags) {
          tags.add(t);
        }
      }
    }

    console.log("\nSummary:");
    console.log(`  Total devices: ${devices.length}`);
    console.log(`  With chip slot: ${hasChipCount}`);
    console.log(`  With memory: ${hasMemoryCount}`);
    console.log(`  Unique tags: ${tags.size}`);
    console.log(`  Tags: ${Array.from(tags).sort().join(", ")}`);
  } catch (error) {
    console.error("Failed to download device data:", error);
    process.exit(1);
  }
}

downloadDevices();
