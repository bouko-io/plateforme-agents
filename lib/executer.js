// Exécute un agent : ses instructions (agents/<id>.md) deviennent le prompt système de Claude.
// Partagé par api/run.js (le tableau de bord) et api/telegram.js (le bot).
// Ce dossier lib/ est en dehors de api/ : Vercel n'en fait pas une adresse, mais l'embarque dans
// les fonctions qui l'importent (doc Vercel « Node.js runtime », lue le 29 nov. 2026).
import AGENTS from "./agents.js";

// Tarifs en dollars par million de jetons (entrée / sortie).
// LUS le 29 nov. 2026 dans la référence des modèles Anthropic (copie datée du 3 nov. 2026), pas mesurés.
// À revérifier sur https://www.anthropic.com/pricing avant de s'y fier pour un budget.
export const TARIFS = {
  "claude-sonnet-5-5": { entree: 2, sortie: 10 },
  "claude-opus-5-5": { entree: 4, sortie: 20 },
  "claude-haiku-5-5": { entree: 0.1, sortie: 0.5 }
};

export const MAX_CARACTERES = 20000;

export function trouverAgent(id) {
  return AGENTS.find((a) => a.id === id) || null;
}
export function listeAgents() {
  return AGENTS.map(({ id, nom, role }) => ({ id, nom, role }));
}

export function coutUSD(modele, usage) {
  const t = TARIFS[modele];
  if (!t || !usage) return null;
  const entree = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
  return (entree * t.entree + (usage.output_tokens || 0) * t.sortie) / 1e6;
}

export class ErreurAgent extends Error {
  constructor(status, type, message) { super(message); this.status = status; this.type = type; }
}

// Renvoie { sortie, demo, modele, usage, cout_usd, cout_estime }
export async function executerAgent(agent, entree) {
  const modele = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

  if (!process.env.ANTHROPIC_API_KEY) {
    // Mode démonstration : la réponse d'exemple écrite dans le fichier de l'agent.
    // Les jetons sont estimés (environ 4 caractères par jeton) pour montrer à quoi ressemble le coût.
    const sortie = agent.demo || `Démonstration : l'agent « ${agent.nom} » répondrait ici.`;
    const usage = { input_tokens: Math.ceil((agent.instructions.length + entree.length) / 4), output_tokens: Math.ceil(sortie.length / 4) };
    return { sortie, demo: true, modele, usage, cout_usd: coutUSD(modele, usage), cout_estime: true };
  }

  let reponse;
  try {
    reponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: modele,
        max_tokens: 4000,
        system: agent.instructions + "\n\nRéponds en français, directement dans le format demandé, sans introduction.",
        messages: [{ role: "user", content: entree }]
      })
    });
  } catch (e) {
    throw new ErreurAgent(502, "reseau", "Impossible de joindre l'API Claude.");
  }
  const donnees = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const err = (donnees && donnees.error) || {};
    throw new ErreurAgent(reponse.status >= 500 ? 502 : reponse.status, err.type || "api_claude", err.message || `Erreur ${reponse.status}`);
  }
  if (donnees.stop_reason === "refusal") throw new ErreurAgent(422, "refus", "Claude a refusé de traiter cette demande.");
  // On ne garde que les blocs de texte (la réponse peut aussi contenir des blocs de réflexion).
  const sortie = (donnees.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  const tronque = donnees.stop_reason === "max_tokens";
  return {
    sortie: tronque ? sortie + "\n\n[Réponse coupée : limite de longueur atteinte]" : sortie,
    demo: false, modele: donnees.model || modele, usage: donnees.usage,
    cout_usd: coutUSD(modele, donnees.usage), cout_estime: false
  };
}
