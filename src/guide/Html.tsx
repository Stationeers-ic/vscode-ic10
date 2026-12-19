import type { FC } from "react";

type Props = { html: string };

export const Html: FC<Props> = ({ html }) => (
  // eslint-disable-next-line react/no-dangerously-set-inner-html -- static build-time render
  <span dangerouslySetInnerHTML={{ __html: html }} />
);
