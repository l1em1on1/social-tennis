import { ladderWords } from "@/words/ladder";
import { leagueSetupWords } from "@/words/league-setup";
// For the league and challenge forms alone, so not an entry of its own ("use client").
import { useState, type ReactNode } from "react";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { Note } from "@/components/ui/note";
import { Select } from "@/components/ui/select";
import { DIVISION_SIZE, isValidCombination, type LeagueStructure, type LeagueType, type StageRoll, type StandingsMode } from "@/lib/league";
import { LEAGUE_TYPES, STANDINGS_MODES, describeScoreFormat } from "@/words/league-setup";

/** Matches the API's limit (League.NameMaxLength). */
const NAME_MAX_LENGTH = 200;

/** What the API said of a field, if it refused it. */
export type ErrorOf = (field: string) => string | undefined;

function ErrorLine({ message }: { message: string | undefined }): ReactNode {
  return message && <p className="text-sm font-medium text-danger">{message}</p>;
}

export function LeagueName({ error }: { error: ErrorOf }): ReactNode {
  const [name, setName] = useState("");
  return (
    <Field id="league-name" label={leagueSetupWords.name} hint={leagueSetupWords.nameHint} error={error("name")}>
      {(control) => (
        <Input
          {...control}
          name="name"
          required
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      )}
    </Field>
  );
}

