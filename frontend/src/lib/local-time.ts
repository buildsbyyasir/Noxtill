/**
 * Clock times typed into a form are the user's own local time. These helpers turn a typed
 * date + time into a real instant, and an instant back into what the user should see and edit.
 * (LEDGER B5: the attendance and timesheet correction forms used to append "Z", so 09:00 typed
 * in New York was saved as 09:00 UTC and then displayed as 4:00 AM.)
 */
const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-19" + "09:30" in the browser's zone -> ISO instant. */
export function localWallToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}

/** ISO instant -> "HH:MM" in the browser's zone, for a time input. */
export function localHHMM(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** ISO instant -> "YYYY-MM-DD" in the browser's zone. */
export function localDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
