"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireApprovedUser } from "@/lib/auth-guards";
import { invoiceSchema, fieldErrorsFrom } from "@/lib/validations";
import { generateInvoicePdf } from "@/lib/pdf/generate-invoice-pdf";
import { sendEmail, siteUrl } from "@/lib/email";
import {
  INVOICE_STATUS,
  BENEFICIAIRE_LABELS,
  type Beneficiaire,
} from "@/lib/constants";
import { lineItemPrice, formatDateLongue } from "@/lib/utils";

export type InvoiceFormState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

/** Numéro séquentiel du type FACT-2026-001, réinitialisé chaque année. */
async function nextInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.invoice.count({
    where: { numero: { startsWith: `FACT-${year}-` } },
  });
  return `FACT-${year}-${String(count + 1).padStart(3, "0")}`;
}

/** Création d'une facture (depuis une réservation existante ou en saisie libre). */
export async function createInvoice(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const session = await requireAdmin();

  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("itemsJson") ?? "[]"));
  } catch {
    items = [];
  }

  const parsed = invoiceSchema.safeParse({
    reservationId: formData.get("reservationId") || undefined,
    clientNom: formData.get("clientNom"),
    clientEmail: formData.get("clientEmail"),
    clientAdresse: formData.get("clientAdresse"),
    notes: formData.get("notes"),
    caution: formData.get("caution") || undefined,
    items,
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const numero = await nextInvoiceNumber();

  const invoice = await prisma.invoice.create({
    data: {
      numero,
      reservationId: parsed.data.reservationId || null,
      clientNom: parsed.data.clientNom,
      clientEmail: parsed.data.clientEmail,
      clientAdresse: parsed.data.clientAdresse || null,
      notes: parsed.data.notes || null,
      caution: parsed.data.caution ?? null,
      creeParId: session.user.id,
      items: {
        create: parsed.data.items.map((it) => ({
          description: it.description,
          quantite: it.quantite,
          montant: it.montant,
        })),
      },
    },
  });

  revalidatePath("/admin/factures");
  redirect(`/admin/factures/${invoice.id}`);
}

/** Modification d'une facture existante (client, lignes, notes, caution). */
export async function updateInvoice(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Facture introuvable." };

  const existing = await prisma.invoice.findUnique({ where: { id } });
  if (!existing) return { error: "Facture introuvable." };

  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("itemsJson") ?? "[]"));
  } catch {
    items = [];
  }

  const parsed = invoiceSchema.safeParse({
    reservationId: formData.get("reservationId") || undefined,
    clientNom: formData.get("clientNom"),
    clientEmail: formData.get("clientEmail"),
    clientAdresse: formData.get("clientAdresse"),
    notes: formData.get("notes"),
    caution: formData.get("caution") || undefined,
    items,
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  await prisma.$transaction([
    prisma.invoiceItem.deleteMany({ where: { invoiceId: id } }),
    prisma.invoice.update({
      where: { id },
      data: {
        clientNom: parsed.data.clientNom,
        clientEmail: parsed.data.clientEmail,
        clientAdresse: parsed.data.clientAdresse || null,
        notes: parsed.data.notes || null,
        caution: parsed.data.caution ?? null,
        items: {
          create: parsed.data.items.map((it) => ({
            description: it.description,
            quantite: it.quantite,
            montant: it.montant,
          })),
        },
      },
    }),
  ]);

  revalidatePath(`/admin/factures/${id}`);
  redirect(`/admin/factures/${id}`);
}

export type RequestInvoiceState = { error?: string; success?: boolean };

/**
 * Demande de facture par un membre depuis sa propre réservation. Crée la
 * facture en statut "à valider" (montants calculés automatiquement comme
 * ailleurs sur le site) et prévient l'admin, qui contrôle/ajuste avant
 * envoi — le membre ne reçoit rien tant que ce n'est pas validé.
 */
export async function requestInvoice(
  _prevState: RequestInvoiceState,
  formData: FormData,
): Promise<RequestInvoiceState> {
  const session = await requireApprovedUser();
  const reservationId = String(formData.get("reservationId") ?? "");
  if (!reservationId) return { error: "Réservation introuvable." };

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { user: true, items: { include: { equipment: true } } },
  });
  if (!reservation) return { error: "Réservation introuvable." };
  if (reservation.userId !== session.user.id) {
    return { error: "Accès non autorisé." };
  }

  const already = await prisma.invoice.findFirst({ where: { reservationId } });
  if (already) {
    return { error: "Une facture a déjà été demandée pour cette réservation." };
  }

  const numero = await nextInvoiceNumber();
  const cautionTotale = reservation.items.reduce(
    (sum, it) => sum + it.quantite * (it.equipment.caution ?? 0),
    0,
  );

  const invoice = await prisma.invoice.create({
    data: {
      numero,
      reservationId,
      clientNom: `${reservation.user.prenom} ${reservation.user.nom}`,
      clientEmail: reservation.user.email,
      caution: cautionTotale > 0 ? cautionTotale : null,
      statut: INVOICE_STATUS.EN_ATTENTE_VALIDATION,
      items: {
        create: reservation.items.map((it) => {
          let description = it.equipment.nom;
          if (it.beneficiaire) {
            description += ` (${BENEFICIAIRE_LABELS[it.beneficiaire as Beneficiaire] ?? it.beneficiaire})`;
          }
          return {
            description,
            quantite: it.quantite,
            montant: lineItemPrice(it),
          };
        }),
      },
    },
  });

  if (process.env.GMAIL_USER) {
    await sendEmail({
      to: process.env.GMAIL_USER,
      subject: "Demande de facture à valider",
      html: `
        <p>${reservation.user.prenom} ${reservation.user.nom} a demandé une facture pour sa réservation du ${formatDateLongue(reservation.dateDebut)} au ${formatDateLongue(reservation.dateFin)}.</p>
        <p>Merci de contrôler les montants avant de l'envoyer.</p>
        <p><a href="${siteUrl()}/admin/factures/${invoice.id}">Voir et valider la facture</a></p>
      `,
    });
  }

  revalidatePath(`/espace/reservations/${reservationId}`);
  return { success: true };
}

