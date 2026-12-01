import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Small building blocks shared by the admin pages.

export function PageHeader({ title, description, actions }: { title: string; description?: string | undefined; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[14px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, actions, className = "" }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-border bg-card ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-[14px] font-semibold">{title}</h2>
          {actions}
        </div>
      )}
      <div>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-[12px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

const TONES = {
  good: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  bad: "bg-red-500/15 text-red-700 dark:text-red-300",
  neutral: "bg-secondary text-muted-foreground",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium ${TONES[tone]}`}>{children}</span>;
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: string | false }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[14px]">
        <thead className="border-b border-border text-[12px] uppercase tracking-wide text-muted-foreground">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-4 py-2.5 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
      {empty && <p className="px-4 py-10 text-center text-[14px] text-muted-foreground">{empty}</p>}
    </div>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-2.5 align-middle ${className}`}>{children}</td>;
}

export function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-[13px] text-muted-foreground">
      <span className="tabular-nums">{total.toLocaleString("da-DK")} i alt</span>
      <div className="flex items-center gap-2">
        <button type="button" className="rounded-md p-1 hover:bg-secondary disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Forrige side">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="tabular-nums">
          Side {page} af {pages}
        </span>
        <button type="button" className="rounded-md p-1 hover:bg-secondary disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Næste side">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString("da-DK", { dateStyle: "short", timeStyle: "short" }) : "–");
export const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("da-DK") : "–");
export const kr = (n: number) => `${n.toLocaleString("da-DK")} kr.`;
