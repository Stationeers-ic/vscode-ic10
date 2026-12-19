import type { FC } from "react";

import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const QuickStart: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("quickStart")}
    </h2>
    <ol className="steps">
      <li>
        <strong>{t("quickStartStep1")}</strong> — <Html html={t("quickStartStep1desc")} />
      </li>
      <li>
        <strong>{t("quickStartStep2")}</strong> — <Html html={t("quickStartStep2desc")} />
        <pre>
          <code>{`alias Sensor d0
alias Light d1

main:
    l r0 Sensor Temperature
    s Light Setting r0
    yield
    j main`}</code>
        </pre>
      </li>
      <li>
        <strong>{t("quickStartStep3")}</strong> — <Html html={t("quickStartStep3desc")} />
      </li>
      <li>
        <strong>{t("quickStartStep4")}</strong> — <Html html={t("quickStartStep4desc")} />
      </li>
    </ol>
  </>
);
