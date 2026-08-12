import type { FC } from "react";

type Props = { t: (key: string) => string };

export const Navigation: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> </span>
      {t("navTitle")}
    </h2>
    <div className="card">
      <div className="feature">
        <span className="icon"> </span>
        <div>
          <strong>{t("navDef")}</strong> — {t("navDefDesc")}
        </div>
      </div>
      <div className="feature">
        <span className="icon"> </span>
        <div>
          <strong>{t("navRefs")}</strong> — {t("navRefsDesc")}
        </div>
      </div>
      <div className="feature">
        <span className="icon"> </span>
        <div>
          <strong>{t("navRename")}</strong> — {t("navRenameDesc")}
        </div>
      </div>
      <div className="feature">
        <span className="icon"> </span>
        <div>
          <strong>{t("navSymbols")}</strong> — {t("navSymbolsDesc")}
        </div>
      </div>
      <div className="feature">
        <span className="icon"> </span>
        <div>
          <strong>{t("navFormat")}</strong> — {t("navFormatDesc")}
        </div>
      </div>
      <div className="feature">
        <span className="icon"> </span>
        <div>
          <strong>{t("navActions")}</strong> — {t("navActionsDesc")}
        </div>
      </div>
    </div>
  </>
);
