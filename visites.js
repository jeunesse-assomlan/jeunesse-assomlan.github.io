/* Jeunesse d'Assomlan : compteur anonyme des visites (27/12/2026).
   Un appareil (navigateur) compte une seule fois par jour, quelle que soit la page ouverte. Rien d'autre qu'un nombre n'est envoyé :
   ni nom, ni identifiant, ni page vue. Le jour déjà compté est noté sur l'appareil seulement.
   Base : visites/{année-mois}, un champ par jour (visites/2026-12 → j27 : 42). Le jour est celui d'Abidjan (UTC), vérifié par les règles Firestore. */
(function(){
"use strict";
var C = window.FIREBASE_CONFIG, CLE = "assomlanVisite";
if (!C || !C.projectId || !window.fetch || !/^https?:$/.test(location.protocol)) return;
if (navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent)) return;
var enCours = false;
function compter(){
  if (document.hidden || enCours) return;
  var d = new Date(), jour = d.toISOString().slice(0, 10);
  try { if (localStorage.getItem(CLE) === jour) return; localStorage.setItem(CLE, jour); } catch(e) { return; } /* sans mémoire, l'appareil serait compté à chaque page */
  enCours = true;
  var base = "projects/" + C.projectId + "/databases/(default)/documents";
  var annuler = function(){ try { localStorage.removeItem(CLE); } catch(e) {} };
  fetch("https://firestore.googleapis.com/v1/" + base + ":commit?key=" + encodeURIComponent(C.apiKey), { method:"POST", keepalive:true, headers:{ "Content-Type":"application/json" },
    body:JSON.stringify({ writes:[{ transform:{ document:base + "/visites/" + d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1), fieldTransforms:[{ fieldPath:"j" + d.getUTCDate(), increment:{ integerValue:"1" } }] } }] }) })
    .then(function(r){ if (!r.ok) annuler(); }, annuler).then(function(){ enCours = false; });
}
compter();
document.addEventListener("visibilitychange", compter); /* page gardée ouverte d'un jour à l'autre */
})();
