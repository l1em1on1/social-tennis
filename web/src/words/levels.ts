export const levelRangeWords = {
  one: (level: number) => `Level ${level}`,
  several: ({ min, max }: { min: number; max: number }) => `Levels ${min}–${max}`,
  ends: { minLevel: "From level", maxLevel: "To level" },
  any: "Any",
  hint: "Levels go from 1 to 5, and 5 is the strongest. Pick both ends, or leave both at Any.",
};
