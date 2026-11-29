// Lance un agent depuis la ligne de commande (utilisé par le sous-agent evaluateur).
//   node tests/lancer-agent.mjs <id-agent> "texte d'entrée"
// Sans ANTHROPIC_API_KEY dans l'environnement : réponse de démonstration (demo: true).
import { trouverAgent, executerAgent } from "../lib/executer.js";

const [id, ...reste] = process.argv.slice(2);
const entree = reste.join(" ").trim();
const agent = trouverAgent(id);
if (!agent) { console.error(`Agent inconnu : ${id}. Relancez node scripts/construire-agents.mjs ?`); process.exit(1); }
if (!entree) { console.error("Donnez un texte d'entrée entre guillemets."); process.exit(1); }
const r = await executerAgent(agent, entree);
console.log(JSON.stringify({ agent: id, demo: r.demo, modele: r.modele, usage: r.usage, cout_usd: r.cout_usd }, null, 2));
console.log("\n--- Réponse ---\n" + r.sortie);
