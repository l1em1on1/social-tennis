const LIST = new Intl.ListFormat("en-GB");

export const andList = (names: readonly string[]): string => LIST.format(names);
