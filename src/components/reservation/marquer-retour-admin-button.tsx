import { Button } from "@/components/ui/button";
import { signalerRetourRapide } from "@/lib/actions/reservation-retour";

/**
 * Permet à un admin de marquer rapidement le retour du matériel comme
 * effectué (sans les options facultatives du formulaire membre : problèmes,
 * commentaire, photo), typiquement quand le retour est constaté à l'accueil
 * sans que le membre passe par le site.
 */
export function MarquerRetourAdminButton({
  reservationId,
}: {
  reservationId: string;
}) {
  return (
    <form action={signalerRetourRapide}>
      <input type="hidden" name="reservationId" value={reservationId} />
      <Button type="submit" variant="outline">
        Marquer le retour comme effectué
      </Button>
    </form>
  );
}
