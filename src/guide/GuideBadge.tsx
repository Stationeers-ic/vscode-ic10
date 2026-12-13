import type { FC } from "react";

type BadgeKind = "new" | "updated";

type Props = {
  kind: BadgeKind;
  until: string;
  t: (key: string) => string;
};

export function isBadgeActive(until: string, now = new Date()): boolean {
  const expiration = Date.parse(`${until}T23:59:59.999Z`);
  return Number.isFinite(expiration) && now.getTime() <= expiration;
}

export const GuideBadge: FC<Props> = ({ kind, until, t }) => {
  if (!isBadgeActive(until)) return null;
  const label = kind === "new" ? t("badgeNew") : t("badgeUpdated");
  return (
    <time className={`guide-badge guide-badge--${kind}`} dateTime={until} title={`${t("badgeUntil")}: ${until}`}>
      {label}
    </time>
  );
};
