/** NaN when it isn't a whole number. */
export const wholeOrBlank = (value: FormDataEntryValue | null): number | null =>
  typeof value !== "string" || value.trim() === "" ? null : /^\d{1,5}$/.test(value.trim()) ? Number(value) : Number.NaN;

/** For a field that may be blank; one that isn't whole goes as 0, which the API refuses. */
export const optionalForApi = (value: FormDataEntryValue | null): number | null => {
  const number = wholeOrBlank(value);
  return Number.isNaN(number) ? 0 : number;
};
