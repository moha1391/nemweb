import { createFileRoute, Outlet } from "@tanstack/react-router";

// Customer portal (portal.nemweb.dk). Access control is added in phase 1.
export const Route = createFileRoute("/portal")({
  head: () => ({ meta: [{ title: "Kundeportal – NemWeb" }, { name: "robots", content: "noindex" }] }),
  component: () => <Outlet />,
});
