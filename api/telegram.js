// Fonction Vercel FACULTATIVE : /api/telegram — parler aux agents depuis Telegram.
// Ne fait rien tant que TELEGRAM_BOT_TOKEN n'est pas défini sur Vercel (répond { demo: true }).
//
// Vérifié dans la documentation officielle (core.telegram.org/bots/api et /bots/faq), lue le 29 nov. 2026 :
// - Le webhook se déclare avec setWebhook (url en HTTPS, ports 443, 80, 88 ou 8443) et un secret_token
//   facultatif : 1 à 256 caractères, uniquement A-Z, a-z, 0-9, _ et -.
// - Telegram renvoie ce secret dans l'en-tête « X-Telegram-Bot-Api-Secret-Token » de chaque requête.
// - Chaque mise à jour arrive en POST (JSON « Update »). Toute réponse hors 2xx est renvoyée plus tard
//   (nombre d'essais non précisé) : on répond donc TOUJOURS 200, même en cas d'erreur interne.
// - Tant qu'un webhook est actif, getUpdates ne marche plus.
// - sendMessage : chat_id + text, 1 à 4096 caractères. Réponse { ok, result } ou { ok:false, error_code, description }.
// - Limites d'envoi (FAQ) : éviter plus d'1 message par seconde dans une même conversation,
//   20 messages par minute dans un groupe, environ 30 messages par seconde au total.
//
// Utilisation dans Telegram :
//   /agents                     → liste des agents
//   /reponse-clients <texte>    → lance cet agent (remplacez par l'identifiant d'un agent)
//   <texte seul>                → lance l'agent par défaut (TELEGRAM_AGENT_PAR_DEFAUT, sinon reponse-clients)
//
// Mise en place : GET /api/telegram?installer=1 déclare le webhook vers l'adresse de production Vercel.
import { trouverAgent, listeAgents, executerAgent } from "../lib/executer.js";

const API = (methode) => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${methode}`;
const LIMITE_TELEGRAM = 4096;

async function appelTelegram(methode, donnees) {
  const r = await fetch(API(methode), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(donnees)
  });
  const json = await r.json().catch(() => ({ ok: false, description: "réponse illisible" }));
  if (!json.ok) console.error(`Telegram ${methode} a échoué :`, json.error_code, json.description);
  return json;
}

// Découpe un long texte en messages de 4096 caractères au plus.
function decouper(texte) {
  const morceaux = [];
  for (let i = 0; i < texte.length; i += LIMITE_TELEGRAM - 96) morceaux.push(texte.slice(i, i + LIMITE_TELEGRAM - 96));
  return morceaux.length ? morceaux : ["(réponse vide)"];
}

async function envoyer(chatId, texte) {
  const morceaux = decouper(texte);
  for (let i = 0; i < morceaux.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1100)); // 1 message par seconde au plus dans une conversation
    await appelTelegram("sendMessage", { chat_id: chatId, text: morceaux[i] });
  }
}

export default async function handler(req, res) {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    return res.status(200).json({ ok: true, demo: true, message: "Telegram n'est pas activé : ajoutez TELEGRAM_BOT_TOKEN sur Vercel." });
  }
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

  // 1. Installation du webhook (une seule fois, depuis le navigateur)
  if (req.method === "GET") {
    if (!req.query || req.query.installer !== "1") return res.status(200).json({ ok: true, message: "Ajoutez ?installer=1 pour déclarer le webhook." });
    if (!secret || !/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
      return res.status(400).json({ error: { type: "secret_manquant", message: "TELEGRAM_WEBHOOK_SECRET doit exister (1 à 256 caractères : lettres, chiffres, _ et -)." } });
    }
    // L'adresse vient de Vercel (ou de PUBLIC_URL), jamais de la requête : personne ne peut détourner le webhook.
    const domaine = process.env.PUBLIC_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL);
    if (!domaine) return res.status(400).json({ error: { type: "adresse_inconnue", message: "Définissez PUBLIC_URL (ex. https://mon-projet.vercel.app)." } });
    const r = await appelTelegram("setWebhook", {
      url: domaine.replace(/\/$/, "") + "/api/telegram",
      secret_token: secret,
      allowed_updates: ["message"],
      drop_pending_updates: true
    });
    return res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true, message: "Webhook installé. Écrivez /agents à votre bot." } : { error: { type: "telegram", message: r.description || "setWebhook a échoué" } });
  }

  if (req.method !== "POST") return res.status(405).json({ error: { type: "methode_refusee", message: "Utilisez POST." } });

  // 2. Vérifier que la requête vient bien de Telegram
  if (!secret || req.headers["x-telegram-bot-api-secret-token"] !== secret) {
    return res.status(401).json({ error: { type: "non_autorise", message: "Secret Telegram absent ou incorrect." } });
  }

  try {
    let update;
    try { update = req.body; } catch { update = null; }
    const message = update && update.message;
    if (!message || typeof message.text !== "string") return res.status(200).json({ ok: true, ignore: "pas un message texte" });
    const chatId = message.chat && message.chat.id;

    // 3. Seules les conversations autorisées peuvent utiliser les agents (sinon, n'importe qui dépense vos crédits)
    const autorises = (process.env.TELEGRAM_CHATS_AUTORISES || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (autorises.length && !autorises.includes(String(chatId))) {
      await envoyer(chatId, `Accès non autorisé. Votre identifiant de conversation est ${chatId} : donnez-le à l'administrateur.`);
      return res.status(200).json({ ok: true });
    }

    const texte = message.text.trim();
    if (texte === "/start" || texte === "/agents") {
      const liste = listeAgents().map((a) => `/${a.id} — ${a.role}`).join("\n");
      await envoyer(chatId, `Agents d'Atlas Distribution :\n\n${liste}\n\nÉcrivez /identifiant suivi de votre texte.`);
      return res.status(200).json({ ok: true });
    }

    let idAgent = process.env.TELEGRAM_AGENT_PAR_DEFAUT || "reponse-clients";
    let entree = texte;
    const commande = texte.match(/^\/([a-z0-9-]+)(?:@\w+)?\s*([\s\S]*)$/i);
    if (commande) { idAgent = commande[1]; entree = commande[2].trim(); }
    const agent = trouverAgent(idAgent);
    if (!agent) { await envoyer(chatId, `Agent inconnu : ${idAgent}. Écrivez /agents pour la liste.`); return res.status(200).json({ ok: true }); }
    if (!entree) { await envoyer(chatId, `Écrivez votre texte après /${agent.id}.`); return res.status(200).json({ ok: true }); }

    const r = await executerAgent(agent, entree.slice(0, 20000));
    await envoyer(chatId, (r.demo ? "[Démonstration — pas de clé Claude]\n\n" : "") + r.sortie);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("Erreur webhook Telegram :", e.message);
    return res.status(200).json({ ok: true, erreur: "interne" }); // 200 pour éviter que Telegram renvoie le message en boucle
  }
}
