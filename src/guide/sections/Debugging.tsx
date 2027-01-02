import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const Debugging: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> ️</span>
      {t("debugTitle")}
      <GuideBadge kind="new" until={badgeExpirations.debugging.new} t={t} />
      <GuideBadge kind="updated" until={badgeExpirations.debugging.updated} t={t} />
    </h2>
    <div className="card">
      <ol className="steps">
        <li>
          <Html html={t("debugStep1")} />
        </li>
        <li>
          <Html html={t("debugStep2")} />
        </li>
        <li>
          <Html html={t("debugStep3")} />
        </li>
        <li>
          <Html html={t("debugStep4")} />
        </li>
      </ol>
    </div>
    <div className="card">
      <h3>{t("debugLaunchJsonTitle")}</h3>
      <p>
        <Html html={t("debugLaunchJsonDesc")} />
      </p>
    </div>
    <div className="card">
      <h3>{t("debugPluginsTitle")}</h3>
      <p>
        <Html html={t("debugPluginsDesc")} />
      </p>
      <pre>
        <code>{t("debugPluginsJson")}</code>
      </pre>
      <p>
        <Html html={t("debugPluginsContract")} />
      </p>
      <pre>
        <code>{t("debugPluginsCode")}</code>
      </pre>
      <p>
        <Html html={t("debugPluginsTiming")} />
      </p>
      <p>
        <Html html={t("debugPluginsSlots")} />
      </p>
      <p>
        <Html html={t("debugPluginsTrust")} />
      </p>
    </div>
    <h3>{t("debugFeatures")}</h3>
    <table>
      <tbody>
        <tr>
          <th>{t("colFeature")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        <tr>
          <td>{t("debugBreakpoints")}</td>
          <td>
            <Html html={t("debugBreakpointsDesc")} />
          </td>
        </tr>
        <tr>
          <td>{t("debugScopes")}</td>
          <td>{t("debugScopesDesc")}</td>
        </tr>
        <tr>
          <td>{t("debugConsole")}</td>
          <td>
            <Html html={t("debugConsoleDesc")} />
          </td>
        </tr>
        <tr>
          <td>{t("debugStep")}</td>
          <td>
            <Html html={t("debugStepDesc")} />
          </td>
        </tr>
      </tbody>
    </table>
    <div className="card">
      <h3>{t("debugLineNumbersTitle")}</h3>
      <ul>
        <li>
          <Html html={t("debugLineNumbersPhysical")} />
        </li>
        <li>
          <Html html={t("debugLineNumbersFormula")} />
        </li>
        <li>
          <Html html={t("debugLineNumbersJump")} />
        </li>
        <li>
          <Html html={t("debugLineNumbersErrors")} />
        </li>
      </ul>
    </div>
    <div className="card">
      <h3>{t("debugExecutionTitle")}</h3>
      <ul>
        <li>
          <Html html={t("debugContinueYield")} />
        </li>
        <li>
          <Html html={t("debugSleepPause")} />
        </li>
        <li>
          <Html html={t("debugContinueErrors")} />
        </li>
      </ul>
    </div>
    <div className="card">
      <h3>{t("debugIcxTitle")}</h3>
      <ul>
        <li>
          <Html html={t("debugIcxStep")} />
        </li>
        <li>
          <Html html={t("debugIcxAddresses")} />
        </li>
      </ul>
    </div>
  </>
);
