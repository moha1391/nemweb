import type { ReactNode } from "react";
import { Lock, type LucideIcon } from "lucide-react";

/*
 * The row of tasks under an editor's top bar (Design, Farver, Menu, Afsnit …). The same in
 * the customers' editor and Admin → Forside, and the same on every page of a site: each task
 * opens its own panel. Groups are split by a thin line; a fade at the edge shows there is more.
 */
export type Task = { id: string; label: string; icon: LucideIcon; locked?: boolean; badge?: number };

export function TaskBar({ groups, active, onPick, end }: { groups: Task[][]; active: string | null; onPick: (id: string) => void; end?: ReactNode }) {
  return (
    <div className="relative shrink-0 border-b border-border bg-card">
      <nav aria-label="Rediger" className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-2 py-2 pr-10 sm:px-4">
        {groups.map((group, g) => (
          <div key={g} className="flex shrink-0 items-center gap-1.5">
            {g > 0 && <span aria-hidden className="mx-1.5 h-7 w-px shrink-0 bg-border" />}
            {group.map((t) => {
              const on = active === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onPick(t.id)}
                  aria-pressed={on}
                  aria-label={t.locked ? `${t.label} (kræver en plan)` : t.label}
                  className={`relative flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-[14px] font-semibold transition ${on ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/20" : t.locked ? "border-dashed border-border bg-secondary/40 text-muted-foreground hover:text-foreground" : "border-border bg-card text-foreground hover:border-foreground/30"}`}
                >
                  {t.locked ? <span className="grid h-5 w-5 place-items-center rounded-full bg-foreground text-background"><Lock className="h-3 w-3" /></span> : <t.icon className="h-4 w-4" />}
                  {t.label}
                  {!!t.badge && !t.locked && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] text-primary-foreground">{t.badge}</span>}
                </button>
              );
            })}
          </div>
        ))}
        {end}
      </nav>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-card to-transparent" />
    </div>
  );
}
