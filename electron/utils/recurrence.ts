import type { TodoRecurrence } from '../../src/types/workbench';

function formatDateYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYmd(str: string): Date | null {
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function computeNextDueDate(
  currentDueDate: string | null,
  recurrence: TodoRecurrence,
  todayYmd: string
): string | null {
  if (!recurrence || recurrence === 'none') return currentDueDate;

  const base =
    (currentDueDate && parseYmd(currentDueDate)) ||
    parseYmd(todayYmd) ||
    new Date();

  // If current due date is in the past, advance from today so the next occurrence isn't stale
  const todayDate = parseYmd(todayYmd) ?? new Date();
  const anchor = base.getTime() < todayDate.getTime() ? new Date(todayDate.getTime()) : new Date(base.getTime());

  if (recurrence === 'daily') {
    anchor.setDate(anchor.getDate() + 1);
    return formatDateYmd(anchor);
  }

  if (recurrence === 'weekdays') {
    anchor.setDate(anchor.getDate() + 1);
    while (anchor.getDay() === 0 || anchor.getDay() === 6) {
      anchor.setDate(anchor.getDate() + 1);
    }
    return formatDateYmd(anchor);
  }

  if (recurrence === 'weekly') {
    anchor.setDate(anchor.getDate() + 7);
    return formatDateYmd(anchor);
  }

  if (recurrence === 'monthly') {
    const origDay = anchor.getDate();
    anchor.setDate(1);
    anchor.setMonth(anchor.getMonth() + 1);
    const lastDay = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
    anchor.setDate(Math.min(origDay, lastDay));
    return formatDateYmd(anchor);
  }

  return currentDueDate;
}
