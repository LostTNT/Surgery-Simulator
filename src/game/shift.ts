import { CASES, score, type CaseId, type GameState } from "./simulation.ts";

export const rounds = (Object.keys(CASES) as CaseId[]).filter(id => id !== "lab");
export const today = () => Math.floor(Date.now() / 86400000);
export const dailyCase = (day: number) => rounds[day % rounds.length];

export function earnedDaily(run: GameState, day: number) {
  return run.status === "success" && run.caseId === dailyCase(day)
    && run.difficulty !== "resident" && score(run) >= 85;
}
