import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/constants";
import { lineItemPrice, voucherItemLabel } from "@/lib/utils";
import { generateVoucherPdf } from "@/lib/pdf/generate-voucher-pdf";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }

  const { id } = await params;
  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: { user: true, items: { include: { equipment: true } } },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
  }

  const isAdmin = session.user.role === ROLES.ADMIN;
  if (reservation.userId !== session.user.id && !isAdmin) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }

  const cautionTotale = reservation.items.reduce(
    (sum, it) => sum + it.quantite * (it.equipment.caution ?? 0),
    0,
  );

  const pdf = await generateVoucherPdf({
    reservationId: reservation.id,
    dateDebut: reservation.dateDebut,
    dateFin: reservation.dateFin,
    memberNom: `${reservation.user.prenom} ${reservation.user.nom}`,
    memberEmail: reservation.user.email,
    items: reservation.items.map((it) => ({
      nom: voucherItemLabel(it),
      quantite: it.quantite,
      montant: lineItemPrice(it),
    })),
    caution: cautionTotale,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="bon-reservation-${reservation.id.slice(-8)}.pdf"`,
    },
  });
}
