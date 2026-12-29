import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { CancelReservationButton } from "@/components/reservation/cancel-reservation-button";
import { RequestInvoiceButton } from "@/components/reservation/request-invoice-button";
import { SignalerRetourForm } from "@/components/reservation/signaler-retour-form";
import { MarquerRetourAdminButton } from "@/components/reservation/marquer-retour-admin-button";
import { PayerEnLigneButton } from "@/components/reservation/payer-en-ligne-button";
import { MarquerPaiementManuelForm } from "@/components/reservation/marquer-paiement-manuel-form";
import {
  STATUS_LABELS,
  RESERVATION_STATUS,
  ROLES,
  BENEFICIAIRE_LABELS,
  INVOICE_STATUS,
  PAIEMENT_STATUS,
  PAIEMENT_STATUS_LABELS,
  PAIEMENT_METHODE_LABELS,
  type ReservationStatus,
  type Beneficiaire,
  type PaiementStatus,
  type PaiementMethode,
} from "@/lib/constants";

/** Lit les options choisies (JSON) d'une ligne de réservation. */
function parseOptionsChoisies(json: string | null): string[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}
import {
  formatDateLongue,
  formatEuros,
  reservationTotalPrice,
  lineItemPrice,
} from "@/lib/utils";
import { parseDateInput, todayInput } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Détail de la réservation",
};

