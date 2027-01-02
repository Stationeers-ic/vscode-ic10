import type { FC } from "react";

import { badgeExpirations } from "../badges";
import { GuideBadge } from "../GuideBadge";
import { Markdown } from "../Markdown";

type Props = {
  t: (key: string) => string;
  markdown: string;
};

export const Ic10Specification: FC<Props> = ({ t, markdown }) => (
  <Markdown
    markdown={markdown}
    badge={
      <>
        <GuideBadge kind="new" until={badgeExpirations.ic10Specification.new} t={t} />
        <GuideBadge kind="updated" until={badgeExpirations.ic10Specification.updated} t={t} />
      </>
    }
  />
);
