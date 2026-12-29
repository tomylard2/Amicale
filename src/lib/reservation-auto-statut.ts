import { prisma } from "@/lib/prisma";
import { PAIEMENT_STATUS, RESERVATION_STATUS } from "@/lib/constants";

/**
 * Passe automatiquement une réservation confirmée au statut "Terminée" dès
 * que le retour du matériel a été signalé ET que le paiement est reçu (peu
 * importe l'ordre dans lequel ces deux événements arrivent, ni le moyen de
 * paiement — en ligne, chèque ou espèces).
 */
export async function maybeMarkTerminee(reservationId: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { statut: true, retourSignaleAt: true, paiementStatut: true },
  });
  if (!reservation) return;
  if (
    reservation.statut === RESERVATION_STATUS.CONFIRMEE &&
    reservation.retourSignaleAt &&
    reservation.paiementStatut === PAIEMENT_STATUS.PAYE
  ) {
    await prisma.reservation.update({
      where: { id: reservationId },
      data: { statut: RESERVATION_STATUS.TERMINEE },
    });
  }
}
