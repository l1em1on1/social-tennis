/**
 * The Admin page at a search, a Club and a starting point in its Users list, or at all of it.
 * The first page has no offset. Used by the page's pager and by the role actions, so a
 * refused change lands back on the same search and page.
 */
export function adminHref({
  search = "",
  club = "",
  all = false,
  offset = 0,
}: {
  search?: string;
  /** Its id, to list only that Club's Users. */
  club?: string;
  /** With no search or Club, the members too. Either of those looks across everyone anyway. */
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

/** A Club's Past results, on its own Admin page. */
export const pastResultsHref = (clubId: string): string => `/admin/clubs/${clubId}/past-results`;
