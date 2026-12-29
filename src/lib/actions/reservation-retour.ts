"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireApprovedUser } from "@/lib/auth-guards";
import { RESERVATION_STATUS, RETOUR_PROBLEME_AUTRE, ROLES } from "@/lib/constants";
import { sendEmail, siteUrl } from "@/lib/email";
import { formatDateLongue } from "@/lib/utils";
import { saveRetourPhoto } from "@/lib/upload";
import { maybeMarkTerminee } from "@/lib/reservation-auto-statut";

export type RetourState = {
  error?: string;
  success?: boolean;
};

/**
 * Signalement du retour du matériel (+ problème éventuel, photo). Utilisable
 * par le membre propriétaire de la réservation, ou par un admin pour
 * n'importe quelle réservation (ex. retour constaté à l'accueil, sans que le
 * membre passe par le site) — dans ce cas sans forcément remplir toutes les
 * options (problemes/commentaire/photo peuvent rester vides).
 */
export async function signalerRetour(
  _prevState: RetourState,
  formData: FormData,
): Promise<RetourState> {
  const session = await requireApprovedUser();
  const reservationId = String(formData.get("reservationId") ?? "");
  if (!reservationId) return { error: "Réservation introuvable." };

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      user: true,
      items: { include: { equipment: { include: { problemes: true } } } },
    },
  });
  if (!reservation) return { error: "Réservation introuvable." };
  const isAdmin = session.user.role === ROLES.ADMIN;
  if (reservation.userId !== session.user.id && !isAdmin) {
    return { error: "Accès non autorisé." };
  }
  if (
    reservation.statut !== RESERVATION_STATUS.CONFIRMEE &&
    reservation.statut !== RESERVATION_STATUS.TERMINEE
  ) {
    return { error: "Cette réservation n'est pas confirmée." };
  }
  if (reservation.retourSignaleAt) {
    return { error: "Le retour a déjà été signalé pour cette réservation." };
  }

  // On ne garde que des problèmes réellement proposés pour le matériel
  // effectivement réservé (+ le libellé spécial "Autre").
  const validLabels = new Set<string>([RETOUR_PROBLEME_AUTRE]);
  for (const it of reservation.items) {
    for (const p of it.equipment.problemes) validLabels.add(p.label);
  }
  const problemes = formData
    .getAll("problemes")
    .map(String)
    .filter((p) => validLabels.has(p));
  const commentaire = String(formData.get("commentaire") ?? "").trim();

  let photoUrl: string | null = null;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    const result = await saveRetourPhoto(photo);
    if (!result.ok) return { error: result.error };
    photoUrl = result.url;
  }

  await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      retourSignaleAt: new Date(),
      retourProblemes: problemes.length > 0 ? JSON.stringify(problemes) : null,
      retourCommentaire: commentaire || null,
      retourPhotoUrl: photoUrl,
    },
  });
  await maybeMarkTerminee(reservationId);

  revalidatePath(`/espace/reservations/${reservationId}`);
  revalidatePath("/admin/reservations");

  if (!isAdmin && process.env.GMAIL_USER) {
    await sendEmail({
      to: process.env.GMAIL_USER,
      subject:
        problemes.length > 0
          ? "Retour de matériel signalé — avec problème(s)"
          : "Retour de matériel signalé",
      html: `
        <p>${reservation.user.prenom} ${reservation.user.nom} a signalé le retour du matériel pour sa réservation du ${formatDateLongue(reservation.dateDebut)} au ${formatDateLongue(reservation.dateFin)}.</p>
        ${problemes.length > 0 ? `<p>Problème(s) signalé(s) : ${problemes.join(", ")}</p>` : "<p>Aucun problème signalé.</p>"}
        ${commentaire ? `<p>Commentaire : ${commentaire}</p>` : ""}
        ${photoUrl ? `<p><a href="${siteUrl()}${photoUrl}">Voir la photo</a></p>` : ""}
        <p><a href="${siteUrl()}/espace/reservations/${reservationId}">Voir la réservation</a></p>
      `,
    });
  }

  return { success: true };
}

/**
 * Variante "bouton simple" de signalerRetour, pour un formulaire sans état
 * (pas de message d'erreur/succès affiché, juste rafraîchissement de page) —
 * utilisée par le bouton rapide admin.
 */
export async function signalerRetourRapide(formData: FormData): Promise<void> {
  await signalerRetour({}, formData);
}
