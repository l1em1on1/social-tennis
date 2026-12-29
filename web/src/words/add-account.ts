export const addAccountWords = {
  menu: (who: string) => `Clubs and roles for ${who}`,
  help: "Use the menu beside a user to add them to a club or change their roles.",
  club: "Club to join",
  choose: "Choose a club",
  confirm: (email: string) =>
    `All players on ${email} join together. If there are none, the first player joins when saved. This gives no manager role. We won’t email them.`,
  add: "Add to club",
  adding: "Adding…",
  done: "The club now accepts this account. All its players are members, including anyone who was waiting. If there are none, the first player joins when saved.",
  failed: { title: "Couldn’t add this account", description: "Check the account and club and try again." },
  shortcut: "Add someone by email",
  nameHint:
    "Already signed up? Leave the name blank to add all players on this email. If there are none, the first player joins when saved. Enter a name to add a player now. We won’t email them.",
};
