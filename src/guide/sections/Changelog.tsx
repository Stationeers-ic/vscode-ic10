import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Markdown } from "../Markdown";

type Props = {
  t: (key: string) => string;
  markdown: string;
};

export const Changelog: FC<Props> = ({ t, markdown }) => (
  <Markdown markdown={markdown} badge={<GuideBadge kind="new" until={badgeExpirations.changelog.new} t={t} />} />
);
