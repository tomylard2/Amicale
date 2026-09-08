"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { requestInvoice } from "@/lib/actions/invoice";

export function RequestInvoiceButton({ reservationId }: { reservationId: string }) {
  const [state, formAction, pending] = useActionState(requestInvoice, {});

  if (state.success) {
    return (
      <p className="text-sm text-success">
        ✅ Facture demandée — un administrateur va la contrôler avant de vous
        l&apos;envoyer par e-mail.
      </p>
    );
  }

  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="reservationId" value={reservationId} />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "Envoi de la demande..." : "Demander une facture"}
        </Button>
      </form>
      {state.error && <p className="mt-2 text-sm text-danger">{state.error}</p>}
    </div>
  );
}
