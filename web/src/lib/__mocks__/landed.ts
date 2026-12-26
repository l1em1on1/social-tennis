export const queryOf = (url: string): Record<string, string> => Object.fromEntries(new URL(url, "http://localhost").searchParams);
