import type { FC } from "react";

import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const WarningsChannel: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon">⚠️</span>
      {t("warningsChannelTitle")}
    </h2>
    <p>
      <Html html={t("warningsChannelDesc")} />
    </p>
  </>
);
