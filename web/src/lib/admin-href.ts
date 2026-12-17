/**
 * The Admin page at a search, a Club and a starting point in its Users list.
 * The first page has no offset. Used by the page's pager and by the role actions, so a
 * refused change lands back on the same search and page.
 */
export function adminHref({
  search = "",
  club = "",
  offset = 0,
}: {
  search?: string;
  /** Its id, to list only that Club's Users. */
  club?: string;
  offset?: number;
}) {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (club) params.set("club", club);
  if (offset > 0) params.set("offset", String(offset));
  const query = params.toString();
  return query ? `/admin?${query}` : "/admin";
}

/** A Club's Past results, on its own Admin page. */
export const pastResultsHref = (clubId: string) => `/admin/clubs/${clubId}/past-results`;
