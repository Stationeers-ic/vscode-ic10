import { describe, expect, test } from "bun:test";
import { Builer } from "@stationeers-ic/ic10";
import { migrateLegacyConnections } from "../src/webview/logic/chain-layout";
import {
  connectPortsLogic,
  disconnectEdgeLogic,
  disconnectPortLogic,
  type NetworkData,
} from "../src/webview/logic/network-logic";
import type { ConnectionRecord } from "../src/webview/meta";

function connection(networkId: string, sourceDeviceId: number, targetDeviceId: number): ConnectionRecord {
  return {
    networkId,
    source: { deviceId: sourceDeviceId, port: "Pipe Input" },
    target: { deviceId: targetDeviceId, port: "Pipe Input" },
  };
}

function threeDeviceNetwork(): { data: NetworkData; connections: ConnectionRecord[] } {
  return {
    data: {
      networks: [{ id: "network1", type: "pipe" }],
      devices: [1, 2, 3].map((id) => ({
        id,
        ports: [{ port: "Pipe Input", network: "network1" }],
      })),
    },
    connections: [connection("network1", 1, 2), connection("network1", 2, 3)],
  };
}

describe("Webview network topology", () => {
  test("uses the selected port instead of another pipe network on the device", () => {
    const data: NetworkData = {
      networks: [{ id: "network1", type: "pipe" }],
      devices: [
        { id: 1, ports: [{ port: "Pipe Input", network: "network1" }] },
        { id: 2, ports: [{ port: "Pipe Input", network: "network1" }] },
        { id: 3 },
      ],
    };

    const result = connectPortsLogic(data, {}, [], 2, "Pipe Output", 3, "Pipe Input");

    expect(result?.data.networks.map((network) => network.id)).toEqual(["network1", "network2"]);
    expect(result?.data.devices[1].ports).toEqual([
      { port: "Pipe Input", network: "network1" },
      { port: "Pipe Output", network: "network2" },
    ]);
    expect(result?.data.devices[2].ports).toEqual([{ port: "Pipe Input", network: "network2" }]);
    expect(result?.connections[0].networkId).toBe("network2");
  });

  test("adds a connection within one network without disconnecting ports", () => {
    const { data, connections } = threeDeviceNetwork();
    const result = connectPortsLogic(data, {}, connections, 1, "Pipe Input", 3, "Pipe Input");

    expect(result?.connections).toHaveLength(3);
    expect(result?.data.devices.every((device) => device.ports?.[0].network === "network1")).toBe(true);
  });

  test("deletes only the selected edge and splits the disconnected component", () => {
    const { data, connections } = threeDeviceNetwork();
    const result = disconnectEdgeLogic(data, {}, connections, "network1", 2, "Pipe Input", 3, "Pipe Input");

    expect(result.connections).toEqual([connection("network1", 1, 2)]);
    expect(result.data.devices[2].ports?.[0].network).toBe("network2");
    expect(result.data.devices.slice(0, 2).every((device) => device.ports?.[0].network === "network1")).toBe(true);
  });

  test("disconnecting a port removes its edges without removing other devices", () => {
    const { data, connections } = threeDeviceNetwork();
    const result = disconnectPortLogic(data, {}, connections, 2, "Pipe Input");

    expect(result.data.devices[1].ports).toEqual([]);
    expect(result.connections).toHaveLength(0);
    expect(result.data.devices[0].ports?.[0].network).toBe("network1");
    expect(result.data.devices[2].ports?.[0].network).toBe("network2");
  });

  test("migrates legacy connection order into explicit edges", () => {
    const builder = Builer.from(
      JSON.stringify({
        version: 1,
        chips: [],
        networks: [{ id: "network1", type: "pipe" }],
        devices: [1, 2, 3].map((id) => ({
          id,
          PrefabName: "StructureCapsuleTankGas",
          ports: [{ port: "Pipe Input", network: "network1" }],
        })),
      }),
    );

    const connections = migrateLegacyConnections(builder, {
      network1: { 1: 1, 2: 2, 3: 3 },
    });

    expect(connections).toEqual([connection("network1", 1, 2), connection("network1", 2, 3)]);
  });
});
