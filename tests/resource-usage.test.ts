import { describe, expect, test } from "bun:test";
import type { GeneratedOutput, ResourceUsage } from "@stationeers-ic/icx";
import {
  renderResourceUsage,
  resourceColor,
  resourceUsageDocument,
  type ResourceUsageLabels,
} from "../src/icx/resource-usage";

const labels: ResourceUsageLabels = {
  lines: "Lines",
  registers: "Registers",
  stack: "Stack",
  free: (count) => `${count} free`,
};

function usage(used: number, limit = 100): ResourceUsage {
  return { used, limit, remaining: limit - used };
}

function output(name: string, used: number): GeneratedOutput {
  return {
    name,
    memUsage: { lines: usage(used), registers: usage(used), stack: usage(used) },
  } as GeneratedOutput;
}

describe("IcX resource usage sidebar", () => {
  test("uses remaining capacity for the requested color thresholds", () => {
    expect(resourceColor(usage(50))).toBe("safe");
    expect(resourceColor(usage(0))).toBe("safe");
    expect(resourceColor(usage(51))).toBe("warning");
    expect(resourceColor(usage(75))).toBe("warning");
    expect(resourceColor(usage(76))).toBe("danger");
    expect(resourceColor(usage(98))).toBe("danger");
    expect(resourceColor(usage(99))).toBe("critical");
    expect(resourceColor(usage(100))).toBe("critical");
    expect(resourceColor(usage(101))).toBe("critical");
    expect(resourceColor(usage(0, 0))).toBe("critical");
  });

  test("renders three thin progress bars per housing", () => {
    const html = renderResourceUsage([output("Main", 50), output("Storage <backup>", 99)], labels);
    expect(html.match(/role="progressbar"/g)).toHaveLength(6);
    expect(html.match(/class="metric"/g)).toHaveLength(6);
    expect(html).toContain("<h2>Main</h2>");
    expect(html).toContain("<h2>Storage &lt;backup&gt;</h2>");
    expect(html).toContain("usage-bar__fill--safe");
    expect(html).toContain("usage-bar__fill--critical");
    expect(html).toContain('style="width: 50%"');
    expect(html).toContain('style="width: 99%"');
    expect(html).toContain("50 / 100");
    expect(html).toContain("1 free");
  });

  test("renders yellow and red ranges and a scriptless themed document", () => {
    const html = resourceUsageDocument(renderResourceUsage([output("Main", 75), output("Other", 76)], labels));
    expect(html).toContain("usage-bar__fill--warning");
    expect(html).toContain("usage-bar__fill--danger");
    expect(html).toContain("height: 4px");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("var(--vscode-sideBar-background)");
    expect(html).not.toContain("<script");
  });
});
