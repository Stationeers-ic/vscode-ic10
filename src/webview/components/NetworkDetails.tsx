import { Logics } from "@stationeers-ic/ic10";

import { NETWORK_CHANNELS, NETWORK_TYPES } from "../constants";
import { useEditorStore } from "../store";
import "./SidePanel.css";

interface NetworkDetailsProps {
  networkId: string;
}

export function NetworkDetails({ networkId }: NetworkDetailsProps) {
  const builder = useEditorStore((s) => s.builder);
  const _version = useEditorStore((s) => s.version);
  const updateNetwork = useEditorStore((s) => s.updateNetwork);
  const setNetworkChannel = useEditorStore((s) => s.setNetworkChannel);
  const removeNetwork = useEditorStore((s) => s.removeNetwork);

  const network = builder.Networks.get(networkId);
  const connectedDevices = network ? Array.from(network.devices) : [];

  if (!network) {
    return <div style={{ color: "var(--vscode-descriptionForeground)" }}>Network not found</div>;
  }

  const typeInfo = NETWORK_TYPES.find((t) => t.value === network.type) || NETWORK_TYPES[0];

  return (
    <div className="network-details">
      <div>
        <label htmlFor="network-id" className="network-details__field-label">
          Network ID:
        </label>
        <input
          id="network-id"
          type="text"
          value={network.id}
          onChange={(e) => updateNetwork(network.id, { id: e.target.value })}
          className="text-input"
        />
      </div>

      <div>
        <label htmlFor="network-type" className="network-details__field-label">
          Type:
        </label>
        <div className="network-details__type-row">
          <div className="network-details__type-dot" style={{ backgroundColor: typeInfo.color }} />
          <select
            id="network-type"
            value={network.type}
            onChange={(e) => updateNetwork(network.id, { type: e.target.value })}
            className="select-input"
            style={{ flex: 1 }}
          >
            {NETWORK_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="network-details__channels">
        <span className="network-details__devices-header">Channels:</span>
        <div className="network-details__channels-hint">
          Initial values for <code>d0:0 Channel0</code>–<code>Channel7</code>. Leave a field empty to use the game
          default.
        </div>
        <div className="network-details__channel-list">
          {NETWORK_CHANNELS.map((channelName, channel) => {
            const logicValue = Logics.getByKey(channelName);
            const value = logicValue === undefined ? undefined : network.chanels.get(logicValue);
            const inputId = `network-channel-${channel}`;

            return (
              <div key={channelName} className="network-details__channel">
                <label htmlFor={inputId}>{channelName}</label>
                <input
                  id={inputId}
                  type="number"
                  step="any"
                  value={value ?? ""}
                  placeholder="Not set"
                  onChange={(event) => {
                    if (event.target.value === "") {
                      setNetworkChannel(network.id, channel, null);
                    } else if (Number.isFinite(event.target.valueAsNumber)) {
                      setNetworkChannel(network.id, channel, event.target.valueAsNumber);
                    }
                  }}
                  className="prop-card__number-input"
                />
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <span className="network-details__devices-header">Connected Devices ({connectedDevices.length}):</span>
        {connectedDevices.length === 0 ? (
          <div className="network-details__field-label" style={{ padding: "8px" }}>
            No devices connected
          </div>
        ) : (
          <div className="flex-col-gap-sm">
            {connectedDevices.map((device) => (
              <button
                key={device.id}
                type="button"
                className="network-details__device-btn"
                onClick={() => useEditorStore.getState().setSelectedNode(`device-${device.id}`)}
              >
                <div className="network-details__device-name">{device.rawData.PrefabName}</div>
                <div className="network-details__device-id">ID: {device.id}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn-danger"
        onClick={() => {
          if (
            connectedDevices.length > 2 &&
            !window.confirm(`Delete network "${network.id}" and all connections of ${connectedDevices.length} devices?`)
          ) {
            return;
          }
          if (removeNetwork(network.id)) {
            useEditorStore.getState().setSelectedNode(null);
          }
        }}
      >
        Delete Network
      </button>
    </div>
  );
}
