import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { SocialAnswer } from "@/lib/social";
import { replyWords } from "@/words/replies";

/** Inside a form: a tap sends its answer, as `answer`, with whatever else the form holds. */
export function AnswerButtons({
  question,
  answers,
  current,
}: {
  question: ReactNode;
  answers: readonly SocialAnswer[];
  current: SocialAnswer | null;
}): ReactNode {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{question}</legend>
      <div className={cx("grid gap-2", answers.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {answers.map((answer) => (
          <SubmitButton key={answer} name="answer" value={answer} variant={answer === current ? "primary" : "secondary"} className="px-2">
            {answer}
            {answer === current && <span className="sr-only">{replyWords.now}</span>}
          </SubmitButton>
        ))}
      </div>
    </fieldset>
  );
}
