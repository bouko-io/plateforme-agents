// Ouvre index.html dans un navigateur sans fenêtre, à 1440 et 375 px, lance un agent et l'équipe,
// prend des captures dans tests/captures/ et signale toute erreur console.
// Lancer : node tests/tester-interface.mjs   (nécessite Playwright ; sinon, utilisez l'aperçu de Claude Code)
// Variables facultatives : PLAYWRIGHT_MODULE (chemin du module), CHROMIUM_PATH (navigateur), URL_BASE (serveur).
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, "..");
let pw;
try { pw = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(path.join(process.env.PLAYWRIGHT_MODULE, "index.mjs")).href : "playwright"); }
catch { console.log("Playwright n'est pas installé : testez avec l'aperçu de Claude Code."); process.exit(0); }
const chromium = pw.chromium || pw.default.chromium;
const captures = path.join(ici, "captures");
fs.mkdirSync(captures, { recursive: true });
const navigateur = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const url = process.env.URL_BASE || pathToFileURL(path.join(racine, "index.html")).href;
let echecs = 0;
const verifier = (nom, ok) => { console.log((ok ? "OK   " : "ÉCHEC") + " " + nom); if (!ok) echecs++; };

for (const largeur of [1440, 375]) {
  const page = await navigateur.newPage({ viewport: { width: largeur, height: largeur === 375 ? 812 : 900 } });
  page.on("dialog", (d) => d.accept());
  const erreurs = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (process.env.URL_BASE && m.text().startsWith("Failed to load resource")) { console.log("info : /api absente, démonstration locale"); return; }
    erreurs.push(m.text());
  });
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto(url);
  await page.waitForSelector(".agent");
  await page.waitForTimeout(400);
  verifier(`[${largeur}] 4 agents listés`, (await page.locator(".agent").count()) === 4);
  verifier(`[${largeur}] pas de défilement horizontal`, !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  await page.screenshot({ path: path.join(captures, `agents-${largeur}.png`), fullPage: true });

  // Lancer l'agent « Réponse clients »
  await page.locator('.agent[data-id="reponse-clients"]').click();
  await page.click("#p-voir-instructions");
  verifier(`[${largeur}] instructions visibles`, (await page.textContent("#p-instructions")).includes("## Instructions"));
  await page.click("#p-lancer");
  await page.waitForSelector("#p-sortie:not([hidden])");
  verifier(`[${largeur}] sortie affichée`, (await page.locator("#p-texte p").count()) > 2);
  verifier(`[${largeur}] coût affiché`, (await page.textContent("#p-cout")).includes("jetons"));
  verifier(`[${largeur}] statut mis à jour`, (await page.textContent('.agent[data-id="reponse-clients"] .statut')).includes("Dernier lancement"));
  await page.screenshot({ path: path.join(captures, `sortie-${largeur}.png`), fullPage: true });

  // Entrée vide → message, pas d'appel
  await page.fill("#p-entree", "");
  await page.click("#p-lancer");
  verifier(`[${largeur}] entrée vide signalée`, await page.isVisible("#toast"));
  await page.click("#p-exemple");

  // Équipe
  await page.click('.onglet[data-vue="equipe"]');
  await page.click("#e-lancer");
  await page.waitForFunction(() => document.querySelectorAll(".etape").length === 2 && !document.querySelector("#e-lancer").disabled);
  verifier(`[${largeur}] équipe : 2 étapes`, (await page.locator(".etape").count()) === 2);
  verifier(`[${largeur}] équipe : tableau rendu`, (await page.locator(".etape table").count()) >= 1);
  await page.screenshot({ path: path.join(captures, `equipe-${largeur}.png`), fullPage: true });

  // Historique et rechargement
  await page.reload();
  await page.waitForSelector(".agent");
  await page.click('.onglet[data-vue="historique"]');
  verifier(`[${largeur}] historique gardé après rechargement`, (await page.locator(".historique details").count()) === 2);
  await page.locator(".historique summary").first().click();
  await page.screenshot({ path: path.join(captures, `historique-${largeur}.png`), fullPage: true });
  await page.click("#h-vider");
  verifier(`[${largeur}] historique vidé`, (await page.locator(".historique details").count()) === 0);
  verifier(`[${largeur}] zéro erreur console`, erreurs.length === 0);
  if (erreurs.length) console.log(erreurs);
  await page.close();
}
await navigateur.close();
console.log(echecs ? `\n${echecs} échec(s)` : "\nTout est bon. Captures dans tests/captures/");
process.exit(echecs ? 1 : 0);
