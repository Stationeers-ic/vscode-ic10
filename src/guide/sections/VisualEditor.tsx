import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Html } from "../Html";

type Props = { t: (key: string) => string };

export const VisualEditor: FC<Props> = ({ t }) => (
  <>
    <h2>
      <span className="section-icon"> ️</span>
      {t("visualEditorTitle")}
      <GuideBadge kind="new" until={badgeExpirations.visualEditor.new} t={t} />
      <GuideBadge kind="updated" until={badgeExpirations.visualEditor.updated} t={t} />
    </h2>
    <p>
      <Html html={t("visualEditorDesc")} />
    </p>
    <p>
      <Html html={t("visualEditorSwitch")} />
    </p>

    <h3>{t("sidePanelTabs")}</h3>
    <table>
      <tbody>
        <tr>
          <th>{t("colTab")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        <tr>
          <td>
            <strong>{t("visualEditorTabChips")}</strong>
          </td>
          <td>{t("visualEditorTabChipsDesc")}</td>
        </tr>
        <tr>
          <td>
            <strong>{t("visualEditorTabDevices")}</strong>
          </td>
          <td>{t("visualEditorTabDevicesDesc")}</td>
        </tr>
        <tr>
          <td>
            <strong>{t("visualEditorTabNetworks")}</strong>
          </td>
          <td>{t("visualEditorTabNetworksDesc")}</td>
        </tr>
        <tr>
          <td>
            <strong>{t("visualEditorTabStore")}</strong>
          </td>
          <td>
            <Html html={t("visualEditorTabStoreDesc")} />
          </td>
        </tr>
      </tbody>
    </table>

    <h3>{t("visualEditorFeatures")}</h3>
    <table>
      <tbody>
        <tr>
          <th>{t("colFeature")}</th>
          <th>{t("colDescription")}</th>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureCanvas")}</td>
          <td>{t("visualEditorFeatureCanvasDesc")}</td>
        </tr>
        <tr>
          <td>{t("visualEditorFeaturePorts")}</td>
          <td>{t("visualEditorFeaturePortsDesc")}</td>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureChannels")}</td>
          <td>
            <Html html={t("visualEditorFeatureChannelsDesc")} />
          </td>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureCatalog")}</td>
          <td>
            <Html html={t("visualEditorFeatureCatalogDesc")} />
          </td>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureProps")}</td>
          <td>
            <Html html={t("visualEditorFeaturePropsDesc")} />
          </td>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureSourceNavigation")}</td>
          <td>{t("visualEditorFeatureSourceNavigationDesc")}</td>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureStore")}</td>
          <td>
            <Html html={t("visualEditorFeatureStoreDesc")} />
          </td>
        </tr>
        <tr>
          <td>{t("visualEditorFeatureAutoSave")}</td>
          <td>{t("visualEditorFeatureAutoSaveDesc")}</td>
        </tr>
      </tbody>
    </table>

    <div className="card">
      <h3>{t("visualEditorPropsPinsCardTitle")}</h3>
      <ul>
        <li>
          <Html html={t("visualEditorPinnedProps")} />
        </li>
        <li>
          <Html html={t("visualEditorPinAliases")} />
        </li>
        <li>
          <Html html={t("visualEditorContextMenuTip")} />
        </li>
      </ul>
    </div>

    <h3>{t("visualEditorNetworkTypes")}</h3>
    <table>
      <tbody>
        <tr>
          <th>{t("colType")}</th>
          <th>{t("colColor")}</th>
          <th>{t("colPurpose")}</th>
        </tr>
        <tr>
          <td>
            <code>data</code>
          </td>
          <td style={{ color: "#22c55e" }}>{t("colorGreen")}</td>
          <td>{t("purposeDataTransfer")}</td>
        </tr>
        <tr>
          <td>
            <code>power</code>
          </td>
          <td style={{ color: "#f91616" }}>{t("colorRed")}</td>
          <td>{t("purposePowerSupply")}</td>
        </tr>
        <tr>
          <td>
            <code>pipe</code>
          </td>
          <td style={{ color: "#e7f222" }}>{t("colorYellow")}</td>
          <td>{t("purposePipesGas")}</td>
        </tr>
        <tr>
          <td>
            <code>chute</code>
          </td>
          <td style={{ color: "#ffffff" }}>{t("colorWhite")}</td>
          <td>{t("purposeConveyorBelts")}</td>
        </tr>
        <tr>
          <td>
            <code>landing</code>
          </td>
          <td style={{ color: "#eb91d2" }}>{t("colorPink")}</td>
          <td>{t("purposeLandingPads")}</td>
        </tr>
      </tbody>
    </table>
  </>
);
