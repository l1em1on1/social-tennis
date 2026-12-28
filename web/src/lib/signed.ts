/** Game differences show a plus for a lead and no sign for zero. */
export const signed = (value: number): string => (value > 0 ? `+${value}` : String(value));
