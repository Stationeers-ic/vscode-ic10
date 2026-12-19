import type { FC } from "react";

import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const Commands: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("commandsTitle")}
    </h2>
    <p>{t("commandsDesc")}</p>
    <table>
      <tbody>
        <tr>
          <th>Command</th>
          <th>{t("colDescription")}</th>
        </tr>
        <tr>
          <td>
            <code>IcX: Compile Active File</code>
          </td>
          <td>{t("cmdIcxCompile")}</td>
        </tr>
        <tr>
          <td>
            <code>IC10: Generate Environment</code>
          </td>
          <td>{t("cmdGenerateEnv")}</td>
        </tr>
        <tr>
          <td>
            <code>IC10: Validate All Files</code>
          </td>
          <td>{t("cmdValidateAll")}</td>
        </tr>
        <tr>
          <td>
            <code>IC10: Toggle Linting</code>
          </td>
          <td>{t("cmdToggleLinting")}</td>
        </tr>
        <tr>
          <td>
            <code>IC10: Show Guide</code>
          </td>
          <td>{t("cmdShowGuide")}</td>
        </tr>
        <tr>
          <td>
            <code>IC10: Configure vscode-icons File Icons</code>
          </td>
          <td>{t("cmdConfigureVscodeIcons")}</td>
        </tr>
        <tr>
          <td>
            <code>Open Visual Editor</code>
          </td>
          <td>{t("cmdOpenVisualEditor")}</td>
        </tr>
        <tr>
          <td>
            <code>Save Environment</code>
          </td>
          <td>{t("cmdSaveEnvironment")}</td>
        </tr>
        <tr>
          <td>
            <code>Open as JSON</code>
          </td>
          <td>{t("cmdOpenAsJson")}</td>
        </tr>
      </tbody>
    </table>
    <h3>{t("fileIconsTitle")}</h3>
    <p>
      <Html html={t("fileIconsDesc")} />
    </p>
    <p>
      <Html html={t("fileIconsFallback")} />
    </p>
  </>
);
