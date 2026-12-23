export type FormFields = Record<string, string>;

/** What a form sends besides what's typed in it. */
export function HiddenFields({ fields }: { fields: FormFields }) {
  return Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
}
