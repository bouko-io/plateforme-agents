// Fonction Vercel : POST /api/run — lance un agent.
// Entrée JSON : { agent: "reponse-clients", entree: "texte…" }
// Sortie : { agent, sortie, demo, modele, usage, cout_usd, cout_estime }
// Erreurs : HTTP 4xx/5xx { error: { type, message } }
// GET /api/run : liste des agents disponibles (pratique pour vérifier le déploiement).
// Sans ANTHROPIC_API_KEY : 200 avec la réponse d'exemple de l'agent et demo:true.
// Si APP_ACCESS_CODE est défini sur Vercel, l'en-tête x-code-acces doit le contenir.
import { trouverAgent, listeAgents, executerAgent, ErreurAgent, MAX_CARACTERES } from "../lib/executer.js";

function erreur(res, status, type, message) {
  return res.status(status).json({ error: { type, message } });
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({ agents: listeAgents(), demo: !process.env.ANTHROPIC_API_KEY });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return erreur(res, 405, "methode_refusee", "Utilisez POST.");
  }
  const codeAttendu = process.env.APP_ACCESS_CODE;
  if (codeAttendu && req.headers["x-code-acces"] !== codeAttendu) {
    return erreur(res, 401, "code_requis", "Code d'accès manquant ou incorrect.");
  }

  let corps;
  try { corps = req.body; } catch { return erreur(res, 400, "json_invalide", "Le corps de la requête n'est pas du JSON valide."); }
  if (typeof corps === "string") { try { corps = JSON.parse(corps); } catch { corps = null; } }
  const { agent: idAgent, entree } = corps || {};

  const agent = trouverAgent(idAgent);
  if (!agent) return erreur(res, 404, "agent_inconnu", `Agent inconnu : ${String(idAgent)}. Avez-vous relancé scripts/construire-agents.mjs ?`);
  if (typeof entree !== "string" || !entree.trim()) return erreur(res, 400, "entree_vide", "Donnez un texte à l'agent.");
  if (entree.length > MAX_CARACTERES) return erreur(res, 413, "trop_long", `Texte trop long (plus de ${MAX_CARACTERES} caractères).`);

  try {
    const resultat = await executerAgent(agent, entree);
    return res.status(200).json({ agent: agent.id, ...resultat });
  } catch (e) {
    if (e instanceof ErreurAgent) return erreur(res, e.status, e.type, e.message);
    return erreur(res, 500, "interne", "Erreur inattendue pendant l'exécution de l'agent.");
  }
}
