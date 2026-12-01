import { WEEKDAYS, type OpeningHours } from "@/lib/site";

export function HoursEditor({ value, onChange }: { value: OpeningHours; onChange: (h: OpeningHours) => void }) {
  const set = (i: number, patch: Partial<OpeningHours[number]>) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const field = "h-9 rounded-md border border-input bg-background px-2 text-sm disabled:opacity-40";
  return (
    <div className="space-y-1.5">
      {WEEKDAYS.map((day, i) => {
        const d = value[i]!;
        return (
          <div key={day} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!d.closed} onChange={(e) => set(i, { closed: !e.target.checked })} aria-label={`Åben ${day.toLowerCase()}`} />
              {day.slice(0, 3)}
            </label>
            {d.closed ? (
              <span className="text-muted-foreground">Lukket</span>
            ) : (
              <span className="flex items-center gap-1.5">
                <input type="time" value={d.open} onChange={(e) => set(i, { open: e.target.value })} className={field} aria-label={`${day} åbner`} />
                –
                <input type="time" value={d.close} onChange={(e) => set(i, { close: e.target.value })} className={field} aria-label={`${day} lukker`} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