export default async function ReservationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ updated?: string; paiement?: string; nouvelle?: string }>;
}) {
  const { id } = await params;
  const { updated, paiement, nouvelle } = await searchParams;
  const session = await auth();

  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          equipment: { include: { problemes: { orderBy: { ordre: "asc" } } } },
        },
      },
      confirmePar: { select: { nom: true, prenom: true } },
    },
  });
  if (!reservation) notFound();

  const isAdmin = session!.user.role === ROLES.ADMIN;
  if (reservation.userId !== session!.user.id && !isAdmin) notFound();

  const existingInvoice = !isAdmin
    ? await prisma.invoice.findFirst({
        where: { reservationId: id },
        orderBy: { createdAt: "desc" },
      })
    : null;

  const today = parseDateInput(todayInput());
  // Un admin peut modifier (notamment le prix) tant que la réservation n'est
  // pas annulée, y compris une fois confirmée ou terminée. Un membre ne peut
  // modifier que tant que ce n'est pas commencé/terminé/annulé.
  const modifiable = isAdmin
    ? reservation.statut !== RESERVATION_STATUS.ANNULEE
    : reservation.statut !== RESERVATION_STATUS.ANNULEE &&
      reservation.statut !== RESERVATION_STATUS.TERMINEE &&
      reservation.dateDebut >= today;

  const cautionTotale = reservation.items.reduce(
    (sum, it) => sum + it.quantite * (it.equipment.caution ?? 0),
    0,
  );
  const prixTotal = reservationTotalPrice(reservation.items);
  const showRecap =
    nouvelle === "1" && reservation.paiementStatut !== PAIEMENT_STATUS.PAYE;
  // Le paiement en ligne ne s'affiche que si SumUp est configuré sur cet
  // environnement (clé API + code marchand) : en prod tant que Tom n'a pas
  // ajouté ses identifiants live, le bouton reste invisible plutôt que cassé.
  const sumupConfigured = Boolean(
    process.env.SUMUP_API_KEY && process.env.SUMUP_MERCHANT_CODE,
  );

  const retourProblemes = parseOptionsChoisies(reservation.retourProblemes);
  const retourPossible =
    !reservation.retourSignaleAt &&
    (reservation.statut === RESERVATION_STATUS.CONFIRMEE ||
      reservation.statut === RESERVATION_STATUS.TERMINEE);
  // Le propriétaire (membre ou admin ayant réservé pour lui-même) a le
  // formulaire détaillé (problèmes/commentaire/photo). Un admin consultant
  // la réservation d'un AUTRE membre a juste un bouton rapide, sans ces
  // options qui n'ont de sens que pour la personne ayant utilisé le matériel.
  const canSignalerRetour = reservation.userId === session!.user.id && retourPossible;
  const canSignalerRetourAdmin =
    isAdmin && reservation.userId !== session!.user.id && retourPossible;
  const problemeChoices = Array.from(
    new Set(
      reservation.items.flatMap((it) =>
        it.equipment.problemes.map((p) => p.label),
      ),
    ),
  );

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link
          href={isAdmin ? "/admin/reservations" : "/espace/reservations"}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          {isAdmin ? "← Retour aux réservations" : "← Retour à mes réservations"}
        </Link>
      </div>

      {showRecap && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">
                Récapitulatif de votre demande
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Votre demande de réservation a bien été envoyée, elle est en
                attente de validation par un administrateur.
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm">
                <span className="text-muted-foreground">Prix total : </span>
                <span className="font-semibold">{formatEuros(prixTotal)}</span>
              </p>
              {cautionTotale > 0 && (
                <p className="text-sm text-muted-foreground">
                  Caution totale : {formatEuros(cautionTotale)} (à régler sur
                  place)
                </p>
              )}
            </div>
            {sumupConfigured && (
              <div>
                <p className="text-sm font-medium mb-2">
                  Comment souhaitez-vous régler le prix de la location ?
                </p>
                <div className="flex items-center gap-3 flex-wrap">
                  <PayerEnLigneButton reservationId={reservation.id} />
                  <Button asChild variant="outline">
                    <Link href={`/espace/reservations/${reservation.id}`}>
                      Payer à la réception
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {updated && (
        <p className="rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-3">
          ✅ Votre réservation a été mise à jour.
        </p>
      )}

      {paiement === "succes" && (
        <p className="rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-3">
          ✅ Paiement reçu, merci !
        </p>
      )}
      {paiement === "attente" && (
        <p className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3">
          ⏳ Paiement non confirmé (annulé ou en cours de traitement). Vous
          pouvez réessayer ci-dessous si besoin.
        </p>
      )}
      {paiement === "erreur" && (
        <p className="rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3">
          ❌ Le paiement en ligne n&apos;a pas pu être lancé. Réessayez dans
          quelques instants.
        </p>
      )}

      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-xl font-bold">Réservation</h1>
              <p className="text-muted-foreground mt-1">
                Du {formatDateLongue(reservation.dateDebut)} au{" "}
                {formatDateLongue(reservation.dateFin)}
              </p>
            </div>
            <div className="text-right">
              <StatusBadge
                status={reservation.statut as ReservationStatus}
                label={STATUS_LABELS[reservation.statut as ReservationStatus]}
              />
              {isAdmin && reservation.confirmePar && reservation.confirmeAt && (
                <p className="text-xs text-muted-foreground mt-1">
                  Confirmée par {reservation.confirmePar.prenom}{" "}
                  {reservation.confirmePar.nom} le{" "}
                  {formatDateLongue(reservation.confirmeAt)}
                </p>
              )}
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="text-sm font-medium mb-2">Matériel réservé</h2>
            <ul className="space-y-3">
              {reservation.items.map((it) => {
                const options = parseOptionsChoisies(it.optionsChoisies);
                return (
                  <li key={it.id} className="flex items-start gap-3">
                    {it.equipment.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={it.equipment.photoUrl}
                        alt={it.equipment.nom}
                        className="h-10 w-10 rounded object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded bg-muted grid place-items-center shrink-0">
                        📦
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="flex-1 text-sm">{it.equipment.nom}</span>
                        <span className="text-sm text-muted-foreground">
                          × {it.quantite}
                        </span>
                        <span className="text-sm font-medium w-24 text-right">
                          {formatEuros(lineItemPrice(it))}
                          {it.prixCustom != null && (
                            <span className="block text-[10px] font-normal text-amber-600">
                              ajusté
                            </span>
                          )}
                        </span>
                      </div>
                      {it.beneficiaire && (
                        <p className="text-xs text-muted-foreground">
                          Pour :{" "}
                          {BENEFICIAIRE_LABELS[it.beneficiaire as Beneficiaire] ??
                            it.beneficiaire}
                        </p>
                      )}
                      {options.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Options : {options.join(", ")}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-border pt-4 space-y-1">
            <p className="text-sm">
              <span className="text-muted-foreground">Prix total : </span>
              <span className="font-semibold">{formatEuros(prixTotal)}</span>
            </p>
            {cautionTotale > 0 && (
              <p className="text-sm text-muted-foreground">
                Caution totale : {formatEuros(cautionTotale)} (à régler sur
                place)
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              Paiement :{" "}
              <span
                className={
                  reservation.paiementStatut === PAIEMENT_STATUS.PAYE
                    ? "text-success font-medium"
                    : undefined
                }
              >
                {
                  PAIEMENT_STATUS_LABELS[
                    reservation.paiementStatut as PaiementStatus
                  ]
                }
              </span>
              {reservation.paiementStatut === PAIEMENT_STATUS.PAYE &&
                reservation.paiementAt && (
                  <>
                    {" "}
                    le {formatDateLongue(reservation.paiementAt)}
                    {reservation.paiementMethode && (
                      <>
                        {" "}
                        (
                        {
                          PAIEMENT_METHODE_LABELS[
                            reservation.paiementMethode as PaiementMethode
                          ]
                        }
                        )
                      </>
                    )}
                  </>
                )}
            </p>
          </div>

          {!showRecap &&
            reservation.statut !== RESERVATION_STATUS.ANNULEE &&
            reservation.paiementStatut !== PAIEMENT_STATUS.PAYE &&
            (sumupConfigured || isAdmin) && (
              <div className="border-t border-border pt-4 space-y-3">
                {sumupConfigured && (
                  <PayerEnLigneButton reservationId={reservation.id} />
                )}
                {isAdmin && (
                  <MarquerPaiementManuelForm reservationId={reservation.id} />
                )}
              </div>
            )}
          {reservation.note && (
            <p className="text-sm text-muted-foreground italic border-t border-border pt-4">
              « {reservation.note} »
            </p>
          )}
        </CardContent>
      </Card>

      {modifiable ? (
        <div className="flex items-center gap-3 flex-wrap">
          <Button asChild variant="outline">
            <Link href={`/espace/reservations/${reservation.id}/modifier`}>
              Modifier
            </Link>
          </Button>
          {reservation.statut !== RESERVATION_STATUS.TERMINEE && (
            <CancelReservationButton id={reservation.id} />
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {reservation.statut === RESERVATION_STATUS.ANNULEE
            ? "Cette réservation a été annulée."
            : "Cette réservation ne peut plus être modifiée (déjà commencée ou terminée)."}
        </p>
      )}

      {reservation.retourSignaleAt ? (
        <Card>
          <CardContent className="space-y-1 p-4">
            <h2 className="text-sm font-semibold">Retour du matériel</h2>
            <p className="text-sm text-muted-foreground">
              Signalé le {formatDateLongue(reservation.retourSignaleAt)}
            </p>
            {retourProblemes.length > 0 ? (
              <p className="text-sm">
                Problème(s) signalé(s) : {retourProblemes.join(", ")}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Aucun problème signalé.
              </p>
            )}
            {reservation.retourCommentaire && (
              <p className="text-sm text-muted-foreground italic">
                « {reservation.retourCommentaire} »
              </p>
            )}
            {reservation.retourPhotoUrl && (
              <a
                href={reservation.retourPhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-1"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={reservation.retourPhotoUrl}
                  alt="Photo du retour de matériel"
                  className="h-24 w-24 rounded-lg object-cover border border-border"
                />
              </a>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {canSignalerRetour && (
            <SignalerRetourForm
              reservationId={reservation.id}
              problemes={problemeChoices}
            />
          )}
          {canSignalerRetourAdmin && (
            <MarquerRetourAdminButton reservationId={reservation.id} />
          )}
        </>
      )}

      <div className="border-t border-border pt-4 flex items-center gap-3 flex-wrap">
        <Button asChild variant="outline">
          <a
            href={`/espace/reservations/${reservation.id}/bon/pdf`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Voir le bon de réservation
          </a>
        </Button>
        {isAdmin && (
          <Button asChild variant="outline">
            <Link href={`/admin/factures/nouvelle?reservationId=${reservation.id}`}>
              Créer une facture pour cette réservation
            </Link>
          </Button>
        )}
        {!isAdmin && !existingInvoice && (
          <RequestInvoiceButton reservationId={reservation.id} />
        )}
        {!isAdmin &&
          existingInvoice &&
          existingInvoice.statut === INVOICE_STATUS.EN_ATTENTE_VALIDATION && (
            <p className="text-sm text-muted-foreground">
              Facture demandée, en attente de validation par un administrateur.
            </p>
          )}
        {!isAdmin && existingInvoice && existingInvoice.sentAt && (
          <p className="text-sm text-muted-foreground">
            Facture envoyée par e-mail le{" "}
            {formatDateLongue(existingInvoice.sentAt)}.
          </p>
        )}
      </div>
    </div>
  );
}
