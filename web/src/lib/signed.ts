/** A positive games difference has a plus sign. Zero has no sign. */
export const signed = (value: number): string => (value > 0 ? `+${value}` : String(value));
