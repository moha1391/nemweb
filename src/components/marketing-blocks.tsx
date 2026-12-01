import { Link } from "@tanstack/react-router";
import { useImageAlt } from "@/components/marketing-shell";
import { ArrowRight, ImageIcon, Sparkles } from "lucide-react";
import { E, ICONS } from "@/components/marketing-edit";
import type { FACT_ICONS } from "@/lib/home-content";

/*
 * Parts shared by NemWeb's front page and its own pages, so a gallery or a list of services
 * looks the same wherever admin puts it. `base` is where the texts are in the content (for
 * editing right on the page), e.g. "services" or "blocks.2".
 */

type ServiceItem = { icon: (typeof FACT_ICONS)[number]; title: string; text: string; image: string; link: string };

export function ServiceCards({ items, base, editing }: { items: ServiceItem[]; base: string; editing: boolean }) {
  const alt = useImageAlt();
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it, j) => {
        const Icon = ICONS[it.icon] ?? Sparkles;
        const more = it.link && (
          <span className="mt-4 inline-flex items-center gap-1 text-[14px] font-semibold text-primary">Læs mere <ArrowRight className="h-4 w-4" /></span>
        );
        const body = (
          <>
            {it.image ? (
              <img src={it.image} alt={alt(it.image)} loading="lazy" className="aspect-[16/10] w-full rounded-2xl object-cover" />
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/35 text-primary"><Icon className="h-6 w-6" /></span>
            )}
            <h3 className="mt-5 font-display text-[19px]"><E path={`${base}.items.${j}.title`} value={it.title} placeholder="Ydelse" /></h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground"><E path={`${base}.items.${j}.text`} value={it.text} multiline placeholder="Kort om ydelsen" /></p>
            {more}
          </>
        );
        const cls = "flex flex-col rounded-[26px] border border-border bg-card p-6 shadow-card transition";
        // In the editor the texts are typed into, so the card is not a link there.
        return it.link && !editing ? (
          <Link key={j} to="/$page" params={{ page: it.link }} className={`${cls} hover:-translate-y-0.5 hover:border-primary/40`}>{body}</Link>
        ) : (
          <div key={j} className={cls}>{body}</div>
        );
      })}
    </div>
  );
}

export function GalleryGrid({ images, editing }: { images: string[]; editing: boolean }) {
  const alt = useImageAlt();
  if (!images.length)
    return editing ? (
      <p className="flex items-center justify-center gap-2 rounded-[26px] border border-dashed border-border p-10 text-muted-foreground"><ImageIcon className="h-5 w-5" /> Tilføj billeder i panelet. Galleriet vises først, når der er mindst ét.</p>
    ) : null;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
      {images.map((src, i) => (
        <img key={`${src}-${i}`} src={src} alt={alt(src)} loading="lazy" className={`w-full rounded-[22px] object-cover shadow-card ${i % 5 === 0 ? "aspect-[4/5] md:row-span-2 md:h-full" : "aspect-[4/3]"}`} />
      ))}
    </div>
  );
}
