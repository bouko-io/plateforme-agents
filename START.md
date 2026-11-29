# Les demandes à coller dans Claude Code

Collez-les une par une, dans l'ordre. Attendez que Claude ait fini et regardez le résultat avant de passer à la suivante.

---

## 1. Voir le bureau des agents

```
Ouvre index.html dans l'aperçu. Explique-moi en 5 phrases simples ce que fait chaque agent et où sont
écrites ses instructions. Lance l'agent « Réponse clients » avec son exemple, puis lance l'équipe
« Veille concurrents → Prospection » et montre-moi le résultat et le coût affiché.
```

**C'est fait quand** vous voyez la réponse de l'agent, la ligne de coût (jetons et dollars, « estimation » en démonstration) et deux étapes dans l'onglet Équipe.

---

## 2. Modifier un agent (votre principal levier)

```
Ouvre agents/reponse-clients.md et adapte-le à mon entreprise : [NOM], nous vendons [QUOI] à [QUI].
Nos règles pour répondre aux clients : [VOS RÈGLES]. Change aussi l'exemple et la réponse d'exemple
(fictifs). Puis relance node scripts/construire-agents.mjs et montre-moi l'agent dans l'aperçu.
```

**C'est fait quand** l'agent affiche votre exemple et que « Voir les instructions » montre vos règles.

---

## 3. Créer un nouvel agent pour votre métier

```
Utilise le sous-agent concepteur-agent pour créer un agent qui [DÉCRIVEZ LE POSTE OU LA TÂCHE,
par exemple : « trie les demandes de devis reçues et prépare une réponse avec les questions manquantes »].
Ensuite, utilise le sous-agent evaluateur sur ce nouvel agent et montre-moi les notes.
```

**C'est fait quand** le nouvel agent apparaît dans la liste, et que l'évaluateur a rendu un tableau de notes avec des corrections proposées.

---

## 4. Mettre en ligne avec la vraie IA

```
Je veux mettre la plateforme en ligne sur Vercel avec Claude activé. Guide-moi étape par étape, une
à la fois : relier le dépôt GitHub à Vercel, ajouter ANTHROPIC_API_KEY et APP_ACCESS_CODE dans les
variables d'environnement de Vercel (je les tape moi-même, ne me demande jamais la clé ici), puis
vérifier que le badge en haut à droite affiche « Claude activé ».
```

**C'est fait quand** l'adresse Vercel affiche « Claude activé », demande le code d'accès au premier lancement, et que le coût affiché n'est plus une estimation.

---

## 5. Vérifier que tout marche

```
Utilise le sous-agent testeur sur la plateforme, puis corrige ce qu'il trouve, une chose à la fois,
en me montrant chaque correction dans l'aperçu.
```

**C'est fait quand** le rapport du testeur ne contient plus de bouton qui « ne fait rien » ni d'erreur dans la console.

---

## 6. Facultatif : parler aux agents depuis Telegram

```
Je veux utiliser mes agents depuis Telegram. Lis api/telegram.js et guide-moi, une étape à la fois :
créer un bot avec @BotFather, ajouter sur Vercel TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET
(propose-moi une valeur sans caractères spéciaux) et TELEGRAM_CHATS_AUTORISES, redéployer, ouvrir
https://[MON-PROJET].vercel.app/api/telegram?installer=1, puis écrire /agents au bot.
Rappelle-moi les limites d'envoi de Telegram.
```

**C'est fait quand** le bot répond à `/agents` avec la liste, et à `/reponse-clients` suivi d'un message avec la réponse de l'agent.
