import { useEffect, useRef, useState, type ReactNode } from "react";

// Shows the site at a real device width (e.g. 1280 px for "Computer") and scales it
// down to fit the editor, so the customer always sees the layout visitors will see.
// The scale is exposed as --canvas-scale so tools inside can stay readable.
export function ScaledCanvas({ width, children }: { width: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>();
  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const s = Math.min(1, o.clientWidth / width);
      setScale(s);
      setHeight(i.offsetHeight * s);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    measure();
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={outer} className="w-full" style={{ height }}>
      <div
        ref={inner}
        className="mx-auto origin-top-left overflow-hidden rounded-xl bg-card shadow-card"
        style={{ width, transform: `scale(${scale})`, ["--canvas-scale" as string]: scale, marginLeft: scale < 1 ? 0 : undefined }}
      >
        {children}
      </div>
    </div>
  );
}
