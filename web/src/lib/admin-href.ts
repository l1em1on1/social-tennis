export function adminHref({
  search = "",
  club = "",
  all = false,
  offset = 0,
}: {
  search?: string;
  club?: string;
  /**
   * With no search or Club, the members too. Either of those looks across
   * everyone anyway.
   */
  all?: boolean;
  offset?: number;
}): string {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (club) params.set("club", club);
  if (all && !search && !club) params.set("all", "1");
  if (offset > 0) params.set("offset", String(offset));
  const query = params.toString();
  return query ? `/admin?${query}` : "/admin";
}

export const pastResultsHref = (clubId: string, socialId?: string): string =>
  `/admin/clubs/${clubId}/past-results` + (socialId ? `?socialId=${socialId}` : "");
