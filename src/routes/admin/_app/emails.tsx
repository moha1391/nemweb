import { createFileRoute } from "@tanstack/react-router";
import { Badge, PageHeader, Panel, Table, Td, dateTime } from "@/components/admin/ui";
import { adminListEmails } from "@/functions/admin";

export const Route = createFileRoute("/admin/_app/emails")({
  head: () => ({ meta: [{ title: "Udbakke – NemWeb admin" }] }),
  loader: () => adminListEmails({ data: { page: 1 } }),
  component: Emails,
});

const TONE = { sent: "good", logged: "neutral", queued: "warn", failed: "bad" } as const;
const LABEL = { sent: "Sendt", logged: "Kun logget", queued: "I kø", failed: "Fejlet" } as const;

function Emails() {
  const rows = Route.useLoaderData();
  return (
    <>
      <PageHeader title="Udbakke" description="Alle e-mails platformen har sendt. Uden RESEND_API_KEY bliver de kun logget her, og så kan du læse dem i fuld længde." />
      <Panel>
        <Table head={["Tidspunkt", "Til", "Emne", "Status"]} empty={!rows.length && "Ingen e-mails endnu."}>
          {rows.map((m) => (
            <tr key={m.id} className="align-top">
              <Td className="whitespace-nowrap text-muted-foreground">{dateTime(m.createdAt)}</Td>
              <Td>{m.to}</Td>
              <Td>
                {m.subject}
                {m.text && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[13px] text-primary">Vis indhold</summary>
                    <pre className="mt-2 max-w-xl whitespace-pre-wrap break-words rounded-md bg-secondary p-3 text-[12px]">{m.text}</pre>
                  </details>
                )}
                {m.error && <div className="text-[12px] text-destructive">{m.error}</div>}
              </Td>
              <Td><Badge tone={TONE[m.status]}>{LABEL[m.status]}</Badge></Td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
