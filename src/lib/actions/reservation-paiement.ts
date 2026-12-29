"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireApprovedUser } from "@/lib/auth-guards";
import {
  PAIEMENT_METHODE,
  PAIEMENT_STATUS,
  RESERVATION_STATUS,
  ROLES,
  type PaiementMethode,
} from "@/lib/constants";
import { sendEmail, siteUrl } from "@/lib/email";
import { formatDateLongue, formatEuros, reservationTotalPrice } from "@/lib/utils";
import { createCheckout, getCheckout } from "@/lib/sumup";
import { maybeMarkTerminee } from "@/lib/reservation-auto-statut";

/**
 * Démarre un paiement en ligne pour une réservation : crée une session de
 * paiement SumUp et redirige le membre vers la page de paiement hébergée.
 * Utilisable à tout moment (dès la réservation ou plus tard, au retrait).
 */
export async function demarrerPaiementEnLigne(formData: FormData) {
  const session = await requireApprovedUser();
  const reservationId = String(formData.get("reservationId") ?? "");
  if (!reservationId) redirect("/espace/reservations");

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { items: { include: { equipment: true } } },
  });
  if (!reservation) redirect("/espace/reservations");
  if (
    reservation.userId !== session.user.id &&
    session.user.role !== ROLES.ADMIN
  ) {
    redirect("/espace/reservations");
  }
  if (
    reservation.statut === RESERVATION_STATUS.ANNULEE ||
    reservation.paiementStatut === PAIEMENT_STATUS.PAYE
  ) {
    redirect(`/espace/reservations/${reservationId}`);
  }

  const montant = reservationTotalPrice(reservation.items);
  if (montant <= 0) {
    redirect(`/espace/reservations/${reservationId}?paiement=erreur`);
  }

  const reference = `${reservationId}-${Date.now()}`;
  const retourUrl = `${siteUrl()}/api/sumup/retour?reservationId=${reservationId}`;
  const webhookUrl = `${siteUrl()}/api/sumup/webhook`;

  let checkout;
  try {
    checkout = await createCheckout({
      reference,
      amount: montant,
      description: `Réservation Amicale des Pompiers — du ${formatDateLongue(reservation.dateDebut)} au ${formatDateLongue(reservation.dateFin)}`,
      redirectUrl: retourUrl,
      returnUrl: webhookUrl,
    });
  } catch (error) {
    console.error("[sumup] Échec de création du paiement", error);
    redirect(`/espace/reservations/${reservationId}?paiement=erreur`);
  }

  await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      paiementStatut: PAIEMENT_STATUS.EN_COURS,
      paiementMethode: null,
      sumupCheckoutId: checkout.id,
    },
  });

  if (!checkout.hosted_checkout_url) {
    redirect(`/espace/reservations/${reservationId}?paiement=erreur`);
  }
  redirect(checkout.hosted_checkout_url);
}

/**
 * Vérifie le statut réel d'une session de paiement SumUp auprès de l'API
 * (jamais faire confiance à une simple redirection navigateur) et met à jour
 * la réservation en conséquence. Idempotent : appelable depuis le webhook
 * SumUp et depuis la page de retour du membre sans risque de double-emploi.
 */
export async function syncPaiementStatus(reservationId: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { user: true },
  });
  if (!reservation?.sumupCheckoutId) return;
  if (reservation.paiementStatut === PAIEMENT_STATUS.PAYE) return;

  const checkout = await getCheckout(reservation.sumupCheckoutId);

  if (checkout.status === "PAID") {
    await prisma.reservation.update({
      where: { id: reservationId },
      data: {
        paiementStatut: PAIEMENT_STATUS.PAYE,
        paiementMethode: PAIEMENT_METHODE.EN_LIGNE,
        paiementMontant: checkout.amount,
        paiementAt: new Date(),
      },
    });
    await maybeMarkTerminee(reservationId);
    revalidatePath(`/espace/reservations/${reservationId}`);
    revalidatePath("/admin/reservations");

    if (process.env.GMAIL_USER) {
      await sendEmail({
        to: process.env.GMAIL_USER,
        subject: "Paiement en ligne reçu",
        html: `
          <p>${reservation.user.prenom} ${reservation.user.nom} a payé en ligne sa réservation du ${formatDateLongue(reservation.dateDebut)} au ${formatDateLongue(reservation.dateFin)} (${formatEuros(checkout.amount)}).</p>
          <p><a href="${siteUrl()}/espace/reservations/${reservationId}">Voir la réservation</a></p>
        `,
      });
    }
    await sendEmail({
      to: reservation.user.email,
      subject: "Confirmation de paiement",
      html: `
        <p>Bonjour ${reservation.user.prenom},</p>
        <p>Nous avons bien reçu votre paiement de ${formatEuros(checkout.amount)} pour votre réservation du ${formatDateLongue(reservation.dateDebut)} au ${formatDateLongue(reservation.dateFin)}.</p>
        <p>Merci !</p>
      `,
    });
  } else if (checkout.status === "FAILED" || checkout.status === "EXPIRED") {
    await prisma.reservation.update({
      where: { id: reservationId },
      data: { paiementStatut: PAIEMENT_STATUS.NON_PAYE, sumupCheckoutId: null },
    });
    revalidatePath(`/espace/reservations/${reservationId}`);
  }
  // PENDING : rien à faire, on retentera au prochain appel.
}

/**
 * Marque manuellement une réservation comme payée (chèque ou espèces),
 * typiquement à l'accueil au moment du retrait. Admin uniquement.
 */
export async function marquerPaiementManuel(formData: FormData) {
  await requireAdmin();
  const reservationId = String(formData.get("reservationId") ?? "");
  const methode = String(formData.get("methode") ?? "");
  if (
    !reservationId ||
    (methode !== PAIEMENT_METHODE.CHEQUE && methode !== PAIEMENT_METHODE.ESPECES)
  ) {
    redirect("/admin/reservations");
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { items: { include: { equipment: true } } },
  });
  if (!reservation) redirect("/admin/reservations");

  await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      paiementStatut: PAIEMENT_STATUS.PAYE,
      paiementMethode: methode as PaiementMethode,
      paiementMontant: reservationTotalPrice(reservation.items),
      paiementAt: new Date(),
    },
  });
  await maybeMarkTerminee(reservationId);

  revalidatePath(`/espace/reservations/${reservationId}`);
  revalidatePath("/admin/reservations");
  redirect(`/espace/reservations/${reservationId}`);
}
