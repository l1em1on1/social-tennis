/** The query of an address an action redirected to, for a story to read a notice from, as the page there would. */
export const queryOf = (url: string): Record<string, string> => Object.fromEntries(new URL(url, "http://localhost").searchParams);
