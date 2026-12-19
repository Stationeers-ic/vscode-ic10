import type { FC } from "react";

import { Html } from "../Html";

type Props = { t: (key: string) => string };

const envJson = `{
  "version": 1,
  "chips": [{ "id": 1, "file": "main.ic10" }],
  "devices": [
    {
      "id": 1,
      "PrefabName": "StructureCircuitHousingCompact",
      "chip": 1,
      "ports": [{ "port": "default", "network": "base" }]
    }
  ],
  "networks": [{ "id": "base", "type": "data" }]
}`;

export const Environment: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("envTitle")}
    </h2>
    <p>
      <Html html={t("envDesc")} />
    </p>
    <pre>
      <code>{envJson}</code>
    </pre>
    <p>
      <Html html={t("envGenerate")} />
    </p>
  </>
);
