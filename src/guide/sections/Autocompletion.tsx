import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const Autocompletion: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("completionTitle")}
      <GuideBadge kind="new" until={badgeExpirations.autocompletion.new} t={t} />
      <GuideBadge kind="updated" until={badgeExpirations.autocompletion.updated} t={t} />
    </h2>
    <p>
      <Html html={t("completionDesc")} />
    </p>
    <p>
      <Html html={t("completionQuickFix")} />
    </p>
    <p>
      <Html html={t("completionNetwork")} />
    </p>
    <table>
      <tbody>
        <tr>
          <th>{t("colInstr")}</th>
          <th>{t("colArg1")}</th>
          <th>{t("colArg2")}</th>
          <th>{t("colArg3")}</th>
        </tr>
        <tr>
          <td>
            <code>s</code>
          </td>
          <td>{t("argDevices")}</td>
          <td>LogicType (Setting, On...)</td>
          <td>{t("argNumbers")}</td>
        </tr>
        <tr>
          <td>
            <code>l</code>
          </td>
          <td>{t("argRegisters")}</td>
          <td>{t("argDevice")}</td>
          <td>LogicType</td>
        </tr>
        <tr>
          <td>
            <code>add</code>
          </td>
          <td>{t("argRegisters")}</td>
          <td>{t("argRegisterOrDevice")}</td>
          <td>{t("argRegisterOrDevice")}</td>
        </tr>
        <tr>
          <td>
            <code>j</code>
          </td>
          <td>{t("argLabels")}</td>
          <td>—</td>
          <td>—</td>
        </tr>
        <tr>
          <td>
            <code>alias</code>
          </td>
          <td>{t("argName")}</td>
          <td>{t("argRegisterDevice")}</td>
          <td>—</td>
        </tr>
      </tbody>
    </table>
  </>
);
