import type { FC } from "react";

type Props = { t: (key: string) => string };

export const Links: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("linksTitle")}
    </h2>
    <ul style={{ listStyle: "none", padding: 0 }}>
      <li>
        <a href="https://stationeers-wiki.com/IC10">Stationeers IC10 Wiki</a>
      </li>
      <li>
        <a href="https://github.com/Stationeers-ic/IcX">IcX Language and Compiler</a>
      </li>
      <li>
        <a href="https://github.com/Traineratwot/vscode-ic10">GitHub Repository</a>
      </li>
      <li>
        <a href="https://marketplace.visualstudio.com/items?itemName=Traineratwot.stationeers-ic10">
          VS Code Marketplace
        </a>
      </li>
    </ul>
  </>
);
