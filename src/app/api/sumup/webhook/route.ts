import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncPaiementStatus } from "@/lib/actions/reservation-paiement";

/**
 * Notification serveur-à-serveur envoyée par SumUp quand le statut d'un
 * paiement change. Payload : { event_type, id } où id est l'identifiant de
 * la session de paiement SumUp (pas de notre réservation) — SumUp impose de
 * revérifier le statut réel via l'API avant d'agir, jamais faire confiance
 * au seul contenu du webhook. Toujours répondre 2xx (y compris en cas
 * d'événement inconnu) pour éviter les répétitions inutiles.
 */
export async function POST(request: NextRequest) {
  let body: { event_type?: string; id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({}, { status: 200 });
  }

  if (body.event_type !== "CHECKOUT_STATUS_CHANGED" || !body.id) {
    return NextResponse.json({}, { status: 200 });
  }

  const reservation = await prisma.reservation.findFirst({
    where: { sumupCheckoutId: body.id },
    select: { id: true },
  });
  if (!reservation) {
    return NextResponse.json({}, { status: 200 });
  }

  try {
    await syncPaiementStatus(reservation.id);
  } catch (error) {
    console.error("[sumup] Échec de synchronisation webhook", error);
  }

  return NextResponse.json({}, { status: 200 });
}
