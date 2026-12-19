import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

const icxExample = `use alias
alias Sensor d0
alias Light d1

var temperature = Sensor.Temperature

func shouldEnable(value) {
  return value > 30
}

if shouldEnable(temperature) {
  Light.On = true
} else {
  Light.On = false
}

yield`;

export const Icx: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("icxTitle")}
      <GuideBadge kind="new" until={badgeExpirations.icx.new} t={t} />
      <GuideBadge kind="updated" until={badgeExpirations.icx.updated} t={t} />
    </h2>
    <p>
      <Html html={t("icxDesc")} />
    </p>
    <pre>
      <code>{icxExample}</code>
    </pre>
    <h3>{t("icxEditorTitle")}</h3>
    <ul>
      <li>
        <Html html={t("icxEditorDiagnostics")} />
      </li>
      <li>
        <Html html={t("icxEditorNavigation")} />
      </li>
      <li>
        <Html html={t("icxEditorFormatting")} />
      </li>
    </ul>
    <h3>{t("icxCompilationTitle")}</h3>
    <p>
      <Html html={t("icxCompilationDesc")} />
    </p>
    <p>
      <Html html={t("icxCompilationOutput")} />
    </p>
    <h3>{t("icxEnvironmentTitle")}</h3>
    <p>
      <Html html={t("icxEnvironmentDesc")} />
    </p>
    <p>
      <Html html={t("icxDebugDesc")} />
    </p>
  </>
);
