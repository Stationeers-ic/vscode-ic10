import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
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

const lbnExample = `define DEV_TYPE HASH("StructureGasSensor")
define DEV_NAME HASH("Hangar Sensor")
lbn r0 DEV_TYPE DEV_NAME ReferenceId Maximum`;

export const Environment: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("envTitle")}
      <GuideBadge kind="updated" until={badgeExpirations.environment.updated} t={t} />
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
    <div className="card">
      <h3>{t("envReferenceIdTitle")}</h3>
      <p>
        <Html html={t("envReferenceIdDesc")} />
      </p>
      <p>
        <Html html={t("envLbnIntro")} />
      </p>
      <pre>
        <code>{lbnExample}</code>
      </pre>
      <ul>
        <li>
          <Html html={t("envLbnNetwork")} />
        </li>
        <li>
          <Html html={t("envLbnName")} />
        </li>
      </ul>
    </div>
  </>
);