export type SendInvoiceState = { error?: string; success?: boolean };

/** Génère le PDF et l'envoie par e-mail au client de la facture. */
export async function sendInvoiceEmail(
  _prevState: SendInvoiceState,
  formData: FormData,
): Promise<SendInvoiceState> {
  const session = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!invoice) return { error: "Facture introuvable." };

  const pdf = await generateInvoicePdf({
    numero: invoice.numero,
    dateEmission: invoice.dateEmission,
    clientNom: invoice.clientNom,
    clientEmail: invoice.clientEmail,
    clientAdresse: invoice.clientAdresse,
    notes: invoice.notes,
    caution: invoice.caution,
    items: invoice.items,
  });

  const ok = await sendEmail({
    to: invoice.clientEmail,
    subject: `Facture ${invoice.numero} — Amicale des Sapeurs-Pompiers de Châteaubourg`,
    html: `
      <p>Bonjour,</p>
      <p>Veuillez trouver ci-joint votre facture n° ${invoice.numero}.</p>
      <p>Cordialement,<br/>Amicale des Sapeurs-Pompiers de Châteaubourg</p>
    `,
    attachments: [
      { filename: `${invoice.numero}.pdf`, content: pdf, contentType: "application/pdf" },
    ],
  });

  if (!ok) {
    return {
      error: "L'envoi a échoué (problème de connexion à Gmail). Réessayez dans un instant.",
    };
  }

  await prisma.invoice.update({
    where: { id },
    data: {
      sentAt: new Date(),
      statut: INVOICE_STATUS.VALIDEE,
      valideParId: session.user.id,
    },
  });
  revalidatePath(`/admin/factures/${id}`);
  return { success: true };
}
