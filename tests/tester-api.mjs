// Teste api/run.js et api/telegram.js sans clé (mode démo), avec un faux req/res.
// Lancer : node tests/tester-api.mjs
import run from "../api/run.js";
import telegram from "../api/telegram.js";
import AGENTS from "../lib/agents.js";

for (const v of ["ANTHROPIC_API_KEY", "APP_ACCESS_CODE", "TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET"]) delete process.env[v];

function fauxRes() {
  return { statut: 200, corps: null, status(c) { this.statut = c; return this; }, json(o) { this.corps = o; return this; }, setHeader() {} };
}
async function appel(fn, method, body, headers = {}, query = {}) {
  const res = fauxRes(); await fn({ method, body, headers, query }, res); return res;
}
let echecs = 0;
const verifier = (nom, ok, d) => { console.log((ok ? "OK   " : "ÉCHEC") + " " + nom + (ok ? "" : " → " + JSON.stringify(d))); if (!ok) echecs++; };

verifier("4 agents construits", AGENTS.length === 4, AGENTS.map((a) => a.id));
for (const a of AGENTS) {
  verifier(`${a.id} : instructions sans la section démo`, a.instructions.includes("## Format de sortie") && !a.instructions.includes("Exemple de réponse"), a.id);
  const r = await appel(run, "POST", { agent: a.id, entree: a.exemple });
  verifier(`run ${a.id} en démo`, r.statut === 200 && r.corps.demo === true && r.corps.sortie.length > 50 && r.corps.cout_estime === true && r.corps.cout_usd > 0, r.corps);
}
const liste = await appel(run, "GET");
verifier("GET liste les agents", liste.statut === 200 && liste.corps.agents.length === 4 && liste.corps.demo === true, liste.corps);
const e1 = await appel(run, "POST", { agent: "inexistant", entree: "x" });
verifier("agent inconnu en 404", e1.statut === 404 && e1.corps.error.type === "agent_inconnu", e1.corps);
const e2 = await appel(run, "POST", { agent: "prospection", entree: "  " });
verifier("entrée vide en 400", e2.statut === 400, e2.corps);
const e3 = await appel(run, "POST", { agent: "prospection", entree: "x".repeat(20001) });
verifier("entrée trop longue en 413", e3.statut === 413, e3.corps);
const e4 = await appel(run, "DELETE");
verifier("méthode refusée en 405", e4.statut === 405, e4.corps);
const e5 = await appel(run, "POST", JSON.stringify({ agent: "prospection", entree: "Café à Fès" }));
verifier("corps en texte JSON accepté", e5.statut === 200, e5.corps);
process.env.APP_ACCESS_CODE = "essai";
const e6 = await appel(run, "POST", { agent: "prospection", entree: "Café" });
verifier("code d'accès exigé en 401", e6.statut === 401, e6.corps);
const e7 = await appel(run, "POST", { agent: "prospection", entree: "Café" }, { "x-code-acces": "essai" });
verifier("bon code accepté", e7.statut === 200, e7.corps);
delete process.env.APP_ACCESS_CODE;

// Telegram : sans jeton → démo ; avec jeton mais mauvais secret → 401 (aucun appel réseau dans ces cas)
const t1 = await appel(telegram, "POST", { message: { text: "bonjour", chat: { id: 1 } } });
verifier("telegram sans jeton → démo 200", t1.statut === 200 && t1.corps.demo === true, t1.corps);
process.env.TELEGRAM_BOT_TOKEN = "faux-jeton-de-test";
process.env.TELEGRAM_WEBHOOK_SECRET = "secret_de_test";
const t2 = await appel(telegram, "POST", { message: { text: "bonjour", chat: { id: 1 } } }, { "x-telegram-bot-api-secret-token": "mauvais" });
verifier("telegram mauvais secret → 401", t2.statut === 401, t2.corps);
const t3 = await appel(telegram, "POST", { update_id: 1, edited_message: {} }, { "x-telegram-bot-api-secret-token": "secret_de_test" });
verifier("telegram update sans texte ignorée (200)", t3.statut === 200 && t3.corps.ignore, t3.corps);
const t4 = await appel(telegram, "GET", null, {}, {});
verifier("telegram GET sans installer → explication", t4.statut === 200, t4.corps);
process.env.TELEGRAM_WEBHOOK_SECRET = "pas valide !";
const t5 = await appel(telegram, "GET", null, {}, { installer: "1" });
verifier("telegram installer refuse un secret invalide", t5.statut === 400 && t5.corps.error.type === "secret_manquant", t5.corps);
delete process.env.TELEGRAM_BOT_TOKEN; delete process.env.TELEGRAM_WEBHOOK_SECRET;

console.log(echecs ? `\n${echecs} échec(s)` : "\nTout est bon.");
process.exit(echecs ? 1 : 0);
