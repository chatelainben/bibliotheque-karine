/* Bibliothèque de Karine — v7
 * Nouveautés v7 :
 *  - clés de colonnes normalisées (Thème → theme, Date ajout → date_ajout)
 *  → répare le filtre "Tous les thèmes" et les badges de thème
 *  - suggestions sous la barre de recherche (titres de la base)
 *  - autocomplétion des champs du formulaire (auteur, éditeur, thème, emplacement, titre)
 */

const VERSION = "v7.3";

/* ============ Leçon v7-a : normaliser les clés ============ */
/* "Thème" (accent) et "Date ajout" (espace) ne collent pas avec l.theme / l.date.
 * On transforme toute clé en minuscules sans accents ni espaces. */
function cleNormalisee(enTete) {
  return String(enTete)
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // enlève les accents
    .replace(/[^a-z0-9]+/g, "_")                     // espaces → _
    .replace(/^_+|_+$/g, "");
}
/* Maintenant "Thème" → "theme" et "Date ajout" → "date_ajout" */

/* ============ Leçon v7.1 : lire la config dans les deux formats ============ */
/* config.js definit soit des constantes simples (CSV_URL, SCRIPT_URL),
 * soit un objet CONFIG. On accepte les deux pour ne plus jamais planter ici. */
const URL_CSV = (typeof CONFIG !== "undefined" && CONFIG.CSV_URL)
  ? CONFIG.CSV_URL
  : (typeof CSV_URL !== "undefined" ? CSV_URL : "");
const URL_SCRIPT = (typeof CONFIG !== "undefined" && CONFIG.SCRIPT_URL)
  ? CONFIG.SCRIPT_URL
  : (typeof SCRIPT_URL !== "undefined" ? SCRIPT_URL : "");

