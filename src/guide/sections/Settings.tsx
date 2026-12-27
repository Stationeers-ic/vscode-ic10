import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const Settings: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon">⚙️</span>
      {t("settingsTitle")}
      <GuideBadge kind="updated" until={badgeExpirations.settings.updated} t={t} />
    </h2>
    <p>
      <Html html={t("settingsDesc")} />
    </p>
    <table>
      <tbody>
        <tr>
          <th>{t("colSetting")}</th>
          <th>{t("colDefault")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        <tr>
          <td>
            <code>ic10.linting.enabled</code>
          </td>
          <td>
            <code>true</code>
          </td>
          <td>{t("settingLinting")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.linting.severity</code>
          </td>
          <td>
            <code>warning</code>
          </td>
          <td>{t("settingSeverity")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.formatting.indentStyle</code>
          </td>
          <td>
            <code>tab</code>
          </td>
          <td>{t("settingIndentStyle")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.formatting.indentSize</code>
          </td>
          <td>
            <code>4</code>
          </td>
          <td>{t("settingIndentSize")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.completion.contextAware</code>
          </td>
          <td>
            <code>true</code>
          </td>
          <td>{t("settingContextAware")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.debug.stopOnEntry</code>
          </td>
          <td>
            <code>true</code>
          </td>
          <td>{t("settingStopOnEntry")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.editor.autoOpen</code>
          </td>
          <td>
            <code>false</code>
          </td>
          <td>{t("settingAutoOpen")}</td>
        </tr>
        <tr>
          <td>
            <code>ic10.plugins.repositories</code>
          </td>
          <td>
            <code>[]</code>
          </td>
          <td>
            <Html html={t("settingPluginRepositories")} />
          </td>
        </tr>
        <tr>
          <td>
            <code>ic10.plugins.downloadDirectory</code>
          </td>
          <td>
            <code>~/.ic10/plugins</code>
          </td>
          <td>
            <Html html={t("settingPluginDownloadDirectory")} />
          </td>
        </tr>
        <tr>
          <td>
            <code>icx.compileOnSave</code>
          </td>
          <td>
            <code>true</code>
          </td>
          <td>{t("settingIcxCompileOnSave")}</td>
        </tr>
        <tr>
          <td>
            <code>icx.formatOnSave</code>
          </td>
          <td>
            <code>false</code>
          </td>
          <td>{t("settingIcxFormatOnSave")}</td>
        </tr>
      </tbody>
    </table>
  </>
);
