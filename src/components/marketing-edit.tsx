// Editing NemWeb's own pages right in the preview of Admin → Forside: texts become editable,
// sections clickable, and the page takes its draft from the editor that frames it.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Clock, Dices, Heart, ImageIcon, Layers, Palette, Search, ShieldCheck, Smartphone, Sparkles, Star, Zap } from "lucide-react";
import type { z } from "zod";
import { PREVIEW_DRAFT, PREVIEW_EDIT, PREVIEW_READY, PREVIEW_SCROLL, PREVIEW_SELECT, PREVIEW_SELECTED } from "@/lib/home-content";

// Icons cards can use (see FACT_ICONS in src/lib/home-content.ts).
export const ICONS = { palette: Palette, layers: Layers, dices: Dices, image: ImageIcon, shield: ShieldCheck, phone: Smartphone, zap: Zap, clock: Clock, heart: Heart, star: Star, search: Search, sparkles: Sparkles } as const;

// In the editor's preview: texts can be edited on the page and sections are clickable.
export interface HomeEditing {
  edit: (path: string, value: string) => void;
  select: (section: string) => void;
  selected: string | null;
}
export const Editing = createContext<HomeEditing | null>(null);

// A text on the page; in the editor's preview it can be clicked and typed into.
export function E({ path, value, multiline = false, placeholder }: { path: string; value: string; multiline?: boolean; placeholder?: string }) {
  const ed = useContext(Editing);
  if (!ed) return <>{value}</>;
  return (
    <span
      key={value}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      title="Klik for at rette"
      data-placeholder={placeholder}
      className="cursor-text rounded-[4px] outline-none transition hover:bg-primary/10 focus:bg-primary/10 focus:ring-2 focus:ring-primary empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        // Inside buttons (questions), space and enter must not toggle them.
        e.stopPropagation();
        if (e.key === "Enter" && !multiline) {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.currentTarget.textContent = value;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? "").replace(multiline ? /[ \t]+/g : /\s+/g, " ").trim();
        if (next !== value) ed.edit(path, next);
      }}
    >
      {value}
    </span>
  );
}

// A section of the page; in the preview a click opens it in the editor's panel.
export function Block({ id, as: As = "section", className = "", children, ...rest }: { id: string; as?: "section" | "div"; className?: string; children: ReactNode; [k: string]: unknown }) {
  const ed = useContext(Editing);
  const tools = ed ? `relative cursor-pointer outline-offset-[-3px] transition ${ed.selected === id ? "outline outline-2 outline-primary" : "hover:outline hover:outline-2 hover:outline-primary/40"}` : "";
  return (
    <As data-home={id} className={`${className} ${tools}`} onClick={ed ? () => ed.select(id) : undefined} {...rest}>
      {children}
    </As>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="tag">{children}</span>;
}

// A heading in two lines; the second in the brand colour. Either may be empty.
export function Two({ title, highlight, path }: { title: string; highlight: string; path?: string }) {
  const ed = useContext(Editing);
  if (path && ed)
    return (
      <>
        <E path={`${path}.title`} value={title} placeholder="Første linje" />
        <br />
        <span className="text-leaf"><E path={`${path}.highlight`} value={highlight} placeholder="Anden linje" /></span>
      </>
    );
  return (
    <>
      {title}
      {title && highlight && <br />}
      {highlight && <span className="text-leaf">{highlight}</span>}
    </>
  );
}


// In preview (?preview=true inside the editor's frame), the page takes its content from the
// editor (same origin only) and tells it about clicks on sections and texts edited on the page.
export function usePreview<T>(on: boolean, schema: z.ZodType<T>): { draft: T | null; editing: HomeEditing | null } {
  const [draft, setDraft] = useState<T | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const framed = on && typeof window !== "undefined" && window.parent !== window;
  useEffect(() => {
    if (!framed) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const msg = e.data as { type?: string; content?: unknown; section?: string | null };
      if (msg.type === PREVIEW_DRAFT) {
        const parsed = schema.safeParse(msg.content);
        if (parsed.success) setDraft(parsed.data);
      }
      if (msg.type === PREVIEW_SELECTED) setSelected(msg.section ?? null);
      if (msg.type === PREVIEW_SCROLL && msg.section) document.querySelector(`[data-home="${msg.section}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    // Links and buttons stay on the page: the preview is for editing, not for leaving.
    const stay = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest("a")) e.preventDefault();
    };
    window.addEventListener("message", onMessage);
    document.addEventListener("click", stay, true);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", stay, true);
    };
  }, [framed, schema]);
  const post = (msg: object) => window.parent.postMessage(msg, window.location.origin);
  const editing: HomeEditing | null = framed && draft
    ? { selected, select: (section) => post({ type: PREVIEW_SELECT, section }), edit: (path, value) => post({ type: PREVIEW_EDIT, path, value }) }
    : null;
  return { draft, editing };
}

export const useEditing = () => useContext(Editing);
