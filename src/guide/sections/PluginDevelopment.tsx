import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

const manifestRows: Array<[string, string]> = [
  ["schemaVersion / apiVersion", "pluginDevManifestVersions"],
  ["id / version", "pluginDevManifestIdentity"],
  ["name / description", "pluginDevManifestText"],
  ["authors / license", "pluginDevManifestAttribution"],
  ["tags", "pluginDevManifestTags"],
  ["recommendedDevices", "pluginDevManifestDevices"],
  ["homepage", "pluginDevManifestHomepage"],
];

const contextRows: Array<[string, string]> = [
  ["device", "pluginDevContextDevice"],
  ["now / deltaMs", "pluginDevContextTime"],
  ["tick", "pluginDevContextTick"],
  ["createItem", "pluginDevContextCreateItem"],
];

const deviceRows: Array<[string, string]> = [
  ["device.props", "pluginDevApiProps"],
  ["device.slots", "pluginDevApiSlots"],
  ["device.memory", "pluginDevApiMemory"],
  ["device.reagents", "pluginDevApiReagents"],
  ["device.network", "pluginDevApiNetwork"],
  ["device.ports", "pluginDevApiPorts"],
];

export const PluginDevelopment: FC<Props> = ({ t }) => (
  <>
    <h2 id="plugin-development">
      <span className="section-icon"> </span>
      {t("pluginDevTitle")}
      <GuideBadge kind="new" until={badgeExpirations.pluginDevelopment.new} t={t} />
    </h2>
    <p>
      <Html html={t("pluginDevIntro")} />
    </p>

    <div className="card">
      <h3>{t("pluginDevQuickTitle")}</h3>
      <ol className="steps">
        <li>
          <Html html={t("pluginDevQuickStep1")} />
        </li>
        <li>
          <Html html={t("pluginDevQuickStep2")} />
        </li>
        <li>
          <Html html={t("pluginDevQuickStep3")} />
        </li>
        <li>
          <Html html={t("pluginDevQuickStep4")} />
        </li>
      </ol>
    </div>

    <h3>{t("pluginDevFileTitle")}</h3>
    <p>
      <Html html={t("pluginDevFileDesc")} />
    </p>
    <pre>
      <code>{t("pluginDevMinimalCode")}</code>
    </pre>

    <h3>{t("pluginDevManifestTitle")}</h3>
    <p>
      <Html html={t("pluginDevManifestDesc")} />
    </p>
    <table>
      <tbody>
        <tr>
          <th>{t("colElement")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        {manifestRows.map(([field, description]) => (
          <tr key={field}>
            <td>
              <code>{field}</code>
            </td>
            <td>
              <Html html={t(description)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <h3>{t("pluginDevLifecycleTitle")}</h3>
    <p>
      <Html html={t("pluginDevLifecycleDesc")} />
    </p>

    <h3>{t("pluginDevContextTitle")}</h3>
    <table>
      <tbody>
        <tr>
          <th>{t("colElement")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        {contextRows.map(([field, description]) => (
          <tr key={field}>
            <td>
              <code>{field}</code>
            </td>
            <td>
              <Html html={t(description)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <h3>{t("pluginDevApiTitle")}</h3>
    <p>
      <Html html={t("pluginDevApiDesc")} />
    </p>
    <table>
      <tbody>
        <tr>
          <th>{t("colElement")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        {deviceRows.map(([field, description]) => (
          <tr key={field}>
            <td>
              <code>{field}</code>
            </td>
            <td>
              <Html html={t(description)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    <h3>{t("pluginDevTimerTitle")}</h3>
    <p>
      <Html html={t("pluginDevTimerDesc")} />
    </p>
    <pre>
      <code>{t("pluginDevTimerCode")}</code>
    </pre>

    <h3>{t("pluginDevProcessingTitle")}</h3>
    <p>
      <Html html={t("pluginDevProcessingDesc")} />
    </p>
    <pre>
      <code>{t("pluginDevProcessingCode")}</code>
    </pre>

    <div className="card">
      <h3>{t("pluginDevSecurityTitle")}</h3>
      <p>
        <Html html={t("pluginDevSecurityDesc")} />
      </p>
      <ul>
        <li>
          <Html html={t("pluginDevSecurityHost")} />
        </li>
        <li>
          <Html html={t("pluginDevSecurityCode")} />
        </li>
        <li>
          <Html html={t("pluginDevSecurityLimits")} />
        </li>
        <li>
          <Html html={t("pluginDevSecurityCommands")} />
        </li>
      </ul>
    </div>

    <h3>{t("pluginDevTestingTitle")}</h3>
    <ol className="steps">
      <li>
        <Html html={t("pluginDevTestingStep1")} />
      </li>
      <li>
        <Html html={t("pluginDevTestingStep2")} />
      </li>
      <li>
        <Html html={t("pluginDevTestingStep3")} />
      </li>
      <li>
        <Html html={t("pluginDevTestingStep4")} />
      </li>
      <li>
        <Html html={t("pluginDevTestingStep5")} />
      </li>
    </ol>

    <h3>{t("pluginDevPublishingTitle")}</h3>
    <p>
      <Html html={t("pluginDevPublishingDesc")} />
    </p>
    <pre>
      <code>{t("pluginDevPublishingCommands")}</code>
    </pre>
    <p>
      <Html html={t("pluginDevPublishingPr")} />
    </p>
    <p>
      <Html html={t("pluginDevCustomRepository")} />
    </p>

    <h3>{t("pluginDevTroubleshootingTitle")}</h3>
    <p>
      <Html html={t("pluginDevTroubleshootingDesc")} />
    </p>
  </>
);
