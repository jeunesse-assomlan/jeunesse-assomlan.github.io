/* Portail des institutions ivoiriennes (30/12/2026). Une seule liste pour tout le site : page institutions.html, accueil, menu de la plateforme.
   Adresses vérifiées le 30/12/2026. Pour changer une adresse, la modifier ici seulement.
   CEI absente : sa dissolution a été votée par l'Assemblée nationale le 17/12/2026. */
(function(){
"use strict";
var MIN = { n:"Ministère de la Promotion de la Jeunesse, de l'Insertion professionnelle et du Service civique", u:"https://web.jeunesse.gouv.ci/accueil",
  d:"Le ministère des jeunes : emploi des jeunes, service civique, programmes et actualités.",
  s:[["Agence Emploi Jeunes", "https://agenceemploijeunes.ci/", "Emploi, stage, formation, projet"],
     ["Service civique national (OSCN)", "https://www.oscn.ci/", "Site en refonte : contacts affichés"],
     ["Programme Jeunesse du Gouvernement", "https://pjgouv.ci/", "PJGOUV 2026-2030"],
     ["Fonds d'appui aux associations (FAOJ)", "https://faoj.ci/", "Financer un projet d'association"]] };
var GR = [
  ["Emploi, concours et entreprise", [
    ["Ministère de la Fonction publique", "https://www.fonctionpublique.gouv.ci/", "Concours administratifs."],
    ["CEPICI", "https://cepici.ci/", "Créer son entreprise au guichet unique."],
    ["CNPS", "https://www.cnps.ci/", "Prévoyance sociale, travailleurs indépendants."]]],
  ["École et formation", [
    ["Ministère de l'Éducation nationale", "https://www.education.gouv.ci/", "École primaire et secondaire."],
    ["Examens et concours (DECO)", "https://www.men-deco.org/", "CEPE, BEPC, BAC : inscriptions et résultats."],
    ["Ministère de l'Enseignement supérieur", "https://www.enseignement.gouv.ci/", "Universités, BTS, orientation des bacheliers."],
    ["Enseignement technique et Formation professionnelle", "https://formation-professionnelle.gouv.ci/", "Apprendre un métier : CAP, BT, CQM."]]],
  ["Papiers, démarches et santé", [
    ["Service public", "https://www.servicepublic.gouv.ci/", "Toutes les démarches administratives expliquées."],
    ["ONECI", "https://www.oneci.ci/", "Carte nationale d'identité et état civil."],
    ["Couverture maladie universelle (CMU)", "https://servicepublic.gouv.ci/accueil/detaildemarcheparticulier/1/190/14", "S'inscrire à la CMU : la démarche officielle."],
    ["Ministère de la Santé", "https://sante.gouv.ci/accueil", "Santé, hygiène publique et CMU."]]],
  ["Grandes institutions de l'État", [
    ["Présidence de la République", "https://www.presidence.ci/", "Actualités du chef de l'État."],
    ["Primature", "https://www.primature.ci/", "Cabinet du Premier ministre."],
    ["Gouvernement", "https://www.gouv.ci/", "Portail officiel du gouvernement."],
    ["Assemblée nationale", "https://www.assnat.ci/", "Les députés et les lois."],
    ["Sénat", "https://www.senat.ci/", "Les sénateurs et les lois."],
    ["Conseil constitutionnel", "https://www.conseil-constitutionnel.ci/", "Respect de la Constitution."],
    ["Conseil économique, social, environnemental et culturel", "https://lecesec.gouv.ci/accueil", "Avis et études pour l'État."],
    ["Médiateur de la République", "http://www.mediateur-republique.ci/", "Aide en cas de litige avec l'administration."],
    ["Haute Autorité pour la bonne gouvernance", "https://www.habg.ci/", "Lutte contre la corruption."]]]];
var h = function(s){ return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); };
var hote = function(u){ return u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""); };
var X = ' target="_blank" rel="noopener noreferrer"', FL = '<span class="ins-f" aria-hidden="true">↗</span><span class="ins-sr"> (nouvel onglet)</span>';
var carte = function(c){ return '<a class="ins-c" href="' + h(c[1]) + '"' + X + '><b>' + h(c[0]) + FL + '</b><span>' + h(c[2]) + '</span><small>' + h(hote(c[1])) + '</small></a>'; };
function une(){ return '<div class="ins-une"><span class="ins-k">Le ministère des jeunes</span><h3>' + h(MIN.n) + '</h3><p>' + h(MIN.d) + '</p><a class="ins-b" href="' + h(MIN.u) + '"' + X + '>Aller sur le site du ministère ' + FL + '</a><div class="ins-g">' + MIN.s.map(function(c){ return carte([c[0], c[1], c[2]]); }).join("") + '</div></div>'; }
function tout(){ return '<div class="ins">' + une() + GR.map(function(g){ return '<section><h3 class="ins-t">' + h(g[0]) + '</h3><div class="ins-g">' + g[1].map(carte).join("") + '</div></section>'; }).join("") +
  '<p class="ins-n">Ces sites appartiennent à l\'État ivoirien, pas à la jeunesse d\'Assomlan. Ils s\'ouvrent dans un nouvel onglet. Ne donnez jamais votre code du bureau ni votre mot de passe de la jeunesse sur un autre site.</p></div>'; }
