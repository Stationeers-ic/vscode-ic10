import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";

type Props = { t: (key: string) => string };

export const HoverDocs: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("hoverTitle")}
      <GuideBadge kind="updated" until={badgeExpirations.hover.updated} t={t} />
    </h2>
    <p>{t("hoverDesc")}</p>
    <table>
      <tbody>
        <tr>
          <th>{t("colElement")}</th>
          <th>{t("colShows")}</th>
        </tr>
        <tr>
          <td>
            <code>add</code>, <code>l</code>, <code>s</code>...
          </td>
          <td>{t("hoverInstrVal")}</td>
        </tr>
        <tr>
          <td>
            <code>Sensor</code>
          </td>
          <td>{t("hoverAliasVal")}</td>
        </tr>
        <tr>
          <td>
            <code>Temperature</code>
          </td>
          <td>{t("hoverPropVal")}</td>
        </tr>
        <tr>
          <td>
            <code>HASH("...")</code>
          </td>
          <td>{t("hoverConstVal")}</td>
        </tr>
        <tr>
          <td>
            <code>r0</code>..r<code>r17</code>
          </td>
          <td>{t("hoverRegVal")}</td>
        </tr>
        <tr>
          <td>
            <code>MAX_TEMP</code>
          </td>
          <td>{t("hoverDefineVal")}</td>
        </tr>
        <tr>
          <td>
            <code>main</code>
          </td>
          <td>{t("hoverLabelVal")}</td>
        </tr>
      </tbody>
    </table>
  </>
);
