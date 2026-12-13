import { describe, expect, test } from "bun:test";
import type { EnvSchema } from "@stationeers-ic/ic10";
import { getNetworksForChip } from "../../src/debug/network";

describe("Debug network visibility", () => {
  test("includes networks for integrated-chip devices such as Filtration", () => {
    const env = {
      version: 1,
      chips: [{ id: 1, code: "yield" }],
      devices: [
        {
          id: 1,
          PrefabName: "StructureFiltration",
          chip: 1,
          ports: [{ port: "Pipe Input", network: "gas" }],
        },
      ],
      networks: [{ id: "gas", type: "pipe", props: [{ name: "Channel0", value: 42 }] }],
    } as EnvSchema;

    expect(getNetworksForChip(env, 1)).toEqual([{ networkId: "gas", props: { Channel0: 42 } }]);
  });
});