function normaliser(t) {
  return String(t || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* Un ISBN réduit à ses chiffres (ignore tirets et espaces) */
function isbnChiffres(isbn) {
  return String(isbn || "").replace(/\D/g, "");
}

/* ============ État global ============ */
let livres = [];        // la bibliothèque complète
let dernierScan = "";  // dernier ISBN scanné

/* ============ Chargement des livres ============ */
async function chargerLivres() {
  const rep = await fetch(URL_CSV, { cache: "no-store" });
  const texte = await rep.text();
  livres = parserCSV(texte);
  document.getElementById("compteur").textContent =
    livres.length + " livres dans la base";
  remplirFiltres();
  afficher();
}

/* ============ Leçon v7-b : parserCSV avec clés normalisées ============ */
function parserCSV(texte) {
  const lignes = texte.replace(/\r/g, "").split("\n").filter(l => l.trim() !== "");
  if (lignes.length === 0) return [];
  const separateur = lignes[0].includes(";") ? ";" : ",";

  /* Un champ peut contenir le séparateur s'il est entouré de guillemets :
   * "Le roi, la poule..." est UNE cellule, pas deux. On lit caractère
   * par caractère en mémorisant si on est "dans les guillemets". */
  function extraireCellules(ligne) {
    const cellules = [];
    let enCours = "";
    let dansGuillemets = false;
    for (let i = 0; i < ligne.length; i++) {
      const c = ligne[i];
      if (dansGuillemets) {
        if (c === '"') {
          if (ligne[i + 1] === '"') { enCours += '"'; i++; } /* "" = un " littéral */
          else dansGuillemets = false;
        } else enCours += c;
      } else {
        if (c === '"') dansGuillemets = true;
        else if (c === separateur) { cellules.push(enCours); enCours = ""; }
        else enCours += c;
      }
    }
    cellules.push(enCours);
    return cellules;
  }

  const enTetes = extraireCellules(lignes[0]).map(cleNormalisee);
  const resultat = [];
  for (let i = 1; i < lignes.length; i++) {
    const cellules = extraireCellules(lignes[i]);
    const livre = {};
    enTetes.forEach((cle, j) => { livre[cle] = (cellules[j] || "").trim(); });
    resultat.push(livre);
  }
  return resultat;
}

/* ============ Affichage de la liste ============ */
function afficher() {
  const q = normaliser(document.getElementById("recherche").value);
  const fTheme = document.getElementById("filtre-theme").value;
  const fNiveau = document.getElementById("filtre-niveau").value;
  const liste = document.getElementById("liste");
  const ul = [];

  for (const l of livres) {
    if (fTheme && (l.theme || "") !== fTheme) continue;
    if (fNiveau && (l.niveau || "") !== fNiveau) continue;
    if (q) {
      const champ = normaliser(l.titre + " " + l.auteur + " " + l.editeur + " " + l.isbn);
      if (!champ.includes(q)) continue;
    }
    ul.push(
      '<li class="livre">' +
        "<h2>" + (l.titre || "(sans titre)") + "</h2>" +
        '<p class="auteur">' + (l.auteur || "Auteur inconnu") +
          (l.editeur ? " — " + l.editeur : "") + "</p>" +
        '<div class="meta">' +
          (l.niveau ? "<span>" + l.niveau + "</span>" : "") +
          (l.theme ? "<span>" + l.theme + "</span>" : "") +
          (l.emplacement ? "<span>📍 " + l.emplacement + "</span>" : "") +
        "</div>" +
      "</li>"
    );
  }

  liste.innerHTML = ul.join("");
  document.getElementById("vide").hidden = ul.length !== 0;
}

/* ============ Filtres + listes d'autocomplétion ============ */
function remplirFiltres() {
  const themes = new Set();
  const niveaux = new Set();
  const auteurs = new Set();
  const editeurs = new Set();
  const emplacements = new Set();
  const titres = new Set();

  for (const l of livres) {
    if (l.theme) themes.add(l.theme);
    if (l.niveau) niveaux.add(l.niveau);
    if (l.auteur) l.auteur.split(/[,\/&]/).forEach(a => { const t = a.trim(); if (t) auteurs.add(t); });
    if (l.editeur) editeurs.add(l.editeur);
    if (l.emplacement) emplacements.add(l.emplacement);
    if (l.titre) titres.add(l.titre);
  }

  const trier = s => Array.from(s).sort((a, b) => a.localeCompare(b, "fr"));

  const fTheme = document.getElementById("filtre-theme");
  const fNiveau = document.getElementById("filtre-niveau");
  const themeCourant = fTheme.value, niveauCourant = fNiveau.value;
  fTheme.innerHTML = '<option value="">Tous les thèmes</option>' +
    trier(themes).map(t => "<option>" + t + "</option>").join("");
  fNiveau.innerHTML = '<option value="">Tous les niveaux</option>' +
    trier(niveaux).map(n => "<option>" + n + "</option>").join("");
  fTheme.value = themeCourant; fNiveau.value = niveauCourant;

  /* Les <datalist> du formulaire de saisie */
  remplirDatalist("liste-titres", trier(titres));
  remplirDatalist("liste-auteurs", trier(auteurs));
  remplirDatalist("liste-editeurs", trier(editeurs));
  remplirDatalist("liste-themes", trier(themes));
  remplirDatalist("liste-emplacements", trier(emplacements));
}

function remplirDatalist(id, valeurs) {
  const dl = document.getElementById(id);
  if (!dl) return;
  dl.innerHTML = valeurs.map(v => "<option value=\"" + v.replace(/"/g, "&quot;") + "\">").join("");
}

/* ============ Leçon v7-c : suggestions sous la recherche ============ */
/* Pendant la frappe, on propose les titres de la base qui contiennent le texte saisi.
 * Cliquer une suggestion remplit la barre et affiche le livre. */
function majSuggestions() {
  const boite = document.getElementById("suggestions");
  const q = normaliser(document.getElementById("recherche").value);

  if (q.length < 2) { boite.classList.add("invisible"); return; }

  const trouves = [];
  for (const l of livres) {
    if (trouves.length >= 8) break;
    if (normaliser(l.titre).includes(q)) trouves.push(l);
  }
  /* Si on tape un nom d'auteur, on propose aussi ses livres */
  if (trouves.length < 8) {
    for (const l of livres) {
      if (trouves.length >= 8) break;
      if (!normaliser(l.titre).includes(q) && normaliser(l.auteur).includes(q)) trouves.push(l);
    }
  }

  if (trouves.length === 0) { boite.classList.add("invisible"); return; }

  boite.innerHTML = trouves.map(function (l) {
    return '<li data-titre="' + l.titre.replace(/"/g, "&quot;") + '">' +
      '<span class="badge">possédé ✓</span>' +
      '<span class="titre">' + l.titre + "</span>" +
      '<span class="sous">' + (l.auteur || "Auteur inconnu") +
        (l.theme ? " — " + l.theme : "") + "</span>" +
    "</li>";
  }).join("");

  /* mousedown se déclenche avant le blur de l'input : le clic est bien capté */
  boite.querySelectorAll("li").forEach(function (li) {
    li.addEventListener("mousedown", function (e) {
      e.preventDefault();
      document.getElementById("recherche").value = li.dataset.titre;
      masquerSuggestions();
      afficher();
    });
  });

  boite.classList.remove("invisible");
}

function masquerSuggestions() {
  document.getElementById("suggestions").classList.add("invisible");
}

/* ============ Modale d'ajout ============ */
function ouvrirAjout() {
  document.getElementById("modale").classList.remove("invisible");
  afficherVue("scan");
}

function fermerAjout() {
  arreterScan();
  document.getElementById("modale").classList.add("invisible");
}

function afficherVue(vue) {
  ["scan", "verdict", "formulaire"].forEach(function (v) {
    document.getElementById("vue-" + v).classList.toggle("invisible", v !== vue);
  });
  if (vue !== "scan") arreterScan();
}

/* ============ Scan et saisie ISBN ============ */
let scannerActif = null;

function demarrerScanManuel() {
  document.getElementById("etat-scan").textContent = "Mise en route de la caméra…";
  document.getElementById("btn-demarrer-scan").classList.add("invisible");
  document.getElementById("btn-stop-scan").classList.remove("invisible");
  try {
    scannerActif = new Html5Qrcode("lecteur");
    scannerActif.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 150 } },
      function (texteDecode) { arreterScan(); traiterISBN(texteDecode); }
    ).then(function () {
      document.getElementById("etat-scan").textContent = "Vise le code-barres au dos du livre.";
    }).catch(function (err) {
      document.getElementById("etat-scan").textContent = "Caméra impossible : " + err;
      document.getElementById("btn-demarrer-scan").classList.remove("invisible");
      document.getElementById("btn-stop-scan").classList.add("invisible");
    });
  } catch (e) {
    document.getElementById("etat-scan").textContent = "Erreur : " + e.message;
  }
}

function arreterScan() {
  document.getElementById("btn-demarrer-scan").classList.remove("invisible");
  document.getElementById("btn-stop-scan").classList.add("invisible");
  if (scannerActif) {
    scannerActif.stop().catch(function () {});
    scannerActif = null;
  }
}

function chercherISBNManuel() {
  const saisie = isbnChiffres(document.getElementById("isbn-manuel").value);
  if (saisie.length < 10) {
    document.getElementById("etat-scan").textContent = "ISBN trop court, recommence.";
    return;
  }
  traiterISBN(saisie);
}

/* ============ Vérification "déjà possédé" en direct ============ */
async function rafraichirEnDirect() {
  try {
    const rep = await fetch(URL_SCRIPT + "?t=" + Date.now(), { cache: "no-store" });
    const donnees = await rep.json();
    if (donnees && Array.isArray(donnees.livres)) {
      /* Le serveur renvoie aussi des clés accentuées : on renormalise */
      livres = donnees.livres.map(function (l) {
        const propre = {};
        Object.keys(l).forEach(function (cle) { propre[cleNormalisee(cle)] = l[cle]; });
        return propre;
      });
      document.getElementById("compteur").textContent =
        livres.length + " livres dans la base";
      remplirFiltres();
    }
  } catch (e) { /* pas grave : on garde la copie CSV */ }
}

/* ============ Le cascade ISBN : BnF → Google Books → Open Library ============ */
async function traiterISBN(isbnBrut) {
  const isbn = isbnChiffres(isbnBrut);
  dernierScan = isbn;
  document.getElementById("isbn-manuel").value = "";
  afficherVue("verdict");
  const verdict = document.getElementById("verdict");
  verdict.className = "";
  verdict.innerHTML = "Recherche en cours…";

  await rafraichirEnDirect(); /* données à jour avant de conclure */

  /* 1) Déjà dans la base ? */
  const possede = livres.find(function (l) { return isbnChiffres(l.isbn) === isbn; });
  if (possede) {
    verdict.className = "possede";
    verdict.innerHTML = "✅ <b>Déjà dans la base !</b><br>" +
      possede.titre + (possede.auteur ? " — " + possede.auteur : "") +
      (possede.emplacement ? "<br>📍 " + possede.emplacement : "");
    return;
  }

  /* 2) Chercher les infos du livre */
  let infos = null;
  infos = infos || await chercherBnF(isbn);
  infos = infos || await chercherGoogleBooks(isbn);
  infos = infos || await chercherOpenLibrary(isbn);

  verdict.className = "nouveau";
  if (infos) {
    verdict.innerHTML = "📖 Nouveau livre reconnu :<br><b>" + infos.titre + "</b>" +
      (infos.auteur ? "<br>" + infos.auteur : "") +
      (infos.editeur ? "<br>" + infos.editeur : "");
    preRemplirFormulaire(infos);
    afficherVue("formulaire");
    document.getElementById("f-titre").focus();
  } else {
    verdict.innerHTML = "❓ Non répertorié. Remplis la fiche à la main.";
    preRemplirFormulaire({ isbn: isbn });
    afficherVue("formulaire");
    document.getElementById("f-titre").focus();
  }
}

/* BnF via notre Apps Script (le navigateur ne peut pas interroger la BnF directement) */
async function chercherBnF(isbn) {
  try {
    const rep = await fetch(URL_SCRIPT + "?action=isbn&isbn=" + encodeURIComponent(isbn));
    const d = await rep.json();
    if (d && d.trouve && d.titre) {
      return { titre: d.titre, auteur: d.auteur || "", editeur: d.editeur || "", isbn: isbn };
    }
  } catch (e) {}
  return null;
}

async function chercherGoogleBooks(isbn) {
  try {
    const rep = await fetch("https://www.googleapis.com/books/v1/volumes?q=isbn:" + isbn + "&country=FR");
    const d = await rep.json();
    if (d.totalItems && d.items && d.items.length > 0) {
      const v = d.items[0].volumeInfo;
      return {
        titre: (v.title || "") + (v.subtitle ? " — " + v.subtitle : ""),
        auteur: (v.authors || []).join(", "),
        editeur: v.publisher || "",
        isbn: isbn
      };
    }
  } catch (e) {}
  return null;
}

async function chercherOpenLibrary(isbn) {
  try {
    const rep = await fetch("https://openlibrary.org/api/books?bibkeys=ISBN:" + isbn +
      "&format=json&jscmd=data");
    const d = await rep.json();
    const c = d["ISBN:" + isbn];
    if (c) {
      return {
        titre: c.title || "",
        auteur: (c.authors || []).map(function (a) { return a.name; }).join(", "),
        editeur: (c.publishers || []).map(function (p) { return p.name; }).join(", "),
        isbn: isbn
      };
    }
  } catch (e) {}
  return null;
}

function preRemplirFormulaire(infos) {
  document.getElementById("f-titre").value = infos.titre || "";
  document.getElementById("f-auteur").value = infos.auteur || "";
  document.getElementById("f-editeur").value = infos.editeur || "";
  document.getElementById("f-isbn").value = infos.isbn || dernierScan || "";
  document.getElementById("f-theme").value = "";
  document.getElementById("f-emplacement").value = "";
}

/* ============ Enregistrement (avec garde-fou anti-doublon) ============ */
async function enregistrerLivre() {
  const err = document.getElementById("erreur-ajout");
  err.classList.add("invisible");

  const titre = document.getElementById("f-titre").value.trim();
  const isbnSaisi = isbnChiffres(document.getElementById("f-isbn").value);
  if (!titre) {
    err.textContent = "Le titre est obligatoire.";
    err.classList.remove("invisible");
    return;
  }

  /* Garde-fou : ISBN déjà présent ? */
  if (isbnSaisi) {
    const doublon = livres.find(function (l) {
      return isbnChiffres(l.isbn) === isbnSaisi && l.titre !== titre;
    });
    if (doublon) {
      err.textContent = "Cet ISBN est déjà enregistré pour « " + doublon.titre + " ».";
      err.classList.remove("invisible");
      return;
    }
  }

  /* Le script Apps Script attend du JSON (il fait JSON.parse).
   * On envoyait avant du "formulaire" (titre=X&auteur=Y) : le script plantait
   * et le navigateur affichait "Failed to fetch". Corps en JSON donc. */
  const corps = JSON.stringify({
    titre: titre,
    auteur: document.getElementById("f-auteur").value.trim(),
    editeur: document.getElementById("f-editeur").value.trim(),
    isbn: isbnSaisi,
    niveau: document.getElementById("f-niveau").value,
    theme: document.getElementById("f-theme").value.trim(),
    emplacement: document.getElementById("f-emplacement").value.trim()
  });

  try {
    const rep = await fetch(URL_SCRIPT, { method: "POST", body: corps, redirect: "follow" });
    if (!rep.ok) throw new Error("le serveur a repondu " + rep.status);
    await rafraichirEnDirect();
    afficher();
    fermerAjout();
  } catch (e) {
    err.textContent = "Enregistrement impossible : " + e.message;
    err.classList.remove("invisible");
  }
}

/* ============ Démarrage ============ */
/* Erreurs classiques (code execute tout de suite) */
window.addEventListener("error", function (e) {
  const p = document.getElementById("erreur-globale");
  p.textContent = "Erreur : " + e.message;
  p.classList.remove("invisible");
});
/* Erreurs dans le code async (ex. chargement des livres) : invisibles sinon ! */
window.addEventListener("unhandledrejection", function (e) {
  const p = document.getElementById("erreur-globale");
  p.textContent = "Erreur (async) : " + (e.reason && e.reason.message ? e.reason.message : e.reason);
  p.classList.remove("invisible");
});

function afficherErreurChargement(err) {
  const p = document.getElementById("erreur-globale");
  p.textContent = "Impossible de charger les livres : " + (err && err.message ? err.message : err);
  p.classList.remove("invisible");
  document.getElementById("compteur").textContent = "Échec du chargement";
}

/* (ancien handler remplace) */
window.addEventListener("error", function (e) {
  const p = document.getElementById("erreur-globale");
  p.textContent = "Erreur : " + e.message;
  p.classList.remove("invisible");
});

document.getElementById("version").textContent = VERSION;

document.getElementById("recherche").addEventListener("input", function () {
  afficher();
  majSuggestions();
});
document.getElementById("recherche").addEventListener("blur", function () {
  /* petit délai pour laisser le clic sur une suggestion passer */
  setTimeout(masquerSuggestions, 150);
});
document.getElementById("recherche").addEventListener("keydown", function (e) {
  if (e.key === "Escape") masquerSuggestions();
});
document.getElementById("filtre-theme").addEventListener("change", afficher);
document.getElementById("filtre-niveau").addEventListener("change", afficher);
document.getElementById("modale").addEventListener("click", function (e) {
  if (e.target === this) fermerAjout();
});

chargerLivres().catch(afficherErreurChargement);
