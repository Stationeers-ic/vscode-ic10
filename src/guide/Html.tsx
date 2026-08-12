import type { FC } from "react";

// biome-ignore lint/security/noDangerouslySetInnerHtml: translations contain safe HTML (code, strong, kbd tags) — no user input
type Props = { html: string };

export const Html: FC<Props> = ({ html }) => (
  // biome-ignore lint/security/noDangerouslySetInnerHtml: static build-time render, no XSS risk
  <span dangerouslySetInnerHTML={{ __html: html }} />
);
