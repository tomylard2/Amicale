// Pré-remplit, pour chaque matériel du catalogue réel de l'amicale, une
// liste de problèmes "par défaut" signalables au retour (vaisselle sale,
// verre cassé, ne fonctionne plus...). L'admin peut ensuite librement les
// modifier, en ajouter ou en retirer depuis la fiche de chaque matériel
// (Admin > Matériel > Modifier).
//
// Script à lancer UNE SEULE FOIS, après le déploiement de la fonctionnalité
// "signalement de retour de matériel". Il ne touche que les matériels dont
// le nom correspond exactement à la liste ci-dessous (les autres matériels
// du catalogue ne sont pas modifiés) ; relancer le script est sans risque :
// la liste de chaque matériel traité est simplement remplacée par celle
// définie ici.
//
// Usage : node scripts/seed-equipment-problemes.mjs
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const VAISSELLE = ["Vaisselle sale", "Pièce(s) manquante(s)", "Pièce(s) cassée(s)"];
const MOBILIER = ["Sale / taché", "Cassé / abîmé", "Pièce manquante"];
const STRUCTURE = ["Déchiré", "Sale", "Pièce manquante (piquet, sandow...)"];
const APPAREIL = ["Ne fonctionne plus", "Sale", "Pièce ou câble manquant"];

// Nom du matériel (doit correspondre exactement à celui du catalogue) →
// liste de problèmes par défaut.
const DEFAULTS = {
  "Barbecue": ["Grille(s)/cuve sale", "Ne fonctionne plus", "Pièce manquante"],
  "Barnum 3x3": STRUCTURE,
  "Barnum 6x3": STRUCTURE,
  "Carafes": VAISSELLE,
  "Chaise non pliante": MOBILIER,
  "Chaise pliante": MOBILIER,
  "Enceinte Bose": APPAREIL,
  "Friteuse": ["Cuve sale / huile non vidée", "Ne fonctionne plus", "Pièce manquante"],
  "Guirlandes Lumineuses Blanc Chaud": APPAREIL,
  "Guirlandes Lumineuses Multicolores": APPAREIL,
  "Lot Assiettes (25 Pièces)": VAISSELLE,
  "Lot Verres à Pied 9cl (48 Pièces)": VAISSELLE,
  "Lot de 12 Flûte à champagne 13cl": VAISSELLE,
  "Lot de 12 Flûte à champagne type Ballon 13cl": VAISSELLE,
  "Lot de 25 ECOCUP 45cl": ["Sale", "Pièce(s) manquante(s)"],
  "Lot de couverts (25 Pièces)": VAISSELLE,
  "Mange Debout": MOBILIER,
  "Percolateur": APPAREIL,
  "Structure Gonflable": STRUCTURE,
  "Table 10Pers.": MOBILIER,
  "Table 8Pers.": MOBILIER,
  "Tasses": VAISSELLE,
  "Tireuse à bière (FUT DE 5L)": ["Ne fonctionne plus", "Sale (non nettoyée)", "Pièce manquante"],
};

async function main() {
  let traites = 0;
  let introuvables = [];

  for (const [nom, problemes] of Object.entries(DEFAULTS)) {
    const equipment = await prisma.equipment.findFirst({ where: { nom } });
    if (!equipment) {
      introuvables.push(nom);
      continue;
    }
    await prisma.equipmentProbleme.deleteMany({
      where: { equipmentId: equipment.id },
    });
    await prisma.equipmentProbleme.createMany({
      data: problemes.map((label, i) => ({
        equipmentId: equipment.id,
        label,
        ordre: i,
      })),
    });
    traites++;
    console.log(`✅ ${nom} → ${problemes.join(", ")}`);
  }

  console.log("──────────────────────────────────────────────");
  console.log(`${traites} matériel(s) mis à jour.`);
  if (introuvables.length > 0) {
    console.log(
      `⚠️  Nom(s) non trouvé(s) dans le catalogue (ignorés) : ${introuvables.join(", ")}`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
