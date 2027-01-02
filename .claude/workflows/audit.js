export const meta = {
  name: "audit",
  description:
    "Read-only: asks one question of many files. Haiku flags problems, a few files an agent, then Opus checks each flag. Runs only at the owner's request. Input: {question, files, filesPerAgent?}",
  phases: [{ title: "Flag" }, { title: "Check" }],
};

const FLAGS_PER_CHECK = 8;

const flagsSchema = {
  type: "object",
  required: ["flags", "unread"],
  properties: {
    unread: { type: "array", items: { type: "string" }, description: "each file you were given and couldn't read in full" },
    flags: {
      type: "array",
      items: {
        type: "object",
        required: ["place", "problem", "evidence"],
        properties: {
          place: { type: "string", description: "path:line in the file you were given" },
          problem: { type: "string", description: "one sentence" },
          evidence: { type: "string", description: "path:line of what shows it, and the words or code there" },
        },
      },
    },
  },
};

const verdictsSchema = {
  type: "object",
  required: ["verdicts"],
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        required: ["flag", "verdict", "reason"],
        properties: {
          flag: { type: "integer", description: "the flag's number" },
          verdict: { enum: ["real", "notReal", "unsure"] },
          reason: { type: "string", description: "what you read that settles it, with path:line, or what you'd need to see" },
          fix: { type: "string", description: "for a real one, the smallest change that puts it right" },
        },
      },
    },
  },
};

const inGroupsOf = (size, items) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, group) => items.slice(group * size, (group + 1) * size));

const { question, files, filesPerAgent = 3 } = args ?? {};
if (!question || !Array.isArray(files) || files.length === 0 || !(filesPerAgent >= 1)) {
  throw new Error('Say what to ask and of which files: {"question": "...", "files": ["docs/architecture.md"]}');
}

phase("Flag");
const batches = inGroupsOf(filesPerAgent, files);
const answers = await pipeline(batches, (batch) =>
  agent(
    `${question}\n\nAsk it of these files, each read in full:\n${batch.map((file) => `- ${file}`).join("\n")}\n\nFlag each problem you find. None is a fine answer, but list any file you couldn't read in full. Someone else checks your flags, so give the place and the evidence for each.`,
    { label: batch.join(", "), phase: "Flag", agentType: "auditor", model: "haiku", schema: flagsSchema },
  ),
);
const unread = batches.flatMap((batch, index) => answers[index]?.unread ?? batch);
const flags = answers.flatMap((answer) => answer?.flags ?? []).map((flag, index) => ({ number: index + 1, ...flag }));
log(`${flags.length} flags from ${files.length - unread.length} of ${files.length} files`);

phase("Check");
const checks = await pipeline(inGroupsOf(FLAGS_PER_CHECK, flags), (group) =>
  agent(
    `The question was: ${question}\n\nA quicker reader flagged these. For each, read the place and the evidence yourself, then say whether it's real, or that you're unsure. Look for what would prove it wrong. Look for no other problems.\n\n${JSON.stringify(group, null, 2)}`,
    {
      label: `Flags ${group[0].number} to ${group.at(-1).number}`,
      phase: "Check",
      agentType: "auditor",
      model: "opus",
      schema: verdictsSchema,
    },
  ),
);
const verdicts = new Map(checks.flatMap((check) => check?.verdicts ?? []).map(({ flag, ...answer }) => [flag, answer]));
const checked = flags.filter(({ number }) => verdicts.has(number)).map((flag) => ({ ...flag, ...verdicts.get(flag.number) }));

return {
  real: checked.filter(({ verdict }) => verdict === "real"),
  notReal: checked.filter(({ verdict }) => verdict === "notReal"),
  unsure: checked.filter(({ verdict }) => verdict === "unsure"),
  // Neither of these is a pass: nobody answered for them.
  unchecked: flags.filter(({ number }) => !verdicts.has(number)),
  unread,
};
