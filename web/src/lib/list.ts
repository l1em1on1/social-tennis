const LIST = new Intl.ListFormat("en-GB");

/** Names as a sentence says them, the one way the app writes a list: "Jo Bennett and Nia Brooks", "Jo, Nia and Alex". */
export const andList = (names: string[]): string => LIST.format(names);
