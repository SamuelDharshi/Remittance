// Browser-only: schedules live in this browser's storage, next to the burner wallet. Nothing is sent to a server.
import { markCycle, parseSchedules, type Mark, type Schedule } from "./schedule";

const KEY = "remittance.schedules";

export function loadSchedules(): Schedule[] {
  try { return parseSchedules(localStorage.getItem(KEY)); } catch { return []; }
}
/** False when storage is blocked, so the page can say the schedule will not be kept. */
export function saveSchedules(list: Schedule[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}
export function setMark(id: string, date: string, mark: Mark | null): Schedule[] {
  const next = markCycle(loadSchedules(), id, date, mark);
  saveSchedules(next);
  return next;
}
