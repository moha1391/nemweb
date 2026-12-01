// Small wireframes of each layout, so customers choose by looking instead of by name.
import type { ReactNode } from "react";
import type { HeroLayout, ReviewsLayout, ServicesLayout } from "@/lib/design/dna";

const Bar = ({ w = "100%", h = 3, o = 0.5, className = "" }: { w?: string; h?: number; o?: number; className?: string }) => (
  <div className={`rounded-full bg-current ${className}`} style={{ width: w, height: h, opacity: o }} />
);
const Img = ({ className = "" }: { className?: string }) => <div className={`rounded-[3px] bg-current opacity-25 ${className}`} />;
const Card = ({ className = "" }: { className?: string }) => <div className={`rounded-[3px] border border-current/40 ${className}`} style={{ borderColor: "color-mix(in srgb, currentColor 35%, transparent)" }} />;

function Frame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex h-12 w-full gap-1.5 overflow-hidden p-1.5 ${className}`}>{children}</div>;
}

export const HERO_THUMBS: Record<HeroLayout, ReactNode> = {
  split: (
    <Frame>
      <div className="flex flex-1 flex-col justify-center gap-1"><Bar h={4} o={0.8} /><Bar w="70%" /><Bar w="40%" h={4} o={0.9} /></div>
      <Img className="flex-1" />
    </Frame>
  ),
  full: (
    <Frame className="relative">
      <Img className="absolute inset-1.5" />
      <div className="relative flex flex-1 flex-col justify-center gap-1 px-2"><Bar w="80%" h={4} o={0.9} /><Bar w="50%" /></div>
    </Frame>
  ),
  centered: (
    <Frame className="flex-col items-center justify-center">
      <Bar w="70%" h={4} o={0.8} /><Bar w="50%" /><Bar w="25%" h={4} o={0.9} />
    </Frame>
  ),
  giant: (
    <Frame className="flex-col justify-center">
      <Bar h={7} o={0.85} /><Bar w="85%" h={7} o={0.85} />
    </Frame>
  ),
  editorial: (
    <Frame>
      <div className="flex w-1/3 flex-col justify-end gap-1"><Bar h={4} o={0.8} /><Bar w="70%" /></div>
      <Img className="flex-1" />
    </Frame>
  ),
  collage: (
    <Frame>
      <div className="flex flex-1 flex-col justify-center gap-1"><Bar h={4} o={0.8} /><Bar w="60%" /></div>
      <div className="grid flex-1 grid-cols-2 gap-1"><Img /><Img className="row-span-2" /><Img /></div>
    </Frame>
  ),
  form: (
    <Frame>
      <div className="flex flex-1 flex-col justify-center gap-1"><Bar h={4} o={0.8} /><Bar w="60%" /></div>
      <div className="flex flex-1 flex-col justify-center gap-1 rounded-[3px] border p-1" style={{ borderColor: "color-mix(in srgb, currentColor 35%, transparent)" }}><Bar w="90%" h={2} o={0.3} /><Bar w="90%" h={2} o={0.3} /><Bar w="40%" h={3} o={0.9} /></div>
    </Frame>
  ),
  blob: (
    <Frame>
      <div className="flex flex-1 flex-col justify-center gap-1"><Bar h={4} o={0.8} /><Bar w="60%" /></div>
      <div className="flex-1 bg-current opacity-25" style={{ borderRadius: "60% 40% 55% 45% / 55% 45% 55% 45%" }} />
    </Frame>
  ),
  mosaic: (
    <Frame className="flex-col">
      <Bar w="55%" h={4} o={0.8} />
      <div className="grid flex-1 grid-cols-4 gap-1"><Img className="col-span-2" /><Img /><Img /></div>
    </Frame>
  ),
};

export const SERVICES_THUMBS: Record<ServicesLayout, ReactNode> = {
  cards: <Frame className="items-stretch"><Card className="flex-1" /><Card className="flex-1" /><Card className="flex-1" /></Frame>,
  numbered: (
    <Frame className="flex-col justify-center">
      {[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-1.5"><Bar w="10%" h={4} o={0.8} /><Bar w="70%" /></div>)}
    </Frame>
  ),
  zigzag: (
    <Frame className="flex-col">
      <div className="flex flex-1 gap-1.5"><Img className="flex-1" /><div className="flex flex-1 items-center"><Bar /></div></div>
      <div className="flex flex-1 gap-1.5"><div className="flex flex-1 items-center"><Bar /></div><Img className="flex-1" /></div>
    </Frame>
  ),
  bento: <Frame className="grid grid-cols-3 grid-rows-2"><Card className="col-span-2" /><Card className="row-span-2" /><Card /><Card /></Frame>,
  columns: (
    <Frame>
      {[0, 1, 2].map((i) => <div key={i} className="flex flex-1 flex-col gap-1 border-l border-current/30 pl-1" style={{ borderColor: "color-mix(in srgb, currentColor 30%, transparent)" }}><Bar h={4} o={0.8} /><Bar w="80%" /><Bar w="60%" /></div>)}
    </Frame>
  ),
};

export const REVIEWS_THUMBS: Record<ReviewsLayout, ReactNode> = {
  featured: (
    <Frame className="flex-col items-center justify-center bg-current/10" >
      <Bar w="80%" h={5} o={0.8} /><Bar w="40%" />
    </Frame>
  ),
  carousel: (
    <Frame className="items-stretch">
      <Card className="w-[42%] shrink-0" /><Card className="w-[42%] shrink-0" /><Card className="w-[20%] shrink-0" />
    </Frame>
  ),
  grid: <Frame className="grid grid-cols-3 grid-rows-2"><Card /><Card /><Card /><Card /><Card /><Card /></Frame>,
};

// A row of selectable thumbnails.
export function ThumbPicker<T extends string>({ value, options, labels, onChange }: { value: T; options: Record<T, ReactNode>; labels: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(Object.keys(options) as T[]).map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={`rounded-lg border bg-card p-1 text-left transition ${value === k ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-foreground/30"}`}
        >
          <div className="text-foreground/80">{options[k]}</div>
          <div className="truncate px-0.5 pt-1 text-[11px] font-medium">{labels[k]}</div>
        </button>
      ))}
    </div>
  );
}
