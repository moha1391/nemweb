import { Component, type ReactNode } from "react";
import { reportClientError } from "@/functions/public";

// Sends a crash in the browser to the server log (Vercel → Logs), so it can be found and fixed.
export function logClientError(where: string, error: unknown) {
  const e = error instanceof Error ? error : new Error(String(error));
  void reportClientError({ data: { where, message: e.message.slice(0, 500), stack: e.stack?.slice(0, 2000), path: window.location.pathname.slice(0, 200) } }).catch(() => {});
}

/*
 * For extras on a page (such as the support chat): if one of them crashes, its `fallback` (or
 * nothing) is shown instead of taking the whole page down, and the error is logged.
 */
export class QuietBoundary extends Component<{ name: string; children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    logClientError(this.props.name, error);
  }
  override render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
