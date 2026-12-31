export const replyWords = { now: " (your reply now)" };

/** For whoever runs a week, of a social or of coaching. */
export const otherReplyWords = {
  out: (count: number): string => `Out (${count})`,
  noReply: (count: number): string => `No reply (${count})`,
};
