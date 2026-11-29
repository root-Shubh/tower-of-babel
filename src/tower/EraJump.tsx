import type { Floor } from "../content/schema";

export interface EraRun {
  era: string;
  from: Floor;
  to: number;
}

/** Neighbouring floors that share an era, lowest first. */
export function eraRuns(floors: readonly Floor[]): EraRun[] {
  const runs: EraRun[] = [];
  for (const floor of floors) {
    const last = runs[runs.length - 1];
    if (last && last.era === floor.era) last.to = floor.number;
    else runs.push({ era: floor.era, from: floor, to: floor.number });
  }
  return runs;
}

/** Moves up or down the Tower without scrolling past a hundred storeys (SVTOB-94). */
export function EraJump({ floors }: { floors: readonly Floor[] }) {
  return (
    <label className="era-jump">
      <span className="era-jump__label">Jump to</span>
      <select
        className="era-jump__select"
        value=""
        onChange={(event) => {
          document
            .getElementById("storey-" + event.target.value)
            ?.scrollIntoView?.({ block: "center" });
        }}
      >
        <option value="" disabled>
          an era…
        </option>
        {eraRuns(floors).map((run) => (
          <option key={run.from.id} value={run.from.id}>
            {run.from.number === run.to ? run.to : `${run.from.number}–${run.to}`} · {run.era}
          </option>
        ))}
      </select>
    </label>
  );
}
