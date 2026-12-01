import { createFileRoute, notFound } from "@tanstack/react-router";
import { BookingFlow } from "@/components/booking-flow";
import { bookTime, getBookingPage, getBookingTimes } from "@/functions/booking";

// The booking page of a published site: /book/<slug>.
export const Route = createFileRoute("/book/$slug")({
  loader: async ({ params }) => {
    const info = await getBookingPage({ data: { slug: params.slug } });
    if (!info) throw notFound();
    return info;
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: `Book tid – ${loaderData.site.name}` }, { name: "robots", content: "noindex" }] : [] }),
  notFoundComponent: () => (
    <div className="grid min-h-screen place-items-center p-8 text-center">
      <div>
        <h1 className="text-2xl font-bold">Online booking er ikke åben</h1>
        <p className="mt-2 text-muted-foreground">Kontakt virksomheden direkte for at bestille tid.</p>
      </div>
    </div>
  ),
  component: PublicBooking,
});

function PublicBooking() {
  const info = Route.useLoaderData();
  return (
    <BookingFlow
      info={info}
      api={{
        times: (serviceId, staffId, day) => getBookingTimes({ data: { slug: info.slug, serviceId, staffId, day } }),
        book: (input) => bookTime({ data: { slug: info.slug, ...input } }),
        home: `/site/${info.slug}`,
      }}
    />
  );
}
