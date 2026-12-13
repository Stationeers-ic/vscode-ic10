import type { FC } from "react";
import { Autocompletion } from "./sections/Autocompletion";
import { Commands } from "./sections/Commands";
import { Debugging } from "./sections/Debugging";
import { Environment } from "./sections/Environment";
import { Features } from "./sections/Features";
import { HoverDocs } from "./sections/HoverDocs";
import { Icx } from "./sections/Icx";
import { Links } from "./sections/Links";
import { Navigation } from "./sections/Navigation";
import { QuickStart } from "./sections/QuickStart";
import { Settings } from "./sections/Settings";
import { Snippets } from "./sections/Snippets";
import { StatusBar } from "./sections/StatusBar";
import { VisualEditor } from "./sections/VisualEditor";
import { WarningsChannel } from "./sections/WarningsChannel";

type Props = { t: (key: string) => string };

export const App: FC<Props> = ({ t }) => (
  <>
    <h1>
      {t("title")} <span className="version">v3.0</span>
    </h1>
    <p className="subtitle">{t("subtitle")}</p>

    <QuickStart t={t} />
    <Features t={t} />
    <Icx t={t} />
    <Navigation t={t} />
    <StatusBar t={t} />
    <WarningsChannel t={t} />
    <HoverDocs t={t} />
    <Autocompletion t={t} />
    <Environment t={t} />
    <VisualEditor t={t} />
    <Debugging t={t} />
    <Settings t={t} />
    <Commands t={t} />
    <Snippets t={t} />
    <Links t={t} />
  </>
);
