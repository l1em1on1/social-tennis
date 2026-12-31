export const signInWords = {
  problems: {
    "invalid-email": { title: "That email didn't work", description: "Check it for typos, then try again." },
    "try-later": {
      title: "That's a lot of sign-in links",
      description: "Give it a minute, then try again.",
    },
    "send-failed": {
      title: "The email didn't go",
      description: "Nothing was sent. Try again in a moment.",
    },
    unexpected: {
      title: "Something went wrong",
      description: "That's on us, not you. Try again in a moment.",
    },
    "invalid-code": {
      title: "That code didn't work",
      description: "Check it against the newest email. After a few tries or a few minutes it stops working, so ask for a new one.",
    },
    "invalid-link": {
      title: "That link didn't work",
      description: "It may be used already, too old, or cut short. Get a fresh one below.",
    },
  },
  signIn: "Sign in",
  finish: "Finish signing in",
  device: "Nearly there! Tap Sign in to finish signing in on this device.",
  signingIn: "Signing in…",
  title: "Log in",
  checkInbox: "Check your email",
  sent: (email?: string) => (
    <>
      We&apos;ve sent a sign-in link
      {email && (
        <>
          {" "}
          to <strong className="text-fg">{email}</strong>
        </>
      )}
      . It works once, and only for a few minutes.
    </>
  ),
  spam: "Can't see it? Look in your junk or spam folder. If it's there, mark it as not junk, so the next one is easier to find.",
  again: "Ask for a new email",
  join: "Sign in first, then you can ask to join the club.",
  email: "Email address",
  example: "you@example.com",
  emailHint: "We'll email you a link to sign in. No password needed.",
  sending: "Sending…",
  request: "Email me a sign-in link",
  haveCode: "I have a code",
  code: "Code from the email",
  codeHint: "Tap the link in the email, or type its code here.",
} as const;
