-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Invoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "numero" TEXT NOT NULL,
    "reservationId" TEXT,
    "clientNom" TEXT NOT NULL,
    "clientEmail" TEXT NOT NULL,
    "clientAdresse" TEXT,
    "notes" TEXT,
    "caution" REAL,
    "statut" TEXT NOT NULL DEFAULT 'VALIDEE',
    "dateEmission" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creeParId" TEXT,
    "valideParId" TEXT,
    CONSTRAINT "Invoice_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Invoice_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Invoice_valideParId_fkey" FOREIGN KEY ("valideParId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Invoice" ("caution", "clientAdresse", "clientEmail", "clientNom", "createdAt", "dateEmission", "id", "notes", "numero", "reservationId", "sentAt", "statut") SELECT "caution", "clientAdresse", "clientEmail", "clientNom", "createdAt", "dateEmission", "id", "notes", "numero", "reservationId", "sentAt", "statut" FROM "Invoice";
DROP TABLE "Invoice";
ALTER TABLE "new_Invoice" RENAME TO "Invoice";
CREATE UNIQUE INDEX "Invoice_numero_key" ON "Invoice"("numero");
CREATE INDEX "Invoice_reservationId_idx" ON "Invoice"("reservationId");
CREATE INDEX "Invoice_creeParId_idx" ON "Invoice"("creeParId");
CREATE INDEX "Invoice_valideParId_idx" ON "Invoice"("valideParId");
CREATE TABLE "new_Reservation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "dateDebut" DATETIME NOT NULL,
    "dateFin" DATETIME NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "confirmeParId" TEXT,
    "confirmeAt" DATETIME,
    "retourSignaleAt" DATETIME,
    "retourProblemes" TEXT,
    "retourCommentaire" TEXT,
    "retourPhotoUrl" TEXT,
    "paiementStatut" TEXT NOT NULL DEFAULT 'NON_PAYE',
    "paiementMethode" TEXT,
    "paiementMontant" REAL,
    "paiementAt" DATETIME,
    "sumupCheckoutId" TEXT,
    CONSTRAINT "Reservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Reservation_confirmeParId_fkey" FOREIGN KEY ("confirmeParId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Reservation" ("createdAt", "dateDebut", "dateFin", "id", "note", "paiementAt", "paiementMethode", "paiementMontant", "paiementStatut", "retourCommentaire", "retourPhotoUrl", "retourProblemes", "retourSignaleAt", "statut", "sumupCheckoutId", "updatedAt", "userId") SELECT "createdAt", "dateDebut", "dateFin", "id", "note", "paiementAt", "paiementMethode", "paiementMontant", "paiementStatut", "retourCommentaire", "retourPhotoUrl", "retourProblemes", "retourSignaleAt", "statut", "sumupCheckoutId", "updatedAt", "userId" FROM "Reservation";
DROP TABLE "Reservation";
ALTER TABLE "new_Reservation" RENAME TO "Reservation";
CREATE INDEX "Reservation_userId_idx" ON "Reservation"("userId");
CREATE INDEX "Reservation_dateDebut_dateFin_idx" ON "Reservation"("dateDebut", "dateFin");
CREATE INDEX "Reservation_statut_idx" ON "Reservation"("statut");
CREATE INDEX "Reservation_confirmeParId_idx" ON "Reservation"("confirmeParId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
