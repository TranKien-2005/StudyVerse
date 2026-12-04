/** Today's date in Vietnam (YYYY-MM-DD). */
export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
}

function dayOf(value: Date) {
  return value.toISOString().slice(0, 10);
}

/** The semester whose date range contains `date`, if any. */
export function currentSemester<T extends { startsOn: Date; endsOn: Date }>(semesters: T[], date: string) {
  return semesters.find((semester) => dayOf(semester.startsOn) <= date && date <= dayOf(semester.endsOn));
}

export function semesterRange(semester: { startsOn: Date; endsOn: Date } | undefined) {
  return semester ? { startsOn: dayOf(semester.startsOn), endsOn: dayOf(semester.endsOn) } : null;
}

/** First date on or after `from` that falls on `weekday` (1 = Monday ... 7 = Sunday). */
export function weekdayOnOrAfter(from: string, weekday: number) {
  const current = ((new Date(from + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
  return addDays(from, (weekday - current + 7) % 7);
}

export function daysBetween(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}
