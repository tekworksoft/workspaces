/** Local calendar dates as 'YYYY-MM-DD' strings, avoiding time-zone shifts. */
export type IsoDate = string;

export function toIso(d: Date): IsoDate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromIso(iso: IsoDate): Date {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(): IsoDate {
  return toIso(new Date());
}

export function addDaysIso(iso: IsoDate, days: number): IsoDate {
  const d = fromIso(iso);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

export function addMonthsIso(iso: IsoDate, months: number): IsoDate {
  const d = fromIso(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toIso(d);
}

/** First day of the week for the user's locale (0 = Sunday, 1 = Monday). */
export function weekStart(locale = navigator.language): number {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      weekInfo?: { firstDay: number };
      getWeekInfo?: () => { firstDay: number };
    };
    const first = info.getWeekInfo?.().firstDay ?? info.weekInfo?.firstDay ?? 1;
    return first % 7;
  } catch {
    return 1;
  }
}

/** The 6×7 grid of days shown for the month containing `iso`. */
export function monthGrid(iso: IsoDate, firstDay: number): IsoDate[] {
  const d = fromIso(iso);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const offset = (first.getDay() - firstDay + 7) % 7;
  const start = new Date(first);
  start.setDate(1 - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    return toIso(day);
  });
}

export function sameMonth(a: IsoDate, b: IsoDate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/** "Today", "Tomorrow", "Yesterday", "in 3 days", "2 days ago" or null for far dates. */
export function relativeDay(iso: IsoDate, today = todayIso()): string | null {
  const diff = Math.round((fromIso(iso).getTime() - fromIso(today).getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff <= 7) return `in ${diff} days`;
  if (diff < -1 && diff >= -7) return `${-diff} days ago`;
  return null;
}

export function formatIso(
  iso: IsoDate,
  opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' },
): string {
  return fromIso(iso).toLocaleDateString(undefined, opts);
}
