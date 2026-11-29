# Consignes pour Claude Code — plateforme d'agents

## La personne avec qui tu travailles

- Elle **ne sait pas coder**. Avant chaque étape, explique ce que tu vas faire **en une phrase simple**, sans jargon.
- Après chaque changement visible, **montre le résultat dans l'aperçu** (ouvre `index.html`) et dis où regarder.
- Quand quelque chose marche, **propose un commit** avec un message clair en français
  (exemple : « Agents : ajoute l'agent tri-factures »). Ne pousse pas sans son accord.
- **Ne mets jamais de clé dans le code**, ni dans un fichier suivi par Git, ni dans la conversation.
  Les clés vont dans les variables d'environnement de Vercel. Si elle colle une clé dans le chat,
  dis-lui de la révoquer et de la remettre directement dans Vercel.
- Tout en **français** : l'interface, tes explications, les commentaires du code.
- Une chose à la fois. Si une demande est grosse, découpe-la et demande quoi faire d'abord.

## Deux sortes d'agents

- **Tes sous-agents** (`.claude/agents/` : `concepteur-agent`, `evaluateur`, `testeur`) aident à **construire**.
- **Les agents de la plateforme** (`agents/*.md`) font **le travail**, en ligne, via l'API Claude.
  Quand la personne dit « crée un agent », elle parle presque toujours d'un agent de la plateforme :
  utilise le sous-agent `concepteur-agent`.

## Le projet

HTML + CSS + JavaScript simples, **sans framework, sans `npm install`**. Fonctions Vercel en Node 20.

| Fichier | Rôle |
|---|---|
| `agents/*.md` | Un agent par fichier : en-tête `---` (nom, role, entree, exemple), puis Rôle, Instructions, Entrées, Format de sortie, et `## Exemple de réponse (démo)` |
| `scripts/construire-agents.mjs` | Génère `agents/agents.js` (pour la page) et `lib/agents.js` (pour les fonctions) |
| `agents/agents.js`, `lib/agents.js` | **Fichiers générés** : ne jamais les modifier à la main |
| `lib/executer.js` | Appel à l'API Claude, mode démo, tarifs et calcul du coût |
| `api/run.js` | `POST /api/run { agent, entree }` → `{ sortie, demo, usage, cout_usd, cout_estime }` ; `GET` liste les agents |
| `api/telegram.js` | Webhook Telegram facultatif (inactif sans `TELEGRAM_BOT_TOKEN`) |
| `index.html`, `app.js`, `styles.css` | Tableau de bord : vues Agents, Équipe, Historique (localStorage `atlas.agents.historique.v1`) |

### Comment un agent est lancé

1. Le texte de `agents/<id>.md` jusqu'à `## Exemple de réponse` devient le **prompt système**.
2. L'entrée de la personne devient le message utilisateur.
3. Sans `ANTHROPIC_API_KEY` : la section « Exemple de réponse » est renvoyée avec `demo: true` et un coût estimé.
4. Mode Équipe (dans `app.js`) : la sortie de l'agent 1 devient l'entrée de l'agent 2.

## Commandes

- **Après toute modification de `agents/*.md`** : `node scripts/construire-agents.mjs` (sinon rien ne change, ni dans la page ni en ligne).
- Tester les fonctions sans clé : `node tests/tester-api.mjs`
- Lancer un agent en ligne de commande : `node tests/lancer-agent.mjs <id> "texte"`
- Tester l'interface (si Playwright est disponible) : `node tests/tester-interface.mjs`
- Mettre en ligne : relier le dépôt à Vercel, aucune configuration.

## Règles

- **Appels à Claude** : uniquement dans `lib/executer.js`, avec `fetch('https://api.anthropic.com/v1/messages')`,
  en-têtes `x-api-key: process.env.ANTHROPIC_API_KEY`, `anthropic-version: 2023-06-01`, modèle
  `process.env.CLAUDE_MODEL || 'claude-sonnet-5-5'`. Vérifier `res.ok`. Erreurs en `{ error: { type, message } }` avec un code 4xx/5xx.
- **Code partagé** : dans `lib/`, jamais dans `api/` (chaque fichier de `api/` devient une adresse publique).
- **Coût** : les tarifs sont dans `TARIFS` (`lib/executer.js`), avec leur date. Si on change de modèle, ajoute
  son tarif après l'avoir vérifié sur la page des prix d'Anthropic, avec la date.
- **Autre API** (Telegram, Google, Sage…) : lis d'abord sa documentation officielle, puis note en commentaire
  ce qui a été vérifié et la date.
- **Agents** : exemples fictifs uniquement (Atlas Distribution est inventée). Un agent ne doit jamais inventer
  de chiffre, de prix ou de promesse : chaque fichier d'agent le dit dans ses instructions.
- **Texte affiché** : toujours passer par `echapper()` avant de l'insérer dans le HTML.
- **Design** : sobre, palette chaude (vert, ocre, sable), Bricolage Grotesque + IBM Plex Sans.
  Pas de dégradé violet-bleu, pas d'émojis en icônes. Vérifier à 375 px.
