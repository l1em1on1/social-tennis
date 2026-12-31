export const socialManagementWords = {
  back: "Back to Manage",
  editPage: "Change a social",
  backTo: (name: string) => `Back to ${name}`,
  edit: (name: string) => `Change ${name}`,
  dayStays: ({ club, weekday }: { club: string; weekday: string }) =>
    `${club} · every ${weekday}, which stays: to move the night, end this social and create another.`,
};

export const socialManagerWords = {
  role: "social manager",
  clubRun: "Run by the club's managers.",
  runsClub: "They run this social. The club's managers run it too.",
  colleagues: "Those who run this social, beside the club's managers.",
  list: (name: string) => `Managers of ${name}`,
  nobody: (club: string) => `${club} has no social managers to give it to. Make someone one on Manage, from their role.`,
  everyone: (club: string) => `Every social manager at ${club} runs it already.`,
  give: "Give this social to",
  giveHint: "One of the club's social managers. They run it beside you.",
  pick: "Pick a social manager…",
  submit: "Give them the social",
};

export const invitationWords = {
  title: (count: number) => `Invited (${count})`,
  label: "Invitations",
  only: "Only those invited see this social and can reply, whatever their level or gender. Whoever runs it sees it too.",
  open: "Every member can see this social for now. Turn on Invitation only in its settings, and only those invited will.",
  list: (name: string) => `Invited to ${name}`,
  remove: (player: string) => `Remove ${player} from the invitations`,
  confirmTitle: (player: string) => `Remove ${player}?`,
  confirm: "Remove from the invitations",
  removedOnly: (social: string) =>
    `They won't be invited to ${social} any more, and they come off its weeks still to come. We don't tell them.`,
  removedOpen: (social: string) => `They won't be on the list if you make ${social} invitation only. We don't tell them.`,
  everyone: (club: string) => `Every member of ${club} is invited.`,
  invite: "Invite a member",
  inviteHint: "Let them know they can find this social under Socials.",
  pick: "Pick a member…",
  inviting: "Inviting…",
  submit: "Invite them",
};
