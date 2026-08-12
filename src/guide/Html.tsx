import type { FC } from "react";

type Props = { html: string };

export const Html: FC<Props> = ({ html }) => (
  // biome-ignore lint/security/noDangerouslySetInnerHtml: static build-time render, no XSS risk
  <span dangerouslySetInnerHTML={{ __html: html }} />
);
