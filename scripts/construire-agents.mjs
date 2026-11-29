// Lit agents/*.md et fabrique deux fichiers :
//   - agents/agents.js  : pour la page (window.AGENTS), marche même en ouvrant index.html directement
//   - lib/agents.js     : pour les fonctions Vercel (import), embarqué automatiquement au déploiement
// À relancer après CHAQUE modification d'un fichier agents/*.md :  node scripts/construire-agents.mjs
// Pourquoi un fichier généré ? Une fonction Vercel n'embarque que les fichiers qu'elle importe ;
// lire agents/*.md au moment de l'appel risquerait de ne rien trouver une fois en ligne.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dossier = path.join(racine, "agents");
const SEPARATEUR_DEMO = /^## Exemple de réponse.*$/m;

const agents = fs.readdirSync(dossier).filter((f) => f.endsWith(".md")).sort().map((fichier) => {
  const brut = fs.readFileSync(path.join(dossier, fichier), "utf8").replace(/\r\n/g, "\n");
  const m = brut.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${fichier} : l'en-tête --- … --- est manquant.`);
  const meta = {};
  for (const ligne of m[1].split("\n")) {
    const i = ligne.indexOf(":");
    if (i > 0) meta[ligne.slice(0, i).trim()] = ligne.slice(i + 1).trim();
  }
  for (const champ of ["nom", "role", "entree"]) {
    if (!meta[champ]) throw new Error(`${fichier} : le champ « ${champ} » manque dans l'en-tête.`);
  }
  const [instructions, demo = ""] = m[2].split(SEPARATEUR_DEMO);
  return {
    id: fichier.replace(/\.md$/, ""),
    fichier: "agents/" + fichier,
    nom: meta.nom,
    role: meta.role,
    entree: meta.entree,
    exemple: meta.exemple || "",
    instructions: instructions.trim(),
    demo: demo.trim()
  };
});

const json = JSON.stringify(agents, null, 2);
const entete = "// FICHIER GÉNÉRÉ par scripts/construire-agents.mjs — ne pas modifier à la main : modifiez agents/*.md\n";
fs.writeFileSync(path.join(dossier, "agents.js"), entete + "window.AGENTS = " + json + ";\n");
fs.mkdirSync(path.join(racine, "lib"), { recursive: true });
fs.writeFileSync(path.join(racine, "lib", "agents.js"), entete + "export default " + json + ";\n");
console.log(`${agents.length} agents construits : ${agents.map((a) => a.id).join(", ")}`);
