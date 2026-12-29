import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ConfirmReservationButton,
  DeleteReservationButton,
} from "@/components/admin/reservation-actions";
import { CancelReservationButton } from "@/components/reservation/cancel-reservation-button";
import {
  ReservationsCalendar,
  type DayEquipmentSummary,
} from "@/components/admin/reservations-calendar";
import {
  RESERVATION_STATUS,
  STATUS_LABELS,
  ACTIVE_RESERVATION_STATUSES,
  BENEFICIAIRE_LABELS,
  PAIEMENT_STATUS,
  PAIEMENT_METHODE_LABELS,
  type ReservationStatus,
  type Beneficiaire,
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
import { formatDateCourte, formatEuros, reservationTotalPrice } from "@/lib/utils";
import { isValidDateInput, parseDateInput } from "@/lib/dates";
import type { Prisma } from "@prisma/client";

export const metadata: Metadata = {
  title: "Gestion des réservations",
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function buildViewHref(
  filters: { statut?: string; userId?: string; date?: string; periode?: string },
  vue: "liste" | "calendrier",
  mois?: string,
) {
  const params = new URLSearchParams();
  if (filters.statut) params.set("statut", filters.statut);
  if (filters.userId) params.set("userId", filters.userId);
  if (vue === "liste") {
    if (filters.date) params.set("date", filters.date);
    if (filters.periode && filters.periode !== "a_venir") {
      params.set("periode", filters.periode);
    }
  }
  if (vue === "calendrier") {
    params.set("vue", "calendrier");
    if (mois) params.set("mois", mois);
  }
  const qs = params.toString();
  return `/admin/reservations${qs ? `?${qs}` : ""}`;
}

export default async function AdminReservationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    statut?: string;
    userId?: string;
    date?: string;
    periode?: string;
    vue?: string;
    mois?: string;
  }>;
}) {
  const { statut, userId, date, periode: periodeParam, vue, mois } =
    await searchParams;
  const vueCalendrier = vue === "calendrier";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const moisValide = mois && /^\d{4}-\d{2}$/.test(mois);
  const year = moisValide ? Number(mois!.slice(0, 4)) : now.getFullYear();
  const monthIndex = moisValide ? Number(mois!.slice(5, 7)) - 1 : now.getMonth();

  // Période affichée : par défaut "à venir & en cours" pour ne pas surcharger.
  const periode =
    periodeParam === "passees" || periodeParam === "toutes"
      ? periodeParam
      : "a_venir";

  const where: Prisma.ReservationWhereInput = {};
  if (statut && statut in STATUS_LABELS) {
    where.statut = statut;
  }
  if (userId) where.userId = userId;
  if (isValidDateInput(date)) {
    // Un jour précis a été demandé : il prime sur la période générale.
    const d = parseDateInput(date);
    where.dateDebut = { lte: d };
    where.dateFin = { gte: d };
  } else if (periode === "a_venir") {
    where.dateFin = { gte: today }; // en cours ou à venir
  } else if (periode === "passees") {
    where.dateFin = { lt: today }; // terminées
  }
  // periode === "toutes" : aucune contrainte de date

  // Indisponibilités affichées dans la même fenêtre de dates que les réservations.
  const blockedWhere: Prisma.BlockedPeriodWhereInput = {};
  if (isValidDateInput(date)) {
    const d = parseDateInput(date);
    blockedWhere.dateDebut = { lte: d };
    blockedWhere.dateFin = { gte: d };
  } else if (periode === "a_venir") {
    blockedWhere.dateFin = { gte: today };
  } else if (periode === "passees") {
    blockedWhere.dateFin = { lt: today };
  }

  const [reservations, users, blockedPeriods] = await Promise.all([
    prisma.reservation.findMany({
      where,
      include: {
        user: true,
        items: { include: { equipment: true } },
        confirmePar: { select: { nom: true, prenom: true } },
      },
      orderBy: { dateDebut: "desc" },
    }),
    prisma.user.findMany({ orderBy: { nom: "asc" } }),
    prisma.blockedPeriod.findMany({
      where: blockedWhere,
      include: { equipment: true },
      orderBy: { dateDebut: "desc" },
    }),
  ]);

  // Vue calendrier : agrège le matériel réservé par jour sur le mois affiché.
  const byDay = new Map<string, DayEquipmentSummary>();
  const blockedDaysMap = new Map<string, string[]>();
  if (vueCalendrier) {
    const monthStart = new Date(year, monthIndex, 1);
    const monthEnd = new Date(year, monthIndex + 1, 0);
    const calendarWhere: Prisma.ReservationWhereInput = {
      statut: { in: ACTIVE_RESERVATION_STATUSES },
      dateDebut: { lte: monthEnd },
      dateFin: { gte: monthStart },
    };
    if (statut && statut in STATUS_LABELS) calendarWhere.statut = statut;
    if (userId) calendarWhere.userId = userId;

    const [monthReservations, monthBlocked] = await Promise.all([
      prisma.reservation.findMany({
        where: calendarWhere,
        include: { items: { include: { equipment: true } } },
      }),
      prisma.blockedPeriod.findMany({
        where: { dateDebut: { lte: monthEnd }, dateFin: { gte: monthStart } },
        include: { equipment: true },
      }),
    ]);

    const daysInMonth = monthEnd.getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const day = new Date(year, monthIndex, d);
      const key = `${year}-${pad(monthIndex + 1)}-${pad(d)}`;
      const perEquipment = new Map<string, number>();
      for (const r of monthReservations) {
        if (r.dateDebut > day || r.dateFin < day) continue;
        for (const it of r.items) {
          perEquipment.set(
            it.equipment.nom,
            (perEquipment.get(it.equipment.nom) ?? 0) + it.quantite,
          );
        }
      }
      if (perEquipment.size > 0) {
        byDay.set(
          key,
          Array.from(perEquipment.entries()).map(([nom, quantite]) => ({
            nom,
            quantite,
          })),
        );
      }

      const blockedLabels = monthBlocked
        .filter((b) => b.dateDebut <= day && b.dateFin >= day)
        .map((b) => (b.equipment ? b.equipment.nom : "Tout le matériel"));
      if (blockedLabels.length > 0) {
        blockedDaysMap.set(key, blockedLabels);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Réservations</h1>
          <p className="text-muted-foreground mt-1">
            {reservations.length} réservation
            {reservations.length > 1 ? "s" : ""}
            {blockedPeriods.length > 0 &&
              ` · ${blockedPeriods.length} indisponibilité${blockedPeriods.length > 1 ? "s" : ""}`}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-border overflow-hidden text-sm">
          <Link
            href={buildViewHref({ statut, userId, date, periode }, "liste")}
            className={`px-3 py-1.5 ${!vueCalendrier ? "bg-primary text-white" : "hover:bg-muted"}`}
          >
            Vue liste
          </Link>
          <Link
            href={buildViewHref({ statut, userId, date, periode }, "calendrier", mois)}
            className={`px-3 py-1.5 ${vueCalendrier ? "bg-primary text-white" : "hover:bg-muted"}`}
          >
            Vue calendrier
          </Link>
        </div>
      </div>

      {/* Filtres (formulaire GET, fonctionne sans JavaScript) */}
      <Card>
        <CardContent>
          <form
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end"
          >
            <div>
              <label className="block text-sm font-medium mb-1" htmlFor="periode">
                Période
              </label>
              <select
                id="periode"
                name="periode"
                defaultValue={periode}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="a_venir">À venir &amp; en cours</option>
                <option value="passees">Passées</option>
                <option value="toutes">Toutes</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" htmlFor="statut">
                Statut
              </label>
              <select
                id="statut"
                name="statut"
                defaultValue={statut ?? ""}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Tous</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" htmlFor="userId">
                Membre
              </label>
              <select
                id="userId"
                name="userId"
                defaultValue={userId ?? ""}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Tous</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.prenom} {u.nom}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" htmlFor="date">
                Actives à la date
              </label>
              <input
                id="date"
                name="date"
                type="date"
                defaultValue={date ?? ""}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit">Filtrer</Button>
              <Button asChild variant="outline" type="button">
                <Link href="/admin/reservations">Réinitialiser</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {vueCalendrier ? (
        <ReservationsCalendar
          year={year}
          monthIndex={monthIndex}
          byDay={byDay}
          blockedByDay={blockedDaysMap}
          baseQuery={{ statut, userId }}
        />
      ) : reservations.length === 0 && blockedPeriods.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          Aucune réservation ni indisponibilité ne correspond à ces critères.
        </Card>
      ) : (
        <div className="space-y-3">
          {blockedPeriods.map((b) => (
            <Card key={`blocked-${b.id}`} className="border-amber-200 bg-amber-50/50">
              <CardContent>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <p className="font-medium text-amber-900">
                      🔒 Indisponible : {b.equipment ? b.equipment.nom : "Tout le matériel"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Du {formatDateCourte(b.dateDebut)} au{" "}
                      {formatDateCourte(b.dateFin)}
                    </p>
                    <p className="text-sm text-muted-foreground italic mt-1">
                      « {b.motif} »
                    </p>
                  </div>
                  <Link
                    href="/admin/indisponibilites"
                    className="text-sm text-primary hover:underline whitespace-nowrap"
                  >
                    Gérer
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
          {reservations.map((r) => {
            const cautionTotale = r.items.reduce(
              (sum, it) => sum + it.quantite * (it.equipment.caution ?? 0),
              0,
            );
            const prixTotal = reservationTotalPrice(r.items);
            const modifiable =
              r.statut !== RESERVATION_STATUS.ANNULEE &&
              r.statut !== RESERVATION_STATUS.TERMINEE;
            return (
              <Card key={r.id}>
                <CardContent>
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <p className="font-medium">
                        {r.user.prenom} {r.user.nom}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Du {formatDateCourte(r.dateDebut)} au{" "}
                        {formatDateCourte(r.dateFin)}
                      </p>
                      <p className="text-sm mt-0.5">
                        <span className="font-semibold text-foreground">
                          Prix : {formatEuros(prixTotal)}
                        </span>
                        {cautionTotale > 0 && (
                          <span className="text-muted-foreground">
                            {" "}
                            · caution {formatEuros(cautionTotale)}
                          </span>
                        )}
                      </p>
                      <p className="text-sm mt-0.5">
                        {r.paiementStatut === PAIEMENT_STATUS.PAYE ? (
                          <span className="text-success font-medium">
                            ✅ Payé
                            {r.paiementMethode &&
                              ` (${PAIEMENT_METHODE_LABELS[r.paiementMethode as PaiementMethode]})`}
                          </span>
                        ) : (
                          <span className="text-amber-700">
                            ⏳ Reste à payer : {formatEuros(prixTotal)}
                          </span>
                        )}
                      </p>
                      <ul className="mt-2 text-sm text-muted-foreground">
                        {r.items.map((it) => {
                          const opts = parseOptionsChoisies(it.optionsChoisies);
                          return (
                            <li key={it.id}>
                              {it.quantite} × {it.equipment.nom}
                              {it.beneficiaire && (
                                <span>
                                  {" "}
                                  —{" "}
                                  {BENEFICIAIRE_LABELS[
                                    it.beneficiaire as Beneficiaire
                                  ] ?? it.beneficiaire}
                                </span>
                              )}
                              {opts.length > 0 && (
                                <span className="block text-xs pl-4">
                                  Options : {opts.join(", ")}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      {r.note && (
                        <p className="mt-1 text-sm italic text-muted-foreground">
                          « {r.note} »
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <StatusBadge
                        status={r.statut as ReservationStatus}
                        label={STATUS_LABELS[r.statut as ReservationStatus]}
                      />
                      {r.confirmePar && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Par {r.confirmePar.prenom} {r.confirmePar.nom}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-4 flex-wrap">
                    {r.statut === RESERVATION_STATUS.EN_ATTENTE && (
                      <ConfirmReservationButton id={r.id} />
                    )}
                    <Link
                      href={`/espace/reservations/${r.id}`}
                      className="text-sm text-primary hover:underline"
                    >
                      Voir / modifier
                    </Link>
                    {modifiable && (
                      <CancelReservationButton
                        id={r.id}
                        className="text-sm text-danger hover:underline"
                      />
                    )}
                    {!modifiable && <DeleteReservationButton id={r.id} />}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
