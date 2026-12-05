import { asAdmin } from "./auth";

type Surface = "Astro" | "Acrylic";

/**
 * The suite's Club's courts (#352), as global-setup.ts makes sure it has them: courts 1 to 8, the odd ones Astro, the
 * even ones Acrylic with lights, as the API's integration tests give theirs. Its Socials pick from them. A spec that
 * closes a court makes a Club of its own, so these stay open.
 */
export const SUITE_COURTS: { number: number; surface: Surface; lights: boolean }[] = Array.from({ length: 8 }, (_, index) => ({
  number: index + 1,
  surface: index % 2 === 0 ? "Astro" : "Acrylic",
  lights: index % 2 === 1,
}));

/** One of the suite's Club's courts as the forms and Manage say it: "Court 2 · Acrylic · Lights". */
export function courtLabel(number: number): string {
  const court = SUITE_COURTS.find((each) => each.number === number);
  if (!court) throw new Error(`The suite's Club has no court ${number}`);
  return [`Court ${number}`, court.surface, ...(court.lights ? ["Lights"] : [])].join(" · ");
}

/** The ids of the suite's Club's courts, by number, in the order given: what a Social or a week sends as `courtIds`. */
export async function courtIdsOf(...numbers: number[]): Promise<string[]> {
  const { courts } = (await (await asAdmin(`/clubs/${process.env.E2E_CLUB_ID}/courts`)).json()) as {
    courts: { id: string; number: number | string }[];
  };
  return numbers.map((number) => {
    const court = courts.find((each) => Number(each.number) === number);
    if (!court) throw new Error(`The suite's Club has no court ${number}: global-setup.ts adds them`);
    return court.id;
  });
}
