// Support between customers and NemWeb (see src/server/support.ts). Customer functions only
// ever touch the logged-in customer's own conversations; admin functions require an admin.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { HttpError, requireAdmin, requireCustomer } from "@/server/request";
import {
  MAX_BODY,
  adminAvailable,
  adminOnline,
  adminReply,
  adminUnread,
  createTicket,
  customerReply,
  customerUnread,
  getThread,
  listAdminTickets,
  listCustomerTickets,
  markAdminSeen,
  markCustomerSeen,
  setTicketStatus,
} from "@/server/support";

const id = z.string().uuid();
const body = z.string().min(1).max(MAX_BODY + 200);

/* ---------- Customers ---------- */

// Whether NemWeb is online (chat) and how many answers the customer has not read.
export const supportStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { user, impersonator } = await requireCustomer();
  if (!impersonator) markCustomerSeen(user.id);
  return { online: adminOnline(), unread: await customerUnread(user.id) };
});

export const supportList = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  return { online: adminOnline(), tickets: await listCustomerTickets(user.id) };
});

export const supportThread = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const { user, impersonator } = await requireCustomer();
    if (!impersonator) markCustomerSeen(user.id);
    return { online: adminOnline(), ...(await getThread(data.id, { customer: user.id })) };
  });

// An admin acting as the customer must not write to NemWeb in the customer's name.
const noImpersonation = (s: Awaited<ReturnType<typeof requireCustomer>>) => {
  if (s.impersonator) throw new HttpError(403, "Du er logget ind som kunden. Svar fra admin i stedet.");
};

export const supportCreate = createServerFn({ method: "POST" })
  .validator(z.object({ subject: z.string().max(200).default(""), body }))
  .handler(async ({ data }) => {
    const s = await requireCustomer();
    noImpersonation(s);
    markCustomerSeen(s.user.id);
    return { ok: true as const, ticket: await createTicket(s.user.id, data.subject, data.body) };
  });

export const supportSend = createServerFn({ method: "POST" })
  .validator(z.object({ id, body }))
  .handler(async ({ data }) => {
    const s = await requireCustomer();
    noImpersonation(s);
    markCustomerSeen(s.user.id);
    return customerReply(s.user.id, data.id, data.body);
  });

export const supportClose = createServerFn({ method: "POST" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const s = await requireCustomer();
    noImpersonation(s);
    return setTicketStatus(data.id, "closed", s.user.id);
  });

/* ---------- Admin ---------- */

// Sent every 20 seconds while an admin has the admin open: that is what makes NemWeb "online".
// `available` is the admin's own switch (Tilgængelig for chat).
export const adminSupportPresence = createServerFn({ method: "POST" })
  .validator(z.object({ available: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const { user } = await requireAdmin();
    markAdminSeen(user.id, data.available);
    return { available: adminAvailable(user.id), unread: await adminUnread() };
  });

export const adminSupportList = createServerFn({ method: "GET" })
  .validator(z.object({ filter: z.enum(["aabne", "besvarede", "lukkede", "alle"]).default("aabne") }))
  .handler(async ({ data }) => {
    const { user } = await requireAdmin();
    markAdminSeen(user.id);
    return { tickets: await listAdminTickets(data.filter), available: adminAvailable(user.id) };
  });

export const adminSupportThread = createServerFn({ method: "GET" })
  .validator(z.object({ id }))
  .handler(async ({ data }) => {
    const { user } = await requireAdmin();
    markAdminSeen(user.id);
    return getThread(data.id, "admin");
  });

export const adminSupportReply = createServerFn({ method: "POST" })
  .validator(z.object({ id, body }))
  .handler(async ({ data }) => {
    const { user } = await requireAdmin();
    markAdminSeen(user.id);
    return adminReply(data.id, data.body);
  });

export const adminSupportStatus = createServerFn({ method: "POST" })
  .validator(z.object({ id, status: z.enum(["open", "closed"]) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    return setTicketStatus(data.id, data.status, null);
  });
