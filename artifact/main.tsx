// Client-only entry for viewing NemWeb as a single static page (no server).
// Uses the app's real routes with in-memory history, since the page has no URL paths of its own.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import "@/styles.css";

// The root route's shell renders <html>/<body> for server rendering; here React mounts into a div.
routeTree.update({ shellComponent: undefined });

const router = createRouter({
  routeTree,
  history: createMemoryHistory({ initialEntries: ["/"] }),
  context: { queryClient: new QueryClient() },
  defaultPreloadStaleTime: 0,
});
// Scroll to the top on every page change, like a normal site.
router.subscribe("onResolved", () => window.scrollTo(0, 0));

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
