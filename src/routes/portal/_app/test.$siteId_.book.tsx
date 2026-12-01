import { createFileRoute, Link } from "@tanstack/react-router";
import { BookingFlow } from "@/components/booking-flow";
import { Button } from "@/components/ui/button";
import { portalTestBook, portalTestBookingPage, portalTestBookingTimes } from "@/functions/booking";
import { TestBanner } from "@/components/test-banner";

// Booking in the owner's test version: the real flow, but test bookings never take a time.
export const Route = createFileRoute("/portal/_app/test/$siteId_/book")({
  loader: ({ params }) => portalTestBookingPage({ data: { siteId: params.siteId } }),
  head: () => ({ meta: [{ title: "Test booking – NemWeb" }, { name: "robots", content: "noindex" }] }),
  component: TestBooking,
});

function TestBooking() {
  const info = Route.useLoaderData();
  const { siteId } = Route.useParams();
  if (!info)
    return (
      <>
        <TestBanner siteId={siteId} />
        <div className="grid min-h-[70vh] place-items-center px-6 text-center">
          <div className="max-w-md">
            <h1 className="font-display text-2xl">Online booking er ikke slået til</h1>
            <p className="mt-2 text-muted-foreground">Slå booking til i editoren under Booking, og tilføj mindst én ydelse og én medarbejder. Så kan du teste den her.</p>
            <Button asChild className="mt-6"><Link to="/portal/sites/$siteId" params={{ siteId }}>Til editoren</Link></Button>
          </div>
        </div>
      </>
    );
  return (
    <BookingFlow
      info={info}
      banner={<TestBanner siteId={siteId} />}
      api={{
        times: (serviceId, staffId, day) => portalTestBookingTimes({ data: { siteId, serviceId, staffId, day } }),
        book: (input) => portalTestBook({ data: { siteId, slug: info.slug, ...input } }),
        home: `/portal/test/${siteId}`,
      }}
    />
  );
}
