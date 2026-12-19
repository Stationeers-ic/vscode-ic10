import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";

type Props = { t: (key: string) => string };

export const Snippets: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("snippetsTitle")}
      <GuideBadge kind="updated" until={badgeExpirations.snippets.updated} t={t} />
    </h2>
    <p>{t("snippetsDesc")}</p>
    <table>
      <tbody>
        <tr>
          <th>Prefix</th>
          <th>{t("colDescription")}</th>
        </tr>
        <tr>
          <td>
            <code>loop</code>
          </td>
          <td>{t("snippetLoop")}</td>
        </tr>
        <tr>
          <td>
            <code>ifeq</code>
          </td>
          <td>{t("snippetIfeq")}</td>
        </tr>
        <tr>
          <td>
            <code>ifne</code>
          </td>
          <td>{t("snippetIfne")}</td>
        </tr>
        <tr>
          <td>
            <code>device</code>
          </td>
          <td>{t("snippetDevice")}</td>
        </tr>
        <tr>
          <td>
            <code>set</code>
          </td>
          <td>{t("snippetSet")}</td>
        </tr>
        <tr>
          <td>
            <code>math</code>
          </td>
          <td>{t("snippetMath")}</td>
        </tr>
        <tr>
          <td>
            <code>compare</code>
          </td>
          <td>{t("snippetCompare")}</td>
        </tr>
        <tr>
          <td>
            <code>hash</code>
          </td>
          <td>{t("snippetHash")}</td>
        </tr>
        <tr>
          <td>
            <code>const</code>
          </td>
          <td>{t("snippetConst")}</td>
        </tr>
        <tr>
          <td>
            <code>alias</code>
          </td>
          <td>{t("snippetAlias")}</td>
        </tr>
        <tr>
          <td>
            <code>sleep</code>
          </td>
          <td>{t("snippetSleep")}</td>
        </tr>
        <tr>
          <td>
            <code>batch</code>
          </td>
          <td>{t("snippetBatch")}</td>
        </tr>
      </tbody>
    </table>
  </>
);
