import { Button } from "@/components/ui/button";
import { marquerPaiementManuel } from "@/lib/actions/reservation-paiement";

/** Permet à un admin de marquer une réservation comme payée en chèque ou espèces (ex. au retrait). */
export function MarquerPaiementManuelForm({
  reservationId,
}: {
  reservationId: string;
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-sm text-muted-foreground">
        Ou marquer comme payée :
      </span>
      <form action={marquerPaiementManuel}>
        <input type="hidden" name="reservationId" value={reservationId} />
        <input type="hidden" name="methode" value="CHEQUE" />
        <Button type="submit" variant="outline" size="sm">
          Chèque
        </Button>
      </form>
      <form action={marquerPaiementManuel}>
        <input type="hidden" name="reservationId" value={reservationId} />
        <input type="hidden" name="methode" value="ESPECES" />
        <Button type="submit" variant="outline" size="sm">
          Espèces
        </Button>
      </form>
    </div>
  );
}
