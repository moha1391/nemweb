import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { rewriteIn, rewriteOut } from "./lib/areas";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // admin.<domain> and portal.<domain> map onto the /admin and /portal routes.
    rewrite: { input: ({ url }) => rewriteIn(url), output: ({ url }) => rewriteOut(url) },
  });

  return router;
};
