const LIST = new Intl.ListFormat("en-GB");

export const andList = (names: string[]): string => LIST.format(names);
