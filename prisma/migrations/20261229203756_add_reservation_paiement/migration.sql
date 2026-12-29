-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Reservation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "dateDebut" DATETIME NOT NULL,
    "dateFin" DATETIME NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'EN_ATTENTE',
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "retourSignaleAt" DATETIME,
    "retourProblemes" TEXT,
    "retourCommentaire" TEXT,
    "retourPhotoUrl" TEXT,
    "paiementStatut" TEXT NOT NULL DEFAULT 'NON_PAYE',
    "paiementMontant" REAL,
    "paiementAt" DATETIME,
    "sumupCheckoutId" TEXT,
    CONSTRAINT "Reservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Reservation" ("createdAt", "dateDebut", "dateFin", "id", "note", "retourCommentaire", "retourPhotoUrl", "retourProblemes", "retourSignaleAt", "statut", "updatedAt", "userId") SELECT "createdAt", "dateDebut", "dateFin", "id", "note", "retourCommentaire", "retourPhotoUrl", "retourProblemes", "retourSignaleAt", "statut", "updatedAt", "userId" FROM "Reservation";
DROP TABLE "Reservation";
ALTER TABLE "new_Reservation" RENAME TO "Reservation";
CREATE INDEX "Reservation_userId_idx" ON "Reservation"("userId");
CREATE INDEX "Reservation_dateDebut_dateFin_idx" ON "Reservation"("dateDebut", "dateFin");
CREATE INDEX "Reservation_statut_idx" ON "Reservation"("statut");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
