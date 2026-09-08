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
    CONSTRAINT "Invoice_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Invoice" ("caution", "clientAdresse", "clientEmail", "clientNom", "createdAt", "dateEmission", "id", "notes", "numero", "reservationId", "sentAt") SELECT "caution", "clientAdresse", "clientEmail", "clientNom", "createdAt", "dateEmission", "id", "notes", "numero", "reservationId", "sentAt" FROM "Invoice";
DROP TABLE "Invoice";
ALTER TABLE "new_Invoice" RENAME TO "Invoice";
CREATE UNIQUE INDEX "Invoice_numero_key" ON "Invoice"("numero");
CREATE INDEX "Invoice_reservationId_idx" ON "Invoice"("reservationId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
