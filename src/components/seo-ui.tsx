import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, CircleAlert, Monitor, Smartphone } from "lucide-react";
import { CATEGORY_LABEL, scoreLabel, scoreTone, words, type CheckStatus, type SeoCategory, type SeoCheck } from "@/lib/seo";

/*
 * The pieces of the Google module shared by the editor's panel and the portal's Google page:
 * the score, the list of checks, and how the site looks in Google's results. Status always
 * comes with an icon and a word, never colour alone.
 */

const TONE = {
  good: { ring: "#16a34a", text: "text-emerald-700 dark:text-emerald-300", bg: "bg-emerald-500/10", icon: CheckCircle2, word: "I orden" },
  ok: { ring: "#d97706", text: "text-amber-700 dark:text-amber-300", bg: "bg-amber-500/10", icon: CircleAlert, word: "Kan forbedres" },
  bad: { ring: "#dc2626", text: "text-red-700 dark:text-red-300", bg: "bg-red-500/10", icon: AlertTriangle, word: "Ret dette" },
} as const;

export function ScoreRing({ score, size = 112 }: { score: number; size?: number }) {
  const tone = TONE[scoreTone(score)];
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`SEO-score ${score} af 100: ${scoreLabel(score)}`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-border" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={tone.ring} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display font-bold leading-none" style={{ fontSize: size * 0.3 }}>{score}</div>
          <div className="text-[11px] text-muted-foreground">af 100</div>
        </div>
      </div>
    </div>
  );
}

export function StatusIcon({ status, className = "h-4 w-4" }: { status: CheckStatus; className?: string }) {
  const T = TONE[status];
  return <T.icon className={`${className} shrink-0 ${T.text}`} aria-label={T.word} />;
}

export function ScoreSummary({ score, checks }: { score: number; checks: SeoCheck[] }) {
  const todo = checks.filter((c) => c.status !== "good").length;
  return (
    <div className="flex items-center gap-4">
      <ScoreRing score={score} />
      <div className="min-w-0">
        <p className={`font-display text-xl font-bold ${TONE[scoreTone(score)].text}`}>{scoreLabel(score)}</p>
        <p className="mt-1 text-[14px] text-muted-foreground">{todo ? `${todo} ting kan gøre siden stærkere i Google.` : "Siden følger alle rådene. Flot!"}</p>
      </div>
    </div>
  );
}

const ORDER: Record<CheckStatus, number> = { bad: 0, ok: 1, good: 2 };

// The checks, the most important problems first; the ones in order folded away.
export function CheckList({ checks, fixButton, limit }: { checks: SeoCheck[]; fixButton?: ((c: SeoCheck) => ReactNode) | undefined; limit?: number | undefined }) {
  const todo = checks.filter((c) => c.status !== "good").sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.weight - a.weight);
  const done = checks.filter((c) => c.status === "good");
  const shown = limit ? todo.slice(0, limit) : todo;
  return (
    <div className="space-y-4">
      {shown.length > 0 && (
        <ul className="space-y-2">
          {shown.map((c) => <CheckRow key={c.id} c={c} fix={fixButton?.(c)} />)}
        </ul>
      )}
      {!limit && done.length > 0 && (
        <details className="group rounded-2xl border border-border">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[14px] font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" /> {done.length} ting er i orden
            <ChevronDown className="ml-auto h-4 w-4 transition group-open:rotate-180" />
          </summary>
          <ul className="space-y-1 px-4 pb-3">
            {Object.keys(CATEGORY_LABEL).map((cat) => {
              const list = done.filter((c) => c.category === (cat as SeoCategory));
              return list.length ? (
                <li key={cat} className="pt-2">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">{CATEGORY_LABEL[cat as SeoCategory]}</p>
                  <ul className="mt-1 space-y-1">
                    {list.map((c) => <li key={c.id} className="flex items-start gap-2 text-[14px]"><StatusIcon status="good" className="mt-0.5 h-4 w-4" />{c.title}</li>)}
                  </ul>
                </li>
              ) : null;
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

function CheckRow({ c, fix }: { c: SeoCheck; fix?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={`rounded-2xl border border-border ${open ? "bg-card" : ""}`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-3 text-left">
        <StatusIcon status={c.status} className="mt-0.5 h-5 w-5" />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-snug">{c.title}</span>
          <span className="block text-[12px] text-muted-foreground">{CATEGORY_LABEL[c.category]}</span>
        </span>
        <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-3 px-4 pb-4 pl-12 text-[14px]">
          <p className="text-muted-foreground">{c.advice}</p>
          {fix}
        </div>
      )}
    </li>
  );
}

// Bold where the keyword's words are, as Google does in its results.
function Bold({ text, keyword }: { text: string; keyword: string }) {
  const kw = words(keyword).filter((w) => w.length > 2);
  if (!kw.length) return <>{text}</>;
  const parts = text.split(/(\s+)/);
  return <>{parts.map((p, i) => (kw.some((k) => p.toLowerCase().replace(/[^a-z0-9æøå]/g, "").startsWith(k)) ? <b key={i}>{p}</b> : p))}</>;
}

// The site as a result in Google, on a computer or a phone (where less of the title fits).
export function SearchPreview({ title, description, url, name, keyword = "" }: { title: string; description: string; url: string; name: string; keyword?: string }) {
  const [device, setDevice] = useState<"desktop" | "mobile">("mobile");
  const max = device === "mobile" ? { t: 55, d: 120 } : { t: 60, d: 158 };
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, "")} …` : s);
  return (
    <div className="rounded-2xl border border-border bg-white p-4 text-[#202124]">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[#5f6368]">Sådan ser I ud i Google</span>
        <span className="flex rounded-lg bg-[#f1f3f4] p-0.5" role="radiogroup" aria-label="Vis som">
          {([["mobile", Smartphone, "Mobil"], ["desktop", Monitor, "Computer"]] as const).map(([k, Icon, label]) => (
            <button key={k} type="button" role="radio" aria-checked={device === k} aria-label={label} onClick={() => setDevice(k)} className={`grid h-7 w-8 place-items-center rounded-md ${device === k ? "bg-white shadow-sm" : "text-[#5f6368]"}`}><Icon className="h-3.5 w-3.5" /></button>
          ))}
        </span>
      </div>
      <div className={device === "mobile" ? "max-w-[360px]" : ""}>
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-[#f1f3f4] text-[12px] font-bold">{name.charAt(0).toUpperCase()}</span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[14px]">{name}</span>
            <span className="block truncate text-[12px] text-[#4d5156]">{url}</span>
          </span>
        </div>
        <p className="mt-1.5 text-[20px] leading-snug text-[#1a0dab]" style={{ fontFamily: "Arial, sans-serif" }}>{cut(title || name, max.t)}</p>
        <p className="mt-1 text-[14px] leading-snug text-[#4d5156]" style={{ fontFamily: "Arial, sans-serif" }}>{description ? <Bold text={cut(description, max.d)} keyword={keyword} /> : <i>Ingen beskrivelse. Google viser så et tilfældigt udsnit af siden.</i>}</p>
      </div>
    </div>
  );
}

// A length meter under a text field: green in the good range, amber close to it, red outside.
export function LengthBar({ n, min, max }: { n: number; min: number; max: number }) {
  const status: CheckStatus = n >= min && n <= max ? "good" : n >= min * 0.6 && n <= max + 12 ? "ok" : "bad";
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (n / max) * 100)}%`, background: TONE[status].ring }} />
      </div>
      <span className={`text-[12px] tabular-nums ${TONE[status].text}`}>{n}/{max}</span>
    </div>
  );
}
