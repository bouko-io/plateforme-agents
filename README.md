# Plateforme d'agents — Atlas Distribution

1. Créez votre dépôt depuis ce kit (« Use this template » sur GitHub), puis ouvrez-le dans Claude Code.
2. Collez la demande n° 1 de `START.md` : Claude ouvre le tableau de bord dans l'aperçu.
3. Choisissez un agent, cliquez « Lancer », puis essayez l'onglet « Équipe » (deux agents à la suite).
4. Ouvrez `agents/reponse-clients.md` : c'est le texte que l'agent suit. Changez-le, c'est votre principal levier.
5. Suivez les demandes 2 à 6 de `START.md` pour créer vos agents et les mettre en ligne.

## Ce qu'il y a dans le dossier

| Fichier | À quoi il sert |
|---|---|
| `agents/*.md` | **Les 4 agents** : rôle, instructions, entrées, format de sortie, exemple de réponse. Du texte, modifiable |
| `index.html`, `app.js`, `styles.css` | Le tableau de bord : agents, lancement, équipe, historique, coût par lancement |
| `api/run.js` | La fonction en ligne qui lance un agent avec Claude. Sans clé : mode démonstration |
| `api/telegram.js` | Facultatif : parler aux agents depuis Telegram |
| `lib/executer.js` | L'appel à Claude et le calcul du coût, partagés par les deux fonctions |
| `scripts/construire-agents.mjs` | Recopie `agents/*.md` dans `agents/agents.js` et `lib/agents.js` (à relancer après chaque modification) |
| `.claude/agents/` | Trois sous-agents de Claude Code : `concepteur-agent`, `evaluateur`, `testeur` |
| `tests/` | Vérifications automatiques (fonctions en mode démo, interface) |

## Deux sortes d'agents : ne pas les confondre

- **Les sous-agents de Claude Code** (`.claude/agents/`) vous aident à **construire** la plateforme :
  ils écrivent un nouvel agent, l'évaluent, testent les boutons. Ils travaillent dans Claude Code, avec vous,
  sur les fichiers du projet.
- **Les agents de la plateforme** (`agents/*.md`) font **le travail** de l'entreprise : répondre aux clients,
  faire la veille, le rapport, la prospection. Ils tournent en ligne, via l'API Claude, quand quelqu'un
  clique « Lancer » (ou écrit au bot Telegram). Chaque lancement est facturé sur la clé API.

Atlas Distribution, ses clients et ses concurrents sont inventés pour la formation.
