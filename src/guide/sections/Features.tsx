import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const Features: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon">⚡</span>
      {t("features")}
      <GuideBadge kind="updated" until={badgeExpirations.features.updated} t={t} />
    </h2>
    <div className="grid">
      <div className="card">
        <h3>{t("featureHighlighting")}</h3>
        <p>{t("featureHighlightingDesc")}</p>
      </div>
      <div className="card">
        <h3>{t("featureLinting")}</h3>
        <p>{t("featureLintingDesc")}</p>
      </div>
      <div className="card">
        <h3>{t("featureCompletion")}</h3>
        <p>
          <Html html={t("featureCompletionDesc")} />
        </p>
      </div>
      <div className="card">
        <h3>{t("featureDebugger")}</h3>
        <p>{t("featureDebuggerDesc")}</p>
      </div>
      <div className="card" style={{ gridColumn: "1 / -1" }}>
        <h3>{t("featureIcx")}</h3>
        <p>{t("featureIcxDesc")}</p>
      </div>
      <div className="card" style={{ gridColumn: "1 / -1" }}>
        <h3>{t("featureVisualEditor")}</h3>
        <p>{t("featureVisualEditorDesc")}</p>
      </div>
    </div>
  </>
);
