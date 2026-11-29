/* Atlas Distribution — le bureau des agents.
   Les agents viennent de agents/agents.js (généré depuis agents/*.md).
   Lancer un agent = POST api/run. Si la fonction n'est pas joignable (fichier ouvert directement,
   aperçu sans serveur), on affiche la réponse d'exemple de l'agent, marquée « démonstration ». */
(function () {
  "use strict";

  const AGENTS = window.AGENTS || [];
  const CLE_HISTORIQUE = "atlas.agents.historique.v1";
  const MAX_HISTORIQUE = 50;
  // Mêmes tarifs que lib/executer.js (dollars par million de jetons), pour l'estimation hors ligne.
  const TARIFS = { "claude-sonnet-5-5": { entree: 2, sortie: 10 } };

  const $ = (s) => document.querySelector(s);
  const echapper = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initiales = (nom) => nom.split(/\s+/).map((m) => m[0]).join("").slice(0, 2).toUpperCase();
  const heure = (ts) => new Date(ts).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const agentPar = (id) => AGENTS.find((a) => a.id === id);

  function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); }

  /* ---------- Historique (localStorage) ---------- */
  function lireHistorique() { try { return JSON.parse(localStorage.getItem(CLE_HISTORIQUE)) || []; } catch (e) { return []; } }
  let historique = lireHistorique();
  function sauverHistorique() { try { localStorage.setItem(CLE_HISTORIQUE, JSON.stringify(historique.slice(0, MAX_HISTORIQUE))); } catch (e) {} }
  function ajouterHistorique(entree) { historique.unshift(entree); historique = historique.slice(0, MAX_HISTORIQUE); sauverHistorique(); afficherTotaux(); afficherHistorique(); }

  /* ---------- Coût ---------- */
  function formatCout(r) {
    if (!r || !r.usage) return "";
    const jetons = `${(r.usage.input_tokens || 0).toLocaleString("fr-FR")} jetons lus · ${(r.usage.output_tokens || 0).toLocaleString("fr-FR")} écrits`;
    if (r.cout_usd == null) return jetons + " · coût inconnu pour ce modèle";
    const cout = r.cout_usd < 0.01 ? "moins de 0,01 $" : r.cout_usd.toLocaleString("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 3 });
    return `${jetons} · ${r.cout_estime && r.cout_usd >= 0.01 ? "≈ " : ""}${cout}${r.cout_estime ? " (estimation)" : ""}`;
  }
  function afficherTotaux() {
    const reels = historique.filter((h) => !h.demo && typeof h.cout_usd === "number");
    const total = reels.reduce((s, h) => s + h.cout_usd, 0);
    $("#totaux").innerHTML = `
      <div><dt>Lancements</dt><dd>${historique.length}</dd></div>
      <div><dt>Coût réel cumulé</dt><dd>${total.toLocaleString("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 2 })}</dd></div>`;
    $("#n-historique").textContent = historique.length ? `(${historique.length})` : "";
  }

  /* ---------- Markdown simple (titres, gras, listes, tableaux) ---------- */
  function markdown(src) {
    const lignes = echapper(src).split("\n");
    const enLigne = (t) => t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
    let html = "", i = 0;
    while (i < lignes.length) {
      const l = lignes[i];
      if (/^\s*\|.*\|\s*$/.test(l)) { // tableau
        const rangs = [];
        while (i < lignes.length && /^\s*\|.*\|\s*$/.test(lignes[i])) { rangs.push(lignes[i]); i++; }
        const cellules = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => enLigne(c.trim()));
        const corps = rangs.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
        html += "<table><thead><tr>" + cellules(corps[0]).map((c) => `<th>${c}</th>`).join("") + "</tr></thead><tbody>" +
          corps.slice(1).map((r) => "<tr>" + cellules(r).map((c) => `<td>${c}</td>`).join("") + "</tr>").join("") + "</tbody></table>";
        continue;
      }
      if (/^\s*[-*]\s+/.test(l)) {
        html += "<ul>";
        while (i < lignes.length && /^\s*[-*]\s+/.test(lignes[i])) { html += `<li>${enLigne(lignes[i].replace(/^\s*[-*]\s+/, ""))}</li>`; i++; }
        html += "</ul>"; continue;
      }
      if (/^\s*\d+[.)]\s+/.test(l)) {
        html += "<ol>";
        while (i < lignes.length && /^\s*\d+[.)]\s+/.test(lignes[i])) { html += `<li>${enLigne(lignes[i].replace(/^\s*\d+[.)]\s+/, ""))}</li>`; i++; }
        html += "</ol>"; continue;
      }
      const titre = l.match(/^#{1,4}\s+(.*)$/);
      if (titre) html += `<p><strong>${enLigne(titre[1])}</strong></p>`;
      else if (l.trim()) html += `<p>${enLigne(l)}</p>`;
      i++;
    }
    return html;
  }

  /* ---------- Appel à l'API ---------- */
  let apiAbsente = location.protocol === "file:"; // fichier ouvert directement : pas de serveur
  function demoLocale(agent, entree) {
    const sortie = agent.demo || `Démonstration : l'agent « ${agent.nom} » répondrait ici.`;
    const usage = { input_tokens: Math.ceil((agent.instructions.length + entree.length) / 4), output_tokens: Math.ceil(sortie.length / 4) };
    const t = TARIFS["claude-sonnet-5-5"];
    return { agent: agent.id, sortie, demo: true, local: true, usage, cout_usd: (usage.input_tokens * t.entree + usage.output_tokens * t.sortie) / 1e6, cout_estime: true };
  }

  async function lancer(agent, entree) {
    if (apiAbsente) { await new Promise((r) => setTimeout(r, 600)); return demoLocale(agent, entree); }
    const entetes = { "content-type": "application/json" };
    try { const code = localStorage.getItem("atlas.code"); if (code) entetes["x-code-acces"] = code; } catch (e) {}
    let rep;
    try { rep = await fetch("api/run", { method: "POST", headers: entetes, body: JSON.stringify({ agent: agent.id, entree }) }); }
    catch (e) { apiAbsente = true; return demoLocale(agent, entree); }
    if (!(rep.headers.get("content-type") || "").includes("application/json")) { apiAbsente = true; return demoLocale(agent, entree); }
    const donnees = await rep.json();
    if (rep.status === 401 && donnees.error && donnees.error.type === "code_requis") {
      const saisi = prompt("Code d'accès de l'équipe :");
      if (!saisi) throw new Error("Code d'accès nécessaire.");
      try { localStorage.setItem("atlas.code", saisi); } catch (e) {}
      return lancer(agent, entree);
    }
    if (!rep.ok) throw new Error((donnees.error && donnees.error.message) || "Erreur " + rep.status);
    return donnees;
  }

  function majMode(r) {
    const m = $("#mode");
    if (r.demo) { m.textContent = r.local ? "Démo (sans serveur)" : "Démo (pas de clé)"; m.classList.remove("reel"); }
    else { m.textContent = "Claude activé"; m.classList.add("reel"); }
  }

  /* ---------- Vue Agents ---------- */
  let actif = AGENTS[0] ? AGENTS[0].id : null;
  const statuts = {}; // id → { etat: "en-cours" | "ok" | "erreur", quand }

  function texteStatut(id) {
    const s = statuts[id];
    if (s && s.etat === "en-cours") return '<span class="point en-cours"></span>En cours…';
    if (s && s.etat === "erreur") return '<span class="point erreur"></span>Erreur au dernier lancement';
    const dernier = historique.find((h) => h.etapes.some((e) => e.agent === id));
    return dernier ? `<span class="point ok"></span>Dernier lancement : ${heure(dernier.date)}` : '<span class="point"></span>Prêt';
  }

  function afficherListe() {
    $("#liste-agents").innerHTML = AGENTS.map((a) => `
      <li><button type="button" class="agent ${a.id === actif ? "actif" : ""}" data-id="${a.id}" aria-pressed="${a.id === actif}">
        <span class="initiales">${echapper(initiales(a.nom))}</span>
        <span class="nom">${echapper(a.nom)}</span>
        <span class="statut">${texteStatut(a.id)}</span>
      </button></li>`).join("") || '<li class="vide">Aucun agent. Ajoutez un fichier dans agents/ puis relancez scripts/construire-agents.mjs.</li>';
  }

  function afficherPoste() {
    const a = agentPar(actif); if (!a) { $("#poste").hidden = true; return; }
    $("#p-nom").textContent = a.nom;
    $("#p-role").textContent = a.role;
    $("#p-consigne").textContent = a.entree;
    $("#p-entree").value = a.exemple;
    $("#p-instructions").textContent = `Fichier : ${a.fichier}\n\n${a.instructions}`;
    $("#p-instructions").hidden = true;
    $("#p-voir-instructions").textContent = "Voir les instructions";
    $("#p-sortie").hidden = true;
    $("#p-etat").textContent = ""; $("#p-etat").classList.remove("erreur");
  }

  $("#liste-agents").addEventListener("click", (e) => {
    const b = e.target.closest(".agent"); if (!b) return;
    actif = b.dataset.id; afficherListe(); afficherPoste();
    if (window.innerWidth < 860) $("#poste").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#p-voir-instructions").addEventListener("click", () => {
    const p = $("#p-instructions"); p.hidden = !p.hidden;
    $("#p-voir-instructions").textContent = p.hidden ? "Voir les instructions" : "Masquer les instructions";
  });
  $("#p-exemple").addEventListener("click", () => { $("#p-entree").value = agentPar(actif).exemple; });

  let derniereSortie = "";
  $("#p-lancer").addEventListener("click", async () => {
    const a = agentPar(actif), entree = $("#p-entree").value.trim();
    if (!entree) { toast("Donnez d'abord un texte à l'agent."); return; }
    const bouton = $("#p-lancer"); bouton.disabled = true; bouton.textContent = "L'agent travaille…";
    statuts[a.id] = { etat: "en-cours" }; afficherListe();
    $("#p-etat").textContent = ""; $("#p-etat").classList.remove("erreur");
    try {
      const r = await lancer(a, entree);
      statuts[a.id] = { etat: "ok" };
      derniereSortie = r.sortie;
      $("#p-sortie").hidden = false;
      $("#p-source").textContent = r.demo ? (r.local ? "Réponse d'exemple (démonstration, sans serveur)" : "Réponse d'exemple (démonstration, pas de clé)") : `Réponse de Claude (${r.modele || ""})`;
      $("#p-cout").textContent = formatCout(r);
      $("#p-texte").innerHTML = markdown(r.sortie);
      majMode(r);
      ajouterHistorique({ date: Date.now(), type: "agent", demo: !!r.demo, cout_usd: r.cout_usd, etapes: [{ agent: a.id, entree, sortie: r.sortie, usage: r.usage, cout_usd: r.cout_usd, cout_estime: r.cout_estime }] });
    } catch (err) {
      statuts[a.id] = { etat: "erreur" };
      $("#p-etat").textContent = err.message; $("#p-etat").classList.add("erreur");
    } finally {
      bouton.disabled = false; bouton.textContent = "Lancer"; afficherListe();
    }
  });
  $("#p-copier").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(derniereSortie); toast("Copié"); } catch (e) { toast("Copie impossible ici : sélectionnez le texte à la main."); }
  });
  $("#p-transmettre").addEventListener("click", () => {
    montrerVue("equipe");
    $("#e-agent1").value = actif;
    const autre = AGENTS.find((a) => a.id !== actif);
    if (autre) $("#e-agent2").value = autre.id;
    $("#e-entree").value = $("#p-entree").value;
    toast("Choisissez l'agent qui reçoit le résultat, puis lancez l'équipe.");
  });

  /* ---------- Vue Équipe : agent 1 → agent 2 ---------- */
  function remplirEquipe() {
    const options = AGENTS.map((a) => `<option value="${a.id}">${echapper(a.nom)}</option>`).join("");
    $("#e-agent1").innerHTML = options; $("#e-agent2").innerHTML = options;
    const veille = agentPar("veille-concurrents"), prospection = agentPar("prospection");
    if (veille && prospection) { $("#e-agent1").value = veille.id; $("#e-agent2").value = prospection.id; $("#e-entree").value = veille.exemple; }
    else if (AGENTS[1]) { $("#e-agent2").value = AGENTS[1].id; $("#e-entree").value = AGENTS[0].exemple; }
  }

  function blocEtape(n, agent, r) {
    return `<article class="etape">
      <h3>${n}. ${echapper(agent.nom)}</h3>
      <div class="sortie-tete"><span>${r ? (r.demo ? "Démonstration" : "Claude") : "En attente…"}</span><span class="cout">${r ? formatCout(r) : ""}</span></div>
      <div class="sortie-texte">${r ? markdown(r.sortie) : '<p class="vide">L\'agent travaille…</p>'}</div>
    </article>`;
  }

  $("#e-lancer").addEventListener("click", async () => {
    const a1 = agentPar($("#e-agent1").value), a2 = agentPar($("#e-agent2").value);
    const entree = $("#e-entree").value.trim();
    if (!entree) { toast("Donnez un texte de départ."); return; }
    if (a1.id === a2.id) { toast("Choisissez deux agents différents."); return; }
    const bouton = $("#e-lancer"); bouton.disabled = true;
    $("#e-etat").textContent = ""; $("#e-etat").classList.remove("erreur");
    const etapes = [];
    try {
      $("#e-etapes").innerHTML = blocEtape(1, a1, null);
      const r1 = await lancer(a1, entree);
      etapes.push({ agent: a1.id, entree, sortie: r1.sortie, usage: r1.usage, cout_usd: r1.cout_usd, cout_estime: r1.cout_estime });
      // Le résultat du premier agent devient l'entrée du second, avec une phrase de contexte.
      const entree2 = `Voici le travail de l'agent « ${a1.nom} ». Utilise-le comme point de départ.\n\n${r1.sortie}`;
      $("#e-etapes").innerHTML = blocEtape(1, a1, r1) + blocEtape(2, a2, null);
      const r2 = await lancer(a2, entree2);
      etapes.push({ agent: a2.id, entree: entree2, sortie: r2.sortie, usage: r2.usage, cout_usd: r2.cout_usd, cout_estime: r2.cout_estime });
      $("#e-etapes").innerHTML = blocEtape(1, a1, r1) + blocEtape(2, a2, r2);
      majMode(r2);
      const total = (r1.cout_usd || 0) + (r2.cout_usd || 0);
      $("#e-etat").textContent = `Équipe terminée · ${r1.cout_estime ? "≈ " : ""}${total.toLocaleString("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 3 })} au total`;
      ajouterHistorique({ date: Date.now(), type: "equipe", demo: !!(r1.demo || r2.demo), cout_usd: total, etapes });
    } catch (err) {
      $("#e-etat").textContent = err.message; $("#e-etat").classList.add("erreur");
    } finally { bouton.disabled = false; afficherListe(); }
  });

  /* ---------- Vue Historique ---------- */
  function afficherHistorique() {
    $("#historique").innerHTML = historique.length ? historique.map((h) => {
      const noms = h.etapes.map((e) => (agentPar(e.agent) || { nom: e.agent }).nom).join(" → ");
      const cout = typeof h.cout_usd === "number" ? `${h.demo ? "≈ " : ""}${h.cout_usd.toLocaleString("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 3 })}` : "";
      return `<li><details>
        <summary><strong>${echapper(noms)}</strong><span class="meta">${heure(h.date)} · ${h.type === "equipe" ? "équipe" : "agent seul"} · ${h.demo ? "démonstration" : "Claude"} ${cout ? "· " + cout : ""}</span></summary>
        ${h.etapes.map((e) => `
          <div class="entree">${echapper(e.entree.slice(0, 600))}${e.entree.length > 600 ? "…" : ""}</div>
          <div class="sortie-texte">${markdown(e.sortie)}</div>`).join("")}
      </details></li>`;
    }).join("") : '<li class="vide">Aucun lancement pour l\'instant.</li>';
  }
  $("#h-vider").addEventListener("click", () => {
    if (!historique.length || !confirm("Effacer tout l'historique de ce navigateur ?")) return;
    historique = []; sauverHistorique(); afficherHistorique(); afficherTotaux(); afficherListe();
  });

  /* ---------- Onglets ---------- */
  function montrerVue(nom) {
    document.querySelectorAll(".onglet").forEach((o) => { const a = o.dataset.vue === nom; o.classList.toggle("actif", a); o.setAttribute("aria-selected", String(a)); });
    ["agents", "equipe", "historique"].forEach((v) => { $("#vue-" + v).hidden = v !== nom; });
  }
  document.querySelector(".onglets").addEventListener("click", (e) => { const o = e.target.closest(".onglet"); if (o) montrerVue(o.dataset.vue); });

  /* ---------- Démarrage ---------- */
  // Une fois en ligne (https), on demande à la fonction si la clé Claude est présente.
  if (location.protocol === "https:") {
    fetch("api/run").then((r) => r.ok ? r.json() : null).then((d) => { if (d) majMode({ demo: d.demo }); }).catch(() => {});
  } else {
    $("#mode").textContent = "Démo (aperçu local)";
  }
  afficherTotaux(); afficherListe(); afficherPoste(); remplirEquipe(); afficherHistorique();
})();
