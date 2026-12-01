import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { Link } from "@tanstack/react-router";

// Centered card used by every login, sign-up and password page.
export function AuthCard({ title, subtitle, children, footer, dark }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; dark?: boolean }) {
  return (
    <div className={`grid min-h-screen place-items-center px-4 py-12 ${dark ? "bg-ink text-ink-foreground" : "bg-background"}`}>
      <div className="w-full max-w-sm">
        <Link to="/" aria-label="NemWeb – til forsiden" className="mb-8 flex items-center justify-center">
          <BrandLogo size={36} dark={dark} />
        </Link>
        <div className="rounded-[24px] border border-border bg-card p-7 text-card-foreground shadow-float">
          <h1 className="font-display text-2xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[15px] text-muted-foreground">{subtitle}</p>}
          {/* Roomier fields and button than in the panels, as on the front page and in the guide. */}
          <div className="mt-6 [&_button[type=submit]]:h-11 [&_input]:h-11">{children}</div>
        </div>
        {footer && <div className={`mt-6 text-center text-[14px] ${dark ? "text-ink-foreground/70" : "text-muted-foreground"}`}>{footer}</div>}
      </div>
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[14px] text-destructive">
      {children}
    </p>
  );
}

export function FormNotice({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-accent/25 px-3 py-2 text-[14px]">{children}</p>;
}
