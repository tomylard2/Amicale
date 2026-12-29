import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PAIEMENT_STATUS } from "@/lib/constants";
import { siteUrl } from "@/lib/email";
import { syncPaiementStatus } from "@/lib/actions/reservation-paiement";

/**
 * Le membre revient ici après avoir payé (ou abandonné) sur la page SumUp.
 * On revérifie le statut réel auprès de SumUp (jamais faire confiance à la
 * simple redirection) avant d'afficher un résultat.
 */
export async function GET(request: NextRequest) {
  const reservationId = request.nextUrl.searchParams.get("reservationId");
  if (!reservationId) {
    return NextResponse.redirect(`${siteUrl()}/espace/reservations`);
  }

  try {
    await syncPaiementStatus(reservationId);
  } catch (error) {
    console.error("[sumup] Échec de vérification du paiement au retour", error);
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { paiementStatut: true },
  });

  const flag =
    reservation?.paiementStatut === PAIEMENT_STATUS.PAYE ? "succes" : "attente";
  return NextResponse.redirect(
    `${siteUrl()}/espace/reservations/${reservationId}?paiement=${flag}`,
  );
}
