import { isWeekDate } from "@/lib/social";
import { ids } from "@/lib/writes";

export const socialPage = (socialId: string): string => `/manage/socials/${socialId}`;

export interface SocialWeek {
  socialId: string;
  date: string;
}

export function socialAndWeek(formData: FormData): SocialWeek | null {
  const path = ids(formData, "socialId");
  const date = formData.get("date");
  return path && isWeekDate(date) ? { ...path, date } : null;
}

export const weekPage = ({ socialId, date }: SocialWeek): string => `${socialPage(socialId)}/weeks/${date}`;

export const memberWeekPage = ({ socialId, date }: SocialWeek): string => `/socials/${socialId}/weeks/${date}`;

export const isPlace = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000;
