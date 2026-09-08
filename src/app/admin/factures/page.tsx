import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatEuros, formatDateCourte } from "@/lib/utils";
import { INVOICE_STATUS } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Factures",
};

export default async function FacturesPage() {
  const factures = await prisma.invoice.findMany({
    orderBy: { createdAt: "desc" },
    include: { items: true },
  });

  const aValider = factures.filter(
    (f) => f.statut === INVOICE_STATUS.EN_ATTENTE_VALIDATION,
  );

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Factures</h1>
          <p className="text-muted-foreground mt-1">
            {factures.length} facture{factures.length > 1 ? "s" : ""} au total
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/factures/nouvelle">+ Nouvelle facture</Link>
        </Button>
      </div>

      {aValider.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Demandes à valider ({aValider.length})
          </h2>
          <div className="space-y-2">
            {aValider.map((f) => {
              const total = f.items.reduce((sum, it) => sum + it.montant, 0);
              return (
                <Card key={f.id} className="border-amber-200 bg-amber-50/50">
                  <div className="flex items-center justify-between gap-4 flex-wrap p-4">
                    <div>
                      <p className="font-medium">
                        {f.numero} — {f.clientNom}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Demandée le {formatDateCourte(f.createdAt)} · {formatEuros(total)}
                      </p>
                    </div>
                    <Link
                      href={`/admin/factures/${f.id}`}
                      className="text-primary hover:underline text-sm font-medium"
                    >
                      Contrôler et valider
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {factures.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          Aucune facture pour le moment.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="p-3 font-medium">N°</th>
                  <th className="p-3 font-medium">Client</th>
                  <th className="p-3 font-medium">Date</th>
                  <th className="p-3 font-medium">Montant</th>
                  <th className="p-3 font-medium">Statut</th>
                  <th className="p-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {factures.map((f) => {
                  const total = f.items.reduce((sum, it) => sum + it.montant, 0);
                  return (
                    <tr key={f.id} className="border-b border-border last:border-0">
                      <td className="p-3 font-medium">{f.numero}</td>
                      <td className="p-3">{f.clientNom}</td>
                      <td className="p-3 text-muted-foreground">
                        {formatDateCourte(f.dateEmission)}
                      </td>
                      <td className="p-3">{formatEuros(total)}</td>
                      <td className="p-3">
                        {f.statut === INVOICE_STATUS.EN_ATTENTE_VALIDATION ? (
                          <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-medium">
                            À valider
                          </span>
                        ) : f.sentAt ? (
                          <span className="inline-flex items-center rounded-full bg-green-100 text-green-800 px-2.5 py-0.5 text-xs font-medium">
                            Envoyée
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-200 text-slate-600 px-2.5 py-0.5 text-xs font-medium">
                            Non envoyée
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <Link
                          href={`/admin/factures/${f.id}`}
                          className="text-primary hover:underline text-sm font-medium"
                        >
                          Voir
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
