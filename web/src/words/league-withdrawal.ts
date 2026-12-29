type Partners = { partnerName?: string | null };
type AtClose = Partners & { stage: number };
type Decision = Partners & { date: string };

export const withdrawalWords = {
  withdrawn: "Withdrawn",
  results: "Results you've played stay.",
  leaving: "Leaving at the close",
  pending: "Asked to leave",
  replacement: "At the close, the manager names a player to take your place, so the Division stays 4.",
  ask: "Ask to leave",
  left: ({ partnerName, date }: Decision) => `${partnerName ? `You and ${partnerName}` : "You"} left this league on ${date}.`,
  until: (stage: number) =>
    `Your place stays on the ladder until Stage ${stage} closes, but games without a score won't be played: a manager marks them not played. Results you've played stay.`,
  youLeave: ({ partnerName, stage }: AtClose) =>
    `You leave this league when Stage ${stage} closes. Until then, ${partnerName ? `you and ${partnerName}` : "you"} play on, with subs when you need them. If plans change, ask a manager.`,
  partnerLeaves: ({ partnerName, stage }: AtClose) =>
    `${partnerName ?? "Your partner"} leaves this league when Stage ${stage} closes, and a manager names your new partner by then. Until then, you play on, with subs when you need them.`,
  requested: ({ partnerName, date }: Decision) => `${partnerName ? `You or ${partnerName}` : "You"} asked on ${date}. A manager decides.`,
  kept: (date: string) => `A manager kept you in on ${date}. If you think that's a mistake, ask them.`,
  cancel: (name: string) => `Take back the request to leave ${name}`,
  title: (name: string) => `Leave ${name}?`,
  askLabel: (name: string) => `Ask to leave ${name}`,
  confirm: ({ partnerName, stage }: AtClose) =>
    `A manager decides. If they say yes, ${partnerName ? `you and ${partnerName} keep your` : "you keep your"} place on the ladder until Stage ${stage} closes, then leave it. Games without a score by then won't be played: a manager marks them not played. Results you've played stay.`,
};
