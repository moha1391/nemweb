import { createFileRoute, Outlet } from "@tanstack/react-router";

// Superadmin backend (admin.nemweb.dk). Access control is added in phase 1.
export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin – NemWeb" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: () => <Outlet />,
});