export function TypeAndStructure({
  type,
  structure,
  onType,
  onStructure,
  error,
}: {
  type: LeagueType;
  structure: LeagueStructure;
  onType: (type: LeagueType) => void;
  onStructure: (structure: LeagueStructure) => void;
  error: ErrorOf;
}): ReactNode {
  return (
    <>
      <Field
        id="league-type"
        label={leagueSetupWords.type}
        hint={structure === "Knockout" ? leagueSetupWords.knockoutHint : undefined}
        error={error("type")}
      >
        {(control) => (
          <Select {...control} name="type" value={type} onChange={(event) => onType(event.target.value as LeagueType)}>
            {LEAGUE_TYPES.map((option) => (
              <option key={option.value} value={option.value} disabled={!isValidCombination(option.value, structure)}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <ChoiceGroup
        name="structure"
        legend={leagueSetupWords.structure}
        value={structure}
        onChange={onStructure}
        choices={[
          { value: "Divisional", label: leagueSetupWords.ladder },
          { value: "Knockout", label: leagueSetupWords.knockout, disabled: !isValidCombination(type, "Knockout") },
        ]}
        hint={
          type === "Foursomes"
            ? leagueSetupWords.foursomesHint
            : structure === "Divisional"
              ? leagueSetupWords.ladderHint
              : leagueSetupWords.bracketHint
        }
        error={error("structure")}
      />
    </>
  );
}

export function LeagueDates({ today, error }: { today: string; error: ErrorOf }): ReactNode {
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <Field id="league-start" label={leagueSetupWords.starts} error={error("startDate")}>
        {(control) => (
          <Input
            {...control}
            name="startDate"
            type="date"
            required
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        )}
      </Field>
      <Field id="league-end" label={leagueSetupWords.ends} error={error("endDate")}>
        {(control) => (
          <Input
            {...control}
            name="endDate"
            type="date"
            required
            min={startDate || undefined}
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        )}
      </Field>
    </div>
  );
}

export function StageLength({ structure, error }: { structure: LeagueStructure; error: ErrorOf }): ReactNode {
  const [stageCount, setStageCount] = useState("1");
  const [stageUnit, setStageUnit] = useState<"Months" | "Weeks">("Months");
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">
        {structure === "Divisional" ? leagueSetupWords.divisionLength : leagueSetupWords.roundLength}
      </legend>
      <div className="flex gap-2">
        <Input
          name="stageCount"
          type="number"
          inputMode="numeric"
          min={1}
          max={12}
          step={1}
          required
          value={stageCount}
          onChange={(event) => setStageCount(event.target.value)}
          aria-label={leagueSetupWords.stageLength}
          aria-invalid={error("stageLength.count") ? true : undefined}
          className="w-24"
        />
        <Select
          name="stageUnit"
          value={stageUnit}
          onChange={(event) => setStageUnit(event.target.value as "Months" | "Weeks")}
          aria-label={leagueSetupWords.unit}
        >
          <option value="Months">{leagueSetupWords.months}</option>
          <option value="Weeks">{leagueSetupWords.weeks}</option>
        </Select>
      </div>
      <ErrorLine message={error("stageLength.count")} />
    </fieldset>
  );
}

/**
 * In the form for a Knockout too, where it shows nothing: so what was chosen is
 * still there if the Manager goes back to Divisions.
 */
export function DivisionChoices({ type, structure, error }: { type: LeagueType; structure: LeagueStructure; error: ErrorOf }): ReactNode {
  const [divisionSize, setDivisionSize] = useState(String(DIVISION_SIZE.default));
  const [standingsMode, setStandingsMode] = useState<StandingsMode>("Standard");
  const [stageRoll, setStageRoll] = useState<StageRoll>("Manual");
  return (
    <>
      {structure === "Divisional" && type !== "Foursomes" && (
        <Field
          id="league-division-size"
          label={leagueSetupWords.divisionSize}
          hint={leagueSetupWords.divisionSizeHint}
          error={error("divisionSize")}
        >
          {(control) => (
            <Input
              {...control}
              name="divisionSize"
              type="number"
              inputMode="numeric"
              min={DIVISION_SIZE.min}
              max={DIVISION_SIZE.max}
              step={1}
              required
              value={divisionSize}
              onChange={(event) => setDivisionSize(event.target.value)}
              className="w-24"
            />
          )}
        </Field>
      )}

      {structure === "Divisional" && type !== "Foursomes" && (
        <ChoiceGroup
          name="standingsMode"
          legend={leagueSetupWords.standings}
          value={standingsMode}
          onChange={setStandingsMode}
          choices={STANDINGS_MODES.map(({ value, label }) => ({ value, label }))}
          hint={STANDINGS_MODES.find((mode) => mode.value === standingsMode)?.rule}
          error={error("standingsMode")}
        />
      )}

      {structure === "Divisional" && (
        <ChoiceGroup
          name="stageRoll"
          legend={leagueSetupWords.roll}
          value={stageRoll}
          onChange={setStageRoll}
          choices={[
            { value: "Manual", label: leagueSetupWords.manual },
            { value: "Automatic", label: leagueSetupWords.automatic },
          ]}
          hint={stageRoll === "Manual" ? leagueSetupWords.manualHint : leagueSetupWords.automaticHint}
          error={error("stageRoll")}
        />
      )}
    </>
  );
}

export function ScoreFormatChoices({ error }: { error: ErrorOf }): ReactNode {
  const [gamesPerSet, setGamesPerSet] = useState<"6" | "9">("6");
  const [setsPerGame, setSetsPerGame] = useState<"1" | "3">("1");
  const [matchTiebreak, setMatchTiebreak] = useState(false);
  const preview = describeScoreFormat({
    gamesPerSet: Number(gamesPerSet),
    setsPerGame: Number(setsPerGame),
    matchTiebreakDecider: setsPerGame === "3" && matchTiebreak,
  });
  return (
    <>
      <ChoiceGroup
        name="gamesPerSet"
        legend={leagueSetupWords.gamesPerSet}
        value={gamesPerSet}
        onChange={setGamesPerSet}
        choices={[
          { value: "6", label: "6" },
          { value: "9", label: "9" },
        ]}
        error={error("scoreFormat.gamesPerSet")}
      />

      <ChoiceGroup
        name="setsPerGame"
        legend={leagueSetupWords.sets}
        value={setsPerGame}
        onChange={setSetsPerGame}
        choices={[
          { value: "1", label: leagueSetupWords.oneSet },
          { value: "3", label: leagueSetupWords.bestOfThree },
        ]}
        error={error("scoreFormat.setsPerGame")}
      />

      {setsPerGame === "3" && (
        <Checkbox
          name="matchTiebreakDecider"
          checked={matchTiebreak}
          onChange={(event) => setMatchTiebreak(event.target.checked)}
          label={leagueSetupWords.decider}
          hint={leagueSetupWords.deciderHint}
        />
      )}
      <ErrorLine message={error("scoreFormat.matchTiebreakDecider")} />

      <Note>
        <p>
          <strong>{leagueSetupWords.format}</strong> {preview}.
        </p>
      </Note>
    </>
  );
}

export function SubsAndConfirming({ error }: { error: ErrorOf }): ReactNode {
  const [substitutesAllowed, setSubstitutesAllowed] = useState(true);
  const [confirmScores, setConfirmScores] = useState(false);
  return (
    <>
      {/* Subs: on unless the Manager unticks it, and changeable later on the League's page. */}
      <Checkbox
        name="substitutesAllowed"
        checked={substitutesAllowed}
        onChange={(event) => setSubstitutesAllowed(event.target.checked)}
        label={leagueSetupWords.subs}
        hint={leagueSetupWords.subsHint}
      />
      <ErrorLine message={error("substitutesAllowed")} />

      <Checkbox
        name="confirmScores"
        checked={confirmScores}
        onChange={(event) => setConfirmScores(event.target.checked)}
        label={ladderWords.confirm}
        hint={leagueSetupWords.confirmHint}
      />
    </>
  );
}
