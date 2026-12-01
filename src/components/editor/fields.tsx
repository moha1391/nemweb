import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/*
 * The building blocks of the editors' side panels, shared by the customers' editor and
 * Admin → Forside so both look and work the same: labelled fields, titled groups,
 * lists of items that open one at a time, and a picker that shows icons rather than names.
 */

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// A titled part of a panel ("Overskrift", "Startformularen" …), so long panels read in chunks.
export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-background/60 p-4">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-30">
      {children}
    </button>
  );
}

export const CharCount = ({ n, max }: { n: number; max: number }) => <div className={`text-right text-xs ${n > max ? "text-destructive" : "text-muted-foreground"}`}>{n}/{max}</div>;

// A heading in two lines: the second line is shown in the brand colour.
export function TwoLineField({ value, onChange, label = "Overskrift" }: { value: { title: string; highlight: string }; onChange: (v: Partial<{ title: string; highlight: string }>) => void; label?: string }) {
  return (
    <Field label={label}>
      <Input value={value.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="Første linje" />
      <Input value={value.highlight} onChange={(e) => onChange({ highlight: e.target.value })} placeholder="Anden linje (i farve)" />
    </Field>
  );
}

export function IconPicker<K extends string>({ value, icons, onChange }: { value: K; icons: Record<K, React.ComponentType<{ className?: string }>>; onChange: (k: K) => void }) {
  return (
    <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Ikon">
      {(Object.keys(icons) as K[]).map((k) => {
        const Icon = icons[k] as React.ComponentType<{ className?: string }>;
        const on = k === value;
        return (
          <button key={k} type="button" role="radio" aria-checked={on} aria-label={k} onClick={() => onChange(k)} className={`grid aspect-square place-items-center rounded-xl border transition ${on ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"}`}>
            <Icon className="h-5 w-5" />
          </button>
        );
      })}
    </div>
  );
}

export type ItemSummary = { title: string; text?: string | undefined; icon?: ReactNode; image?: string | undefined };

/*
 * A list of things (facts, quotes, questions …) shown as closed rows with their title, like the
 * services list. Tapping a row opens its fields below it; only one is open at a time.
 */
export function ItemList<T>({
  items,
  max = 50,
  onChange,
  fresh,
  addLabel,
  summary,
  render,
  empty,
}: {
  items: T[];
  max?: number;
  onChange: (v: T[]) => void;
  fresh: () => T;
  addLabel: string;
  summary: (it: T, i: number) => ItemSummary;
  render: (it: T, update: (patch: Partial<T> | T) => void) => ReactNode;
  empty?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const update = (i: number) => (patch: Partial<T> | T) => onChange(items.map((x, j) => (j === i ? (Array.isArray(patch) || typeof patch !== "object" ? (patch as T) : { ...x, ...patch }) : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const a = [...items];
    [a[i], a[j]] = [a[j]!, a[i]!];
    onChange(a);
    if (open === i) setOpen(j);
    else if (open === j) setOpen(i);
  };
  const remove = (i: number) => {
    onChange(items.filter((_, j) => j !== i));
    if (open === i) setOpen(null);
    else if (open !== null && open > i) setOpen(open - 1);
  };
  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {items.map((it, i) => {
          const s = summary(it, i);
          const on = open === i;
          return (
            <li key={i} className={`rounded-2xl border bg-card transition ${on ? "border-primary/50 shadow-sm" : "border-border hover:border-foreground/30"}`}>
              <div className="flex items-center gap-1 pr-1.5">
                <button type="button" onClick={() => setOpen(on ? null : i)} aria-expanded={on} className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left">
                  {s.image ? (
                    <img src={s.image} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                  ) : s.icon ? (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{s.icon}</span>
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-[13px] font-bold text-muted-foreground">{i + 1}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[15px] font-semibold ${s.title ? "" : "text-muted-foreground"}`}>{s.title || "Uden titel"}</span>
                    {s.text && <span className="block truncate text-[13px] text-muted-foreground">{s.text}</span>}
                  </span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition ${on ? "rotate-180" : ""}`} />
                </button>
                <IconBtn label="Flyt op" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
                <IconBtn label="Flyt ned" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
              </div>
              {on && (
                <div className="space-y-3 border-t border-border p-3">
                  {render(it, update(i))}
                  <button type="button" onClick={() => remove(i)} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-3.5 w-3.5" /> Fjern
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!items.length && empty && <p className="rounded-xl bg-secondary p-4 text-[14px] text-muted-foreground">{empty}</p>}
      {items.length < max && (
        <button
          type="button"
          onClick={() => {
            onChange([...items, fresh()]);
            setOpen(items.length);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 py-3 text-[15px] font-semibold transition hover:border-primary hover:bg-primary/10"
        >
          <Plus className="h-4 w-4" /> {addLabel}
        </button>
      )}
    </div>
  );
}