/* Version courte : le ministère et l'accès au portail complet. */
function court(lien){ return '<div class="ins">' + une() + '<p class="ins-p">' + lien + '</p></div>'; }
function panneau(bouton){ return '<div class="panel ins"><h3>Portail des institutions</h3><p class="ins-pp">Les sites officiels de l\'État : emploi, concours, école, papiers.</p><div class="ins-ac"><a class="ins-b" href="' + h(MIN.u) + '"' + X + '>Ministère de la Jeunesse ' + FL + '</a>' + bouton + '</div></div>'; }
var st = document.createElement("style");
st.textContent = '.ins{display:grid;gap:22px;text-align:left}.ins.panel{gap:8px}.ins h3{margin:0}.ins-pp{margin:0;text-align:left}.ins-ac{display:flex;gap:8px;flex-wrap:wrap}.ins-ac .btn{min-height:44px}' +
'.ins-une{background:linear-gradient(135deg,#0F2B45,#0D5C63);color:#fff;border-radius:8px;border-top:4px solid #E6A04A;padding:20px}.ins-une h3{color:#fff;font:700 clamp(19px,4.6vw,25px)/1.25 Roboto,system-ui,sans-serif;margin:6px 0}.ins-une p{color:#DCE9EC;margin:0 0 14px;text-align:left}.ins-une .ins-g{margin-top:16px}' +
'.ins-k{color:#F2C58A;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}' +
'.ins-b{display:inline-flex;align-items:center;min-height:44px;padding:8px 18px;border-radius:4px;background:#E6A04A;color:#1B1206;font-weight:700;text-decoration:none}' +
'.ins-t{font:700 19px/1.3 Roboto,system-ui,sans-serif;border-left:5px solid #E6A04A;padding-left:10px;margin:0 0 12px!important}' +
'.ins-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:10px}' +
'.ins-c{display:flex;flex-direction:column;gap:3px;min-height:44px;padding:12px 14px;border:1px solid var(--line,#D3DEDD);border-radius:6px;background:var(--surface,var(--card,#fff));color:var(--fg,#13252B);text-decoration:none}.ins-c:hover{border-color:#E6A04A}.ins-c:focus-visible,.ins-b:focus-visible{outline:3px solid #E6A04A;outline-offset:2px}.ins-c b{line-height:1.3}.ins-c span{font-size:15px}.ins-c small{margin-top:auto;font-size:13px;color:var(--muted,var(--mut,#5A6B70));overflow-wrap:anywhere}' +
'.ins-c .ins-f,.ins-b .ins-f{margin-left:6px;font-size:.85em}.ins-c b .ins-sr,.ins-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
'.ins-n{font-size:14px;color:var(--muted,var(--mut,#5A6B70));margin:0;text-align:left}.ins-p{margin:0;text-align:center;font-weight:700}.ins-p a{color:var(--lagune,#0D5C63)}';
document.head.appendChild(st);
window.Institutions = { tout:tout, court:court, panneau:panneau };
})();
