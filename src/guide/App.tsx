import type { FC } from "react";

import { Autocompletion } from "./sections/Autocompletion";
import { Changelog } from "./sections/Changelog";
import { Commands } from "./sections/Commands";
import { Debugging } from "./sections/Debugging";
import { Environment } from "./sections/Environment";
import { Features } from "./sections/Features";
import { HoverDocs } from "./sections/HoverDocs";
import { Ic10Specification } from "./sections/Ic10Specification";
import { Icx } from "./sections/Icx";
import { IcxSpecification } from "./sections/IcxSpecification";
import { Links } from "./sections/Links";
import { Navigation } from "./sections/Navigation";
import { PluginDevelopment } from "./sections/PluginDevelopment";
import { QuickStart } from "./sections/QuickStart";
import { Settings } from "./sections/Settings";
import { Snippets } from "./sections/Snippets";
import { StatusBar } from "./sections/StatusBar";
import { VisualEditor } from "./sections/VisualEditor";
import { WarningsChannel } from "./sections/WarningsChannel";

type Props = {
  t: (key: string) => string;
  ic10Specification: string;
  changelog: string;
};

export const App: FC<Props> = ({ t, ic10Specification, changelog }) => (
  <div className="guide">
    <input
      className="guide-tab-input"
      type="radio"
      name="guide-language"
      id="guide-tab-ic10"
      defaultChecked
      aria-label={t("guideIc10Tab")}
    />
    <input
      className="guide-tab-input"
      type="radio"
      name="guide-language"
      id="guide-tab-plugin-development"
      aria-label={t("guidePluginDevelopmentTab")}
    />
    <input
      className="guide-tab-input"
      type="radio"
      name="guide-language"
      id="guide-tab-icx"
      aria-label={t("guideIcxTab")}
    />
    <input
      className="guide-tab-input"
      type="radio"
      name="guide-language"
      id="guide-tab-ic10-specification"
      aria-label={t("guideIc10SpecificationTab")}
    />
    <input
      className="guide-tab-input"
      type="radio"
      name="guide-language"
      id="guide-tab-changelog"
      aria-label={t("guideChangelogTab")}
    />
    <div className="guide-tab-list" role="tablist" aria-label={t("guideTabsLabel")}>
      <label className="guide-tab" id="guide-tab-label-ic10" htmlFor="guide-tab-ic10">
        {t("guideIc10Tab")}
      </label>
      <label
        className="guide-tab"
        id="guide-tab-label-plugin-development"
        htmlFor="guide-tab-plugin-development"
      >
        {t("guidePluginDevelopmentTab")}
      </label>
      <label className="guide-tab" id="guide-tab-label-icx" htmlFor="guide-tab-icx">
        {t("guideIcxTab")}
      </label>
      <label className="guide-tab" id="guide-tab-label-ic10-specification" htmlFor="guide-tab-ic10-specification">
        {t("guideIc10SpecificationTab")}
      </label>
      <label className="guide-tab" id="guide-tab-label-changelog" htmlFor="guide-tab-changelog">
        {t("guideChangelogTab")}
      </label>
    </div>

    <section className="guide-panel guide-panel--ic10" role="tabpanel" aria-labelledby="guide-tab-label-ic10">
      <h1>
        {t("title")} <span className="version">v3.0</span>
      </h1>
      <p className="subtitle">{t("subtitle")}</p>

      <QuickStart t={t} />
      <Features t={t} />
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
    </section>

    <section
      className="guide-panel guide-panel--plugin-development"
      role="tabpanel"
      aria-labelledby="guide-tab-label-plugin-development"
    >
      <PluginDevelopment t={t} />
    </section>

    <section className="guide-panel guide-panel--icx" role="tabpanel" aria-labelledby="guide-tab-label-icx">
      <Icx t={t} />
      <IcxSpecification t={t} />
    </section>

    <section
      className="guide-panel guide-panel--ic10-specification"
      role="tabpanel"
      aria-labelledby="guide-tab-label-ic10-specification"
    >
      <Ic10Specification t={t} markdown={ic10Specification} />
    </section>

    <section className="guide-panel guide-panel--changelog" role="tabpanel" aria-labelledby="guide-tab-label-changelog">
      <Changelog t={t} markdown={changelog} />
    </section>
  </div>
);
