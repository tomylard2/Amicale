import { Button } from "@/components/ui/button";
import { demarrerPaiementEnLigne } from "@/lib/actions/reservation-paiement";

export function PayerEnLigneButton({ reservationId }: { reservationId: string }) {
  return (
    <form action={demarrerPaiementEnLigne}>
      <input type="hidden" name="reservationId" value={reservationId} />
      <Button type="submit">Payer en ligne</Button>
    </form>
  );
}
