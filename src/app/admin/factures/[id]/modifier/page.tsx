import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { InvoiceForm } from "@/components/admin/invoice-form";
import { updateInvoice } from "@/lib/actions/invoice";
import { INVOICE_STATUS } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Modifier la facture",
};

export default async function ModifierFacturePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!invoice) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/admin/factures/${id}`}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Retour à la facture
        </Link>
        <h1 className="text-2xl font-bold mt-2">
          Modifier la facture {invoice.numero}
        </h1>
        {invoice.statut === INVOICE_STATUS.EN_ATTENTE_VALIDATION && (
          <p className="text-muted-foreground mt-1">
            Demandée par le membre — vérifiez les montants avant de valider et
            envoyer.
          </p>
        )}
      </div>

      <InvoiceForm
        action={updateInvoice}
        invoiceId={invoice.id}
        reservationId={invoice.reservationId ?? undefined}
        initialClientNom={invoice.clientNom}
        initialClientEmail={invoice.clientEmail}
        initialClientAdresse={invoice.clientAdresse ?? undefined}
        initialCaution={invoice.caution ?? undefined}
        initialNotes={invoice.notes ?? undefined}
        initialItems={invoice.items.map((it) => ({
          description: it.description,
          quantite: it.quantite,
          montant: it.montant,
        }))}
        submitLabel="Enregistrer les modifications"
        submitPendingLabel="Enregistrement..."
        cancelHref={`/admin/factures/${id}`}
      />
    </div>
  );
}
