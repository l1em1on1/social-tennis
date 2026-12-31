export const queryOf = (url: string): Record<string, string> => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** A refusal as an `ErrorState` reads: its title, then its description. */
export const refusalText = ({ title, description }: { title: string; description: string }): string => title + description;
