import type { FC } from "react";

import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const StatusBar: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> ️</span>
      {t("statusBarTitle")}
    </h2>
    <p>
      <Html html={t("statusBarDesc")} />
    </p>
  </>
);
