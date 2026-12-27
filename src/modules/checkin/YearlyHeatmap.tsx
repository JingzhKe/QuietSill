import React, { useMemo } from 'react';
import type { CheckinRecord } from '@/types/workbench';

interface YearlyHeatmapProps {
  records: CheckinRecord[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

export const YearlyHeatmap: React.FC<YearlyHeatmapProps> = ({
  records,
  selectedDate,
  onSelectDate,
}) => {
  const recordMap = useMemo(() => {
    const m = new Map<string, CheckinRecord>();
    for (const r of records) m.set(r.date, r);
    return m;
  }, [records]);

  const weeks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - 364);
    // Align to Sunday
    start.setDate(start.getDate() - start.getDay());

    const cols: Array<Array<{ date: string; level: number; record?: CheckinRecord }>> = [];
    const cur = new Date(start);
    while (cur <= today) {
      const week: Array<{ date: string; level: number; record?: CheckinRecord }> = [];
      for (let d = 0; d < 7; d++) {
        const ds = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(
          cur.getDate()
        ).padStart(2, '0')}`;
        const rec = recordMap.get(ds);
        let level = 0;
        if (rec) {
          if (rec.focusMinutes >= 120) level = 4;
          else if (rec.focusMinutes >= 60) level = 3;
          else if (rec.focusMinutes >= 25) level = 2;
          else level = 1;
        }
        week.push({ date: ds, level, record: rec });
        cur.setDate(cur.getDate() + 1);
      }
      cols.push(week);
    }
    return cols;
  }, [recordMap]);

  const levelClass = (lvl: number) => {
    if (lvl === 0) return 'bg-surface-muted/80';
    if (lvl === 1) return 'bg-accent/30';
    if (lvl === 2) return 'bg-accent/55';
    if (lvl === 3) return 'bg-accent/80';
    return 'bg-accent';
  };

  return (
    <div className="overflow-x-auto pb-2">
      <div className="inline-flex gap-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {week.map((cell) => {
              const isSelected = cell.date === selectedDate;
              return (
                <button
                  key={cell.date}
                  onClick={() => onSelectDate(cell.date)}
                  title={`${cell.date}${
                    cell.record
                      ? ` · 已签到 · 专注 ${cell.record.focusMinutes} 分钟`
                      : ' · 未签到'
                  }`}
                  className={`h-3 w-3 rounded-[3px] transition ${levelClass(cell.level)} ${
                    isSelected ? 'ring-2 ring-ink ring-offset-1 ring-offset-surface-elevated' : ''
                  }`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-ink-muted">
        <span>少</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <span key={l} className={`h-3 w-3 rounded-[3px] ${levelClass(l)}`} />
        ))}
        <span>多</span>
      </div>
    </div>
  );
};
