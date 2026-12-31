/* Jeunesse d'Assomlan : espaces d'échange (31/12/2026). Un espace par commission, et « Tous les jeunes ».
   Base : espaces/{id} (écrit par un compte à accès total : type, titre, membres, resp, ouvert ; « dernier » par les participants),
   puis espaces/{id}/msgs, sujets, fichiers (blocs), lus, signales. Droits : bloc « espaces » de firestore.rules.
   Adresse : echanges.html?e=<espace>&cadre=1 (dans le site) &t=1 (ce compte peut créer une tâche). */
(() => {
"use strict";
const $ = i => document.getElementById(i), Q = new URLSearchParams(location.search), CADRE = Q.get("cadre") === "1", TACHE = CADRE && Q.get("t") === "1", PRES = "valdo@jeunesse-assomlan.app";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const ok = !!(window.FIREBASE_CONFIG && window.firebase), app = ok ? firebase.initializeApp(window.FIREBASE_CONFIG) : null, fs = ok ? app.firestore() : null, auth = ok ? app.auth() : null;
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = { retour:svg('<path d="M15 18l-6-6 6-6"/>'), cherche:svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'), cam:svg('<rect x="2" y="6" width="13" height="12" rx="2"/><path d="M15 11l7-4v10l-7-4"/>'), plus:svg('<path d="M12 5v14M5 12h14"/>'), env:svg('<path d="M4 12l16-8-6 16-3-7z"/>'), mic:svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), stop:svg('<rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor"/>') };
const EMO = ["👍", "❤️", "👏", "😂", "✅", "🙏"], MAX = 5 * 1024 * 1024, BLOC = 600000, PAGE = 60, NB_PJ = 6;
/* Types acceptés. Le reste est refusé : une page web ou un programme ne se partage pas ici. */
const TYPES = { pdf:"application/pdf", doc:"application/msword", docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls:"application/vnd.ms-excel", xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt:"application/vnd.ms-powerpoint", pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation", odt:"application/vnd.oasis.opendocument.text", ods:"application/vnd.oasis.opendocument.spreadsheet", txt:"text/plain", csv:"text/csv", mp3:"audio/mpeg", m4a:"audio/mp4", ogg:"audio/ogg", mp4:"video/mp4", webm:"video/webm", mov:"video/quicktime", "3gp":"video/3gpp" };
let J = "", NOM = "", TOTAL = false, NOMS = {}, BLQ = [], ESP = [], E = null, SUJ = [], MS = [], MED = null, off = [], offE = [], offM = null, nMax = PAGE, fini = false, onglet = "msg", sujet = "", cherche = "", rep = null, edit = null, pj = [], envoi = false, luA = "", luEcrit = 0, ferme = false, rec = null, enBas = true, monte = "";
const base = () => fs.doc("espaces/" + E.id), sous = c => base().collection(c), gere = () => TOTAL || (E.resp || []).includes(J);
const nomDe = (j, n) => j === J ? "Vous" : NOMS[j] || n || "Jeune " + j, init = t => String(t || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join("").toUpperCase();
const hr = d => new Date(d).toLocaleTimeString("fr-FR", { hour:"2-digit", minute:"2-digit" }), taille = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(n / 1024)) + " Ko";
const jourDe = d => { const x = new Date(d), a = new Date(), n = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5); return n === 0 ? "Aujourd'hui" : n === 1 ? "Hier" : x.toLocaleDateString("fr-FR", { weekday:n < 7 ? "long" : undefined, day:"numeric", month:"long", year:x.getFullYear() !== a.getFullYear() ? "numeric" : undefined }); };
const sujDe = id => SUJ.find(s => s.id === id), clos = () => { const s = sujDe(sujet); return !!(s && s.clos); };
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const vus = () => { try { return JSON.parse(localStorage.getItem("echvu:" + J) || "{}"); } catch(e) { return {}; } };
const nonLu = e => !!e.dernier && e.dernier.de !== J && String(e.dernier.le) > String(vus()[e.id] || "");
const gens = () => E.type === "tous" ? Object.keys(NOMS) : E.membres || [];

/* ---- texte : liens et personnes citées ---- */
function texte(t){
  let h = esc(t).replace(/https?:\/\/[^\s<]+/g, u => { const m = u.match(/^(.*?)((?:[.,;:!?)]|&quot;|&#39;|&gt;)*)$/); return `<a href="${m[1]}" target="_blank" rel="noopener noreferrer">${m[1]}</a>${m[2]}`; });
  if (t.includes("@")) gens().map(j => NOMS[j]).filter(n => n && t.includes("@" + n)).sort((a, b) => b.length - a.length).forEach(n => { h = h.split("@" + esc(n)).join(`<mark>\u0001${esc(n)}</mark>`); });
  return h.replace(/\u0001/g, "@");
}
const resume = m => m.retire ? "Message retiré" : m.texte || (m.sond ? "Sondage : " + m.sond.q : (m.pj || []).length ? (/^audio/.test(m.pj[0].type) ? "Message vocal" : m.pj[0].nom) : "");

/* ---- fenêtres ---- */
function fenetre(titre, corps, valider, faire){
  const av = document.activeElement, v = document.createElement("div"); v.className = "vo"; v.innerHTML = `<form class="fe" role="dialog" aria-modal="true" aria-label="${esc(titre)}"><h2>${esc(titre)}</h2>${corps}<p class="err" role="alert" hidden></p><div class="bas"><button type="button" class="bt l" data-x>${valider ? "Annuler" : "Fermer"}</button>${valider ? `<button class="bt">${esc(valider)}</button>` : ""}</div></form>`;
  const x = () => { v.remove(); document.removeEventListener("keydown", k); if (av && av.isConnected) av.focus(); }, k = e => { if (e.key === "Escape") x(); }, f = v.firstChild, er = f.querySelector(".err");
  v.onclick = e => { if (e.target === v || e.target.closest("[data-x]")) x(); }; document.addEventListener("keydown", k); document.body.appendChild(v); (f.querySelector("input,textarea,button")).focus();
  f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector(".bas .bt:not(.l)"); if (!b || b.disabled) return; b.disabled = true; er.hidden = true;
    try { const m = await faire(f); if (typeof m === "string") { er.textContent = m; er.hidden = false; b.disabled = false; } else x(); } catch(z) { er.textContent = "L'enregistrement n'a pas abouti. Vérifiez votre connexion et réessayez."; er.hidden = false; b.disabled = false; } };
  return { v, f, x };
}
function dire(t){ const e = $("cErr"); if (e) { e.textContent = t || ""; e.hidden = !t; } }

/* ---- cadre général ---- */
function cadre(){
  if (monte === E.id) return; monte = E.id;
  $("me").innerHTML = `<div class="app"><div class="top">${CADRE ? "" : `<a class="ib" href="ma-situation.html" aria-label="Retour à Ma situation">${I.retour}</a>`}<button type="button" class="ti" id="bEsp"></button>
      <button type="button" class="ib" id="bCam" aria-label="Lancer une réunion en ligne">${I.cam}</button><button type="button" class="ib" id="bCh" aria-label="Rechercher un message">${I.cherche}</button></div>
    <div class="tabs" role="tablist">${[["msg", "Discussion"], ["fic", "Fichiers"], ["son", "Sondages"], ["mem", "Membres"]].map(([k, l]) => `<button type="button" role="tab" data-ong="${k}">${l}</button>`).join("")}</div>
    <div id="bRech" class="suj" hidden><input id="q" type="search" placeholder="Rechercher un mot, un nom, un fichier" aria-label="Rechercher" style="flex:1;border:1px solid var(--line);border-radius:20px;padding:6px 16px;min-height:44px;background:var(--card)"></div>
    <div class="suj" id="suj"></div><button type="button" class="epi" id="epi" hidden></button><div class="corps" id="corps" aria-live="polite"></div>
    <div class="comp" id="comp"><div class="ment" id="ment" hidden></div><p class="err" id="cErr" role="alert" hidden></p><div class="ctx" id="ctx" hidden></div><div class="att" id="att" hidden></div>
      <form class="li" id="fe"><button type="button" class="ib" id="bPlus" aria-label="Joindre un fichier ou créer un sondage">${I.plus}</button><textarea id="tx" rows="1" maxlength="4000" placeholder="Écrire un message" aria-label="Votre message"></textarea><button class="rond" id="go"></button></form>
      <input type="file" id="fi" multiple hidden></div></div>`;
  const tx = $("tx"), corps = $("corps");
  tx.value = brouillon(); tx.oninput = () => { hauteur(); if (!edit) brouillon(tx.value); mention(); bouton(); };
  tx.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(min-width:761px) and (pointer:fine)").matches) { e.preventDefault(); $("fe").requestSubmit(); } };
  $("fe").onsubmit = e => { e.preventDefault(); if (rec) return arreter(); if (!tx.value.trim() && !pj.length && !edit) return vocal(); envoyer(); };
  $("bPlus").onclick = plus; $("bEsp").onclick = changer; $("bCam").onclick = reunion; $("fi").onchange = e => { const F = [...e.target.files]; e.target.value = ""; joindre(F); };
  $("bCh").onclick = () => { const b = $("bRech"); b.hidden = !b.hidden; if (b.hidden) { cherche = ""; $("q").value = ""; dessine(); } else $("q").focus(); };
  $("q").oninput = () => { cherche = norm($("q").value); dessine(); };
  corps.onscroll = () => { enBas = corps.scrollHeight - corps.scrollTop - corps.clientHeight < 90; };
  hauteur(); bouton();
}
const hauteur = () => { const t = $("tx"); t.style.height = "auto"; t.style.height = Math.min(150, t.scrollHeight + 2) + "px"; };
const brouillon = v => { const k = "echbr:" + J + ":" + E.id; try { if (v === undefined) return localStorage.getItem(k) || ""; v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch(e) {} return ""; };
function bouton(){ const b = $("go"); if (!b) return; const v = !!$("tx").value.trim() || pj.length || edit; b.innerHTML = rec ? I.stop : v ? I.env : I.mic; b.classList.toggle("rec", !!rec); b.disabled = envoi; b.setAttribute("aria-label", rec ? "Arrêter et joindre le message vocal" : v ? (edit ? "Enregistrer la correction" : "Envoyer") : "Enregistrer un message vocal"); }
function dessine(){
  if (!E) return; cadre();
  const n = E.type === "tous" ? "Ouvert à tous les jeunes recensés" : `Lu par la commission et la direction du bureau`, autres = ESP.filter(x => x.id !== E.id);
  $("bEsp").innerHTML = `<b>▾ ${esc(E.titre)}</b><span>${autres.some(nonLu) ? "Du nouveau dans un autre espace" : n}</span>`;
  document.querySelectorAll("[data-ong]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.ong === onglet)));
  const m = onglet === "msg"; $("comp").hidden = !m || ferme; $("suj").hidden = !m || ferme; $("bCh").hidden = !m; $("bRech").hidden = !m || $("bRech").hidden;
  if (ferme) { $("epi").hidden = true; $("corps").innerHTML = `<div class="vide"><b>Cet espace n'est pas encore ouvert</b>Le bureau doit d'abord activer ses droits d'accès. Revenez un peu plus tard.</div>`; return; }
  $("suj").innerHTML = [["", "Tout"], ["general", "Général"], ...SUJ.filter(s => !s.clos || s.id === sujet).map(s => [s.id, s.titre])].map(([k, l]) => `<button type="button" data-suj="${esc(k)}" aria-pressed="${sujet === k}">${esc(l)}</button>`).join("") + `<button type="button" data-suj="+">+ Sujet</button>${SUJ.some(s => s.clos) || (sujDe(sujet) && (gere() || sujDe(sujet).de === J)) ? `<button type="button" data-suj="…" aria-label="Gérer les sujets">Gérer</button>` : ""}`;
  $("tx").placeholder = clos() ? "Ce sujet est clos" : sujDe(sujet) ? `Écrire dans « ${sujDe(sujet).titre} »` : "Écrire un message"; $("tx").disabled = clos(); $("bPlus").disabled = clos();
  const ep = MS.filter(x => x.epingle && !x.retire).pop(); $("epi").hidden = !m || !ep; if (ep) { $("epi").innerHTML = `<b>Épinglé :</b> ${esc(resume(ep))}`; $("epi").onclick = () => viser(ep.id); }
  contexte(); m ? discussion() : onglet === "fic" ? fichiers() : onglet === "son" ? sondages() : membres();
}
function contexte(){ const c = $("ctx"); c.hidden = !rep && !edit; if (rep || edit) c.innerHTML = `<span><b>${edit ? "Corriger votre message" : "Réponse à " + esc(nomDe(rep.de, rep.nom))}</b> ${esc(resume(edit || rep))}</span><button type="button" class="ib" id="ctxX" aria-label="Annuler">✕</button>`;
  if ($("ctxX")) $("ctxX").onclick = () => { if (edit) { $("tx").value = brouillon(); hauteur(); } rep = edit = null; dessine(); bouton(); };
  const a = $("att"); a.hidden = !pj.length; a.innerHTML = pj.map((f, i) => `<div>${f.mini ? `<img src="${f.mini}" alt="">` : ""}<span>${esc(f.nom)} · ${taille(f.blob.size)}</span><button type="button" class="ib" data-pjx="${i}" aria-label="Retirer ${esc(f.nom)}">✕</button></div>`).join(""); }

/* ---- discussion ---- */
const visible = m => !BLQ.includes(m.de) || E.type !== "tous";
function bulle(m, o = {}){
  const moi = m.de === J, R = {}; Object.entries(m.reac || {}).forEach(([j, e]) => { if (EMO.includes(e)) (R[e] = R[e] || []).push(j); });
  if (m.retire) return `<div class="bul ${moi ? "moi" : ""}" id="m-${esc(m.id)}"><p class="note"><i>Message retiré</i></p></div>`;
  const s = sujDe(m.sujet);
  return `<div class="bul ${moi ? "moi" : ""}" id="m-${esc(m.id)}">${!moi || o.tout ? `<span class="au">${esc(nomDe(m.de, m.nom))}</span> ` : ""}${s && (!sujet || o.tout) ? `<span class="su">${esc(s.titre)}</span>` : ""}
    ${m.rep ? `<button type="button" class="cit" data-vise="${esc(m.rep.id)}"><b>${esc(nomDe(m.rep.de, m.rep.nom))}</b><span>${esc(m.rep.texte)}</span></button>` : ""}${(m.pj || []).length ? `<div class="pjs">${m.pj.map((f, i) => pjHtml(m, f, i)).join("")}</div>` : ""}${m.sond ? sondHtml(m) : ""}${m.texte ? `<p>${texte(m.texte)}</p>` : ""}
    ${Object.keys(R).length ? `<div class="rea">${Object.entries(R).map(([e, L]) => `<button type="button" data-reac="${esc(m.id)}|${e}" aria-pressed="${L.includes(J)}" title="${esc(L.map(j => nomDe(j)).join(", "))}">${e} ${L.length}</button>`).join("")}</div>` : ""}
    <span class="ft">${m.epingle ? "Épinglé · " : ""}${m.modif ? "Corrigé · " : ""}${o.tout ? esc(jourDe(m.le)) + " " : ""}${esc(hr(m.le))}<button type="button" data-menu="${esc(m.id)}" aria-label="Actions sur ce message">⋯</button></span></div>`;
}
const pjHtml = (m, f, i) => /^image\//.test(f.type) && f.mini ? `<button type="button" class="im" data-pj="${esc(m.id)}|${i}" aria-label="Agrandir l'image ${esc(f.nom)}"><img src="${/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.mini) ? f.mini : ""}" alt=""></button>`
  : `<button type="button" class="fic" data-pj="${esc(m.id)}|${i}"><i>${/^audio/.test(f.type) ? "▶" : /^video/.test(f.type) ? "VIDÉO" : esc((String(f.nom).split(".").pop() || "").slice(0, 4).toUpperCase())}</i><span><b>${/^audio/.test(f.type) && f.vocal ? "Message vocal" : esc(f.nom)}</b><small>${taille(+f.taille || 0)}</small></span></button>`;
function sondHtml(m){ const V = Object.values(m.votes || {}), n = V.length, mien = (m.votes || {})[J];
  return `<div class="son"><b>${esc(m.sond.q)}</b>${m.sond.o.map((o, i) => { const k = V.filter(v => v === i).length; return `<button type="button" data-vote="${esc(m.id)}|${i}" aria-pressed="${mien === i}" ${m.clos ? "disabled" : ""}><i style="width:${n ? k / n * 100 : 0}%"></i><span>${esc(o)}<span>${k}</span></span></button>`; }).join("")}<small class="note">${n} vote${n > 1 ? "s" : ""}${m.clos ? " · sondage clos" : ""}</small></div>`; }
function discussion(){
  const c = $("corps"), h0 = c.scrollHeight, t0 = c.scrollTop; let jr = "", nv = false;
  const L = MS.filter(visible).filter(m => cherche ? !m.retire && norm([m.texte, nomDe(m.de, m.nom), m.sond && m.sond.q, ...(m.pj || []).map(f => f.nom)].join(" ")).includes(cherche) : !sujet || (sujet === "general" ? !m.sujet : m.sujet === sujet));
  c.innerHTML = (!fini && MS.length >= nMax ? `<button type="button" class="bt l" id="avant" style="align-self:center">${cherche ? "Chercher dans les messages plus anciens" : "Messages plus anciens"}</button>` : "") + (L.length ? L.map(m => { const j = jourDe(m.le); let s = j !== jr ? `<span class="jour">${esc(j)}</span>` : ""; jr = j;
      if (!nv && !cherche && luA && m.de !== J && m.le > luA) { nv = true; s += `<span class="nouv" id="nouv">Nouveaux messages</span>`; } return s + bulle(m, { tout:!!cherche }); }).join("")
    : `<div class="vide"><b>${cherche ? "Aucun message trouvé" : sujDe(sujet) ? esc(sujDe(sujet).titre) : "Commencez l'échange"}</b>${cherche ? "Essayez un autre mot." : E.type === "tous" ? "Proposez un projet, posez une question, partagez un document. Restez courtois." : "Écrivez un message, partagez un document ou lancez un sondage pour travailler ensemble."}</div>`);
  if ($("avant")) $("avant").onclick = () => { nMax += PAGE; enBas = false; ecouteMsgs(); };
  if (enBas) { c.scrollTop = c.scrollHeight; } else c.scrollTop = c.dataset.n && +c.dataset.n < nMax ? t0 + c.scrollHeight - h0 : t0; c.dataset.n = nMax;
}
function viser(id){ onglet = "msg"; cherche = ""; if (!MS.some(m => m.id === id)) return dire("Ce message est plus ancien. Affichez les messages plus anciens."); const m = MS.find(x => x.id === id); if (sujet && (m.sujet || "general") !== sujet) sujet = ""; enBas = false; dessine(); const e = $("m-" + id); if (e) { e.scrollIntoView({ block:"center" }); e.classList.add("vise"); setTimeout(() => e.classList.remove("vise"), 2000); } }

/* ---- onglets ---- */
async function media(){ if (MED) return MED; const [a, b] = await Promise.all([sous("msgs").where("media", "==", "pj").limit(300).get(), sous("msgs").where("media", "==", "sond").limit(100).get()]);
  const L = s => s.docs.map(d => ({ ...d.data(), id:d.id })).filter(m => !m.retire && visible(m)).sort((x, y) => y.le.localeCompare(x.le)); return MED = { pj:L(a), sond:L(b) }; }
function charge(k, f){ const c = $("corps"), e = E.id; if (!MED) c.innerHTML = `<p class="note">Chargement…</p>`; media().then(M => { if (onglet === k && E.id === e) c.innerHTML = f(M); }).catch(() => { c.innerHTML = `<p class="note">Le chargement n'a pas abouti. Vérifiez votre connexion.</p>`; }); }
const fichiers = () => charge("fic", M => { const L = M.pj.flatMap(m => m.pj.map((f, i) => [m, f, i])).filter(x => !x[1].vocal); return L.length ? L.map(([m, f, i]) => `<div class="li-m" style="align-items:center">${pjHtml(m, f, i)}<span class="note" style="flex:none;max-width:38%">${esc(nomDe(m.de, m.nom))}<br>${esc(new Date(m.le).toLocaleDateString("fr-FR"))}</span></div>`).join("") : `<div class="vide"><b>Aucun fichier partagé</b>Dans la discussion, appuyez sur + pour joindre une photo ou un document.</div>`; });
const sondages = () => charge("son", M => (M.sond.map(m => bulle({ ...m, ...(MS.find(x => x.id === m.id) || {}) }, { tout:true })).join("") || `<div class="vide"><b>Aucun sondage</b>Dans la discussion, appuyez sur + puis « Créer un sondage ».</div>`));
function membres(){ const G = gens().map(j => [j, NOMS[j] || "Jeune " + j]).sort((a, b) => a[1].localeCompare(b[1], "fr")); $("corps").innerHTML = `<p class="note" style="margin:0 0 4px">${G.length} ${E.type === "tous" ? "jeunes recensés" : "participants : la commission, son vice-président et le président"}</p>` + G.slice(0, 500).map(([j, n]) => `<div class="li-m"><span class="av">${esc(init(n))}</span><span><b>${esc(n)}${j === J ? " (vous)" : ""}</b>${E.type !== "tous" && (E.resp || []).includes(j) ? `<small class="note">Anime l'espace</small>` : ""}</span></div>`).join(""); }

/* ---- envoyer ---- */
const uid = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(6)), x => x.toString(36).padStart(2, "0")).join("");
const b64 = b => new Promise((r, k) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(",")[1] || ""); f.onerror = k; f.readAsDataURL(b); });
async function reduire(file, max, q){ const u = URL.createObjectURL(file); try { const im = await new Promise((r, k) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => k({ lisible:false }); i.src = u; }), z = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * z)); c.height = Math.max(1, Math.round(im.naturalHeight * z)); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); } }
async function joindre(F){
  const R = []; dire("");
  for (const f of F) { if (pj.length >= NB_PJ) { R.push(`${NB_PJ} fichiers au plus par message.`); break; } const x = (f.name.split(".").pop() || "").toLowerCase();
    if (/^image\/(?!svg)/.test(f.type) || ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"].includes(x)) { try { const g = await reduire(f, 1400), p = await reduire(f, 320); pj.push({ nom:f.name.replace(/\.\w+$/, "") + ".jpg", type:"image/jpeg", mini:p.toDataURL("image/jpeg", .65), blob:await new Promise(r => g.toBlob(r, "image/jpeg", .8)) }); } catch(e) { R.push(`« ${f.name} » n'est pas une image lisible.`); } continue; }
    if (!TYPES[x]) { R.push(`« ${f.name} » : ce type de fichier n'est pas accepté.`); continue; }
    if (f.size > MAX) { R.push(`« ${f.name} » pèse ${taille(f.size)} : 5 Mo au plus. Partagez plutôt un lien.`); continue; }
    if (!f.size) { R.push(`« ${f.name} » est vide.`); continue; } pj.push({ nom:f.name.slice(0, 120), type:TYPES[x], blob:f }); }
  dire(R.join(" ")); contexte(); bouton();
}
async function poster(d){ /* un message, puis le rappel « dernier » qui allume la pastille des autres */
  const le = new Date().toISOString(), m = { de:J, nom:NOM.slice(0, 120), texte:"", le, sujet:sujDe(sujet) ? sujet : "", rep:null, pj:[], sond:null, reac:{}, votes:{}, epingle:false, clos:false, retire:false, media:"", ...d };
  enBas = true; await sous("msgs").add(m); base().update({ dernier:{ de:J, nom:m.nom, texte:resume(m).slice(0, 140), le } }).catch(() => {}); if (m.media) MED = null;
}
async function envoyer(){
  const t = $("tx").value.trim(); if (envoi || (!t && !pj.length)) return; envoi = true; bouton(); dire(""); const mis = [];
  try {
    if (edit) { if (!t) throw { dit:"Écrivez le texte corrigé, ou retirez le message." }; await sous("msgs").doc(edit.id).update({ texte:t, modif:new Date().toISOString() }); edit = null; $("tx").value = brouillon(); }
    else { const P = [];
      for (const [k, f] of pj.entries()) { const id = uid(), n = Math.ceil(f.blob.size / BLOC); for (let i = 0; i < n; i++) { dire(`Envoi du fichier ${k + 1} sur ${pj.length} : ${Math.round(i / n * 100)} %`); const b = `${id}-${String(i).padStart(3, "0")}`; await sous("fichiers").doc(b).set({ de:J, data:await b64(f.blob.slice(i * BLOC, (i + 1) * BLOC)) }); mis.push(b); } P.push({ id, n, nom:f.nom, type:f.type, taille:f.blob.size, mini:f.mini || "", ...(f.vocal ? { vocal:true } : {}) }); }
      await poster({ texte:t, pj:P, media:P.length ? "pj" : "", rep:rep ? { id:rep.id, de:rep.de, nom:String(rep.nom || "").slice(0, 120), texte:resume(rep).slice(0, 140) } : null }); pj = []; rep = null; $("tx").value = ""; brouillon(""); }
    dire("");
  } catch(x) { mis.forEach(b => sous("fichiers").doc(b).delete().catch(() => {})); dire((x && x.dit) || "Le message n'est pas parti. Votre texte est gardé : vérifiez votre connexion et réessayez."); }
  envoi = false; hauteur(); dessine(); bouton(); $("tx").focus();
}
async function vocal(){
  if (!navigator.mediaDevices || !window.MediaRecorder) return dire("Ce navigateur n'enregistre pas la voix.");
  let s; try { s = await navigator.mediaDevices.getUserMedia({ audio:true }); } catch(e) { return dire("Autorisez le micro dans votre navigateur pour envoyer un message vocal."); }
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t)) || "", r = new MediaRecorder(s, { ...(type ? { mimeType:type } : {}), audioBitsPerSecond:32000 }), B = [], t0 = Date.now();
  r.ondataavailable = e => { if (e.data.size) B.push(e.data); };
  r.onstop = () => { clearInterval(rec.t); s.getTracks().forEach(x => x.stop()); rec = null; const ty = (r.mimeType || "audio/webm").split(";")[0], b = new Blob(B, { type:ty }); dire(""); if (b.size && pj.length < NB_PJ) pj.push({ nom:"Message vocal", type:ty, blob:b, vocal:true }); contexte(); bouton(); };
  rec = { r, t:setInterval(() => { const n = Math.floor((Date.now() - t0) / 1000); dire(`Enregistrement… ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")} (3 minutes au plus)`); if (n >= 180) arreter(); }, 500) }; r.start(1000); bouton();
}
const arreter = () => { if (rec && rec.r.state !== "inactive") rec.r.stop(); };
function mention(){ const t = $("tx"), a = t.value.slice(0, t.selectionStart).match(/(?:^|\s)@([^@\n]{0,30})$/), z = $("ment"); if (!a) { z.hidden = true; return; }
  const q = norm(a[1]), L = gens().filter(j => j !== J && NOMS[j] && norm(NOMS[j]).includes(q)).sort((x, y) => NOMS[x].localeCompare(NOMS[y], "fr")).slice(0, 8); z.hidden = !L.length; z.innerHTML = L.map(j => `<button type="button" data-ment="${esc(j)}">${esc(NOMS[j])}</button>`).join(""); z.dataset.n = a[1].length + 1; }
function plus(){
  const { v, x } = fenetre("Ajouter", `<div><button type="button" class="m" data-a="ph">Photo ou vidéo</button><button type="button" class="m" data-a="doc">Document (PDF, Word, Excel, PowerPoint…)</button><button type="button" class="m" data-a="son">Créer un sondage</button><button type="button" class="m" data-a="reu">Lancer une réunion en ligne</button></div><p class="note" style="margin:0">5 Mo au plus par fichier.</p>`);
  v.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { const a = b.dataset.a; x(); if (a === "son") return sondage(); if (a === "reu") return reunion(); $("fi").accept = a === "ph" ? "image/*,video/*" : Object.keys(TYPES).map(k => "." + k).join(","); $("fi").click(); });
}
const sondage = () => fenetre("Créer un sondage", `<label>Question<input name="q" maxlength="200"></label><label>Choix, un par ligne (2 à 8)<textarea name="o" rows="4" maxlength="900"></textarea></label><p class="note" style="margin:0">Les participants voient le nombre de votes de chaque choix.</p>`, "Publier", async f => { const q = f.q.value.trim(), o = [...new Set(f.o.value.split("\n").map(s => s.trim().slice(0, 100)).filter(Boolean))]; if (!q) return "Écrivez la question."; if (o.length < 2 || o.length > 8) return "Écrivez entre 2 et 8 choix différents, un par ligne."; await poster({ sond:{ q, o }, media:"sond" }); });
const reunion = () => fenetre("Lancer une réunion en ligne", `<label>Objet de la réunion<input name="o" maxlength="120"></label><p class="note" style="margin:0">Un lien vidéo est publié dans la discussion : chacun le touche pour entrer. La première personne doit se connecter à Jitsi (compte Google, par exemple) pour ouvrir la salle.</p>`, "Publier le lien", async f => { const o = f.o.value.trim(); if (!o) return "Indiquez l'objet de la réunion."; await poster({ texte:`Réunion en ligne : ${o}\nhttps://meet.jit.si/Assomlan-${uid()}` }); });

/* ---- actions sur un message ---- */
function menu(id){
  const m = MS.find(x => x.id === id) || (MED && [...MED.pj, ...MED.sond].find(x => x.id === id)); if (!m || m.retire) return; const moi = m.de === J, g = gere(), a = (k, l, c = "") => `<button type="button" class="m ${c}" data-a="${k}">${l}</button>`;
  const { v, x } = fenetre(nomDe(m.de, m.nom), `<div class="em">${EMO.map(e => `<button type="button" data-a="r" data-e="${e}" aria-pressed="${(m.reac || {})[J] === e}">${e}</button>`).join("")}</div><div>${a("rep", "Répondre")}${m.texte ? a("cop", "Copier le texte") : ""}${moi && m.texte ? a("mod", "Corriger") : ""}${g ? a("epi", m.epingle ? "Détacher" : "Épingler en haut") : ""}${TACHE && E.type !== "tous" ? a("tac", "En faire une tâche de la commission") : ""}${moi && m.sond && !m.clos ? a("clo", "Clore le sondage") : ""}${a("vu", "Qui a vu ce message ?")}${!moi ? a("sig", E.type === "tous" ? "Signaler au bureau" : "Signaler au responsable") : ""}${moi || g ? a("ret", "Retirer le message", "dan") : ""}</div>`);
  v.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => { const k = b.dataset.a, r = sous("msgs").doc(m.id); x();
    try {
      if (k === "r") await reagir(m, b.dataset.e); else if (k === "rep") { onglet = "msg"; rep = m; edit = null; dessine(); $("tx").focus(); } else if (k === "cop") await navigator.clipboard.writeText(m.texte);
      else if (k === "mod") { onglet = "msg"; edit = m; rep = null; $("tx").value = m.texte; dessine(); hauteur(); bouton(); $("tx").focus(); } else if (k === "epi") await r.update({ epingle:!m.epingle }); else if (k === "clo") { MED = null; await r.update({ clos:true }); }
      else if (k === "tac") parent.postMessage({ echTache:{ e:E.id, texte:resume(m).slice(0, 400) } }, location.origin); else if (k === "vu") await vuPar(m); else if (k === "sig") signaler(m); else if (k === "ret") retirer(m);
    } catch(z) { dire("L'opération n'a pas abouti."); } });
}
const reagir = (m, e) => sous("msgs").doc(m.id).update({ ["reac." + J]:(m.reac || {})[J] === e ? firebase.firestore.FieldValue.delete() : e });
const retirer = m => fenetre("Retirer ce message ?", `<p style="margin:0">${esc(resume(m).slice(0, 200))}</p><p class="note" style="margin:0">Le texte et les fichiers sont effacés pour tout le monde. La mention « Message retiré » reste.</p>`, "Retirer", async () => { await sous("msgs").doc(m.id).update({ retire:true, texte:"", pj:[], sond:null, rep:null, media:"", epingle:false }); MED = null; for (const f of m.pj || []) for (let i = 0; i < f.n; i++) sous("fichiers").doc(`${f.id}-${String(i).padStart(3, "0")}`).delete().catch(() => {}); if (onglet !== "msg") dessine(); });
const signaler = m => fenetre("Signaler ce message", `<p style="margin:0">${esc(resume(m).slice(0, 200))}</p><label>Pourquoi ?<textarea name="t" rows="3" maxlength="300"></textarea></label>`, "Signaler", async f => { const t = f.t.value.trim(); if (!t) return "Écrivez la raison."; await sous("signales").add({ msg:m.id, de:m.de, texte:resume(m).slice(0, 400), par:J, motif:t, le:new Date().toISOString() }); });
async function vuPar(m){ const s = await sous("lus").get(), L = s.docs.filter(d => d.id !== m.de && String(d.data().le) >= m.le).map(d => nomDe(d.id)); fenetre("Vu par", `<p style="margin:0">${L.length ? esc(L.sort().join(", ")) : "Personne pour l'instant."}</p>`); }
async function signalements(){ const s = await sous("signales").get(), L = s.docs.map(d => ({ ...d.data(), id:d.id })); const { v, x } = fenetre("Messages signalés", L.length ? L.map(g => `<div style="border-top:1px solid var(--line);padding-top:8px"><p style="margin:0"><b>${esc(nomDe(g.de))}</b> : ${esc(g.texte)}</p><p class="note" style="margin:2px 0 6px">Signalé par ${esc(nomDe(g.par))} : ${esc(g.motif)}</p><button type="button" class="bt" data-s="ret|${esc(g.id)}">Retirer le message</button> <button type="button" class="bt l" data-s="ok|${esc(g.id)}">Classer</button></div>`).join("") : `<p style="margin:0">Aucun message signalé.</p>`);
  v.querySelectorAll("[data-s]").forEach(b => b.onclick = async () => { const [k, id] = b.dataset.s.split("|"), g = L.find(y => y.id === id); b.disabled = true; try { if (k === "ret") { const r = sous("msgs").doc(g.msg), d = await r.get(); if (d.exists && !d.data().retire) { await r.update({ retire:true, texte:"", pj:[], sond:null, rep:null, media:"", epingle:false }); for (const f of d.data().pj || []) for (let i = 0; i < f.n; i++) sous("fichiers").doc(`${f.id}-${String(i).padStart(3, "0")}`).delete().catch(() => {}); } } await sous("signales").doc(id).delete(); x(); } catch(z) { b.disabled = false; } }); }
async function ouvrirPj(mid, i, b){
  const m = MS.find(x => x.id === mid) || (MED && MED.pj.find(x => x.id === mid)), f = m && m.pj[i]; if (!f || b.disabled) return; b.disabled = true; dire(""); const av = b.innerHTML;
  try { const P = await Promise.all(Array.from({ length:Math.min(+f.n || 0, 20) }, async (_, k) => { const d = await sous("fichiers").doc(`${f.id}-${String(k).padStart(3, "0")}`).get(); if (!d.exists) throw 0; const s = atob(d.data().data), o = new Uint8Array(s.length); for (let c = 0; c < s.length; c++) o[c] = s.charCodeAt(c); return o; }));
    /* seuls les types connus gardent leur nature ; tout le reste se télécharge sans être ouvert */
    const sur = f.type === "image/jpeg" || f.type === "application/pdf" || /^(audio|video)\/[\w.-]+$/.test(f.type), u = URL.createObjectURL(new Blob(P, { type:sur ? f.type : "application/octet-stream" })), ext = f.vocal ? "Message vocal." + (/mp4/.test(f.type) ? "m4a" : "webm") : f.nom;
    if (/^audio/.test(f.type) && sur) { const a = document.createElement("audio"); a.controls = true; a.src = u; a.autoplay = true; b.replaceWith(a); return; }
    if (/^(image|video)/.test(f.type) && sur) { const v = document.createElement("div"); v.className = "vimg"; v.setAttribute("role", "dialog"); v.setAttribute("aria-label", f.nom); v.innerHTML = `<div><a class="bt" download="${esc(ext)}" href="${u}">Télécharger</a><button type="button" class="ib" aria-label="Fermer">✕</button></div>${/^image/.test(f.type) ? `<img src="${u}" alt="">` : `<video src="${u}" controls autoplay playsinline></video>`}`; const x = () => { v.remove(); document.removeEventListener("keydown", k); URL.revokeObjectURL(u); }, k = e => { if (e.key === "Escape") x(); }; v.querySelector("button").onclick = x; document.addEventListener("keydown", k); document.body.appendChild(v); v.querySelector("button").focus(); }
    else { const a = document.createElement("a"); a.href = u; a.download = ext; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  } catch(z) { dire("Ce fichier n'a pas pu être ouvert."); } if (b.isConnected) { b.innerHTML = av; b.disabled = false; }
}

/* ---- sujets et espaces ---- */
const nouveauSujet = () => fenetre("Nouveau sujet", `<label>Titre<input name="t" maxlength="60" placeholder="Ex. Préparation de la journée propreté"></label><p class="note" style="margin:0">Un sujet regroupe les messages d'un même travail.</p>`, "Créer", async f => { const t = f.t.value.trim(); if (!t) return "Écrivez un titre."; if (SUJ.some(s => norm(s.titre) === norm(t))) return "Ce sujet existe déjà."; const r = await sous("sujets").add({ titre:t, de:J, nom:NOM.slice(0, 120), le:new Date().toISOString(), clos:false }); sujet = r.id; onglet = "msg"; enBas = true; dessine(); });
function gererSujets(){ const { v, x } = fenetre("Sujets", SUJ.map(s => `<div class="li-m" style="padding:6px 0"><button type="button" style="flex:1;text-align:left" data-v="${esc(s.id)}"><b>${esc(s.titre)}</b><small class="note">${s.clos ? "Clos" : "Ouvert par " + esc(nomDe(s.de, s.nom))}</small></button>${gere() || s.de === J ? `<button type="button" class="bt l" data-c="${esc(s.id)}">${s.clos ? "Rouvrir" : "Clore"}</button>` : ""}</div>`).join(""));
  v.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { sujet = b.dataset.v; x(); enBas = true; dessine(); }); v.querySelectorAll("[data-c]").forEach(b => b.onclick = async () => { const s = sujDe(b.dataset.c); b.disabled = true; try { await sous("sujets").doc(s.id).update({ clos:!s.clos }); x(); } catch(z) { b.disabled = false; } }); }
function changer(){ const L = ESP.filter(e => e.id !== E.id), sig = gere(), va = (h, l) => `<button type="button" class="m" data-va="${h}">${l}</button>`; const { v, x } = fenetre("Messageries", `<div>${va("messagerie", "Messagerie : à deux, en groupe, salon général")}${va("parle", "Je parle à mon président")}${L.map(e => `<button type="button" class="m" data-e="${esc(e.id)}">${esc(e.titre)}${nonLu(e) ? ' <span style="color:var(--bad)">● nouveau</span>' : ""}</button>`).join("")}${sig ? `<button type="button" class="m" data-e="!">Messages signalés dans cet espace</button>` : ""}</div>`);
  v.querySelectorAll("[data-va]").forEach(b => b.onclick = () => { x(); if (CADRE && parent !== window) parent.location.hash = "#" + b.dataset.va; else location.href = b.dataset.va + ".html"; });
  v.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { x(); if (b.dataset.e === "!") signalements().catch(() => dire("Les signalements n'ont pas pu être lus.")); else ouvrir(ESP.find(e => e.id === b.dataset.e)); }); }
function lu(){ if (document.hidden || onglet !== "msg" || !MS.length) return; const le = MS[MS.length - 1].le, v = vus(); if (String(v[E.id] || "") < le) { v[E.id] = le; try { localStorage.setItem("echvu:" + J, JSON.stringify(v)); } catch(e) {} }
  if (Date.now() - luEcrit > 15000 && lu.d !== E.id + le) { luEcrit = Date.now(); lu.d = E.id + le; sous("lus").doc(J).set({ le }).catch(() => {}); } }
setInterval(() => { if (E && J && !ferme) lu(); }, 5000); document.addEventListener("visibilitychange", () => { if (E && !document.hidden && !ferme) lu(); });
function ecouteMsgs(){ if (offM) offM(); const id = E.id; offM = sous("msgs").orderBy("le", "desc").limit(nMax).onSnapshot(s => { if (E.id !== id) return; fini = s.size < nMax; MS = s.docs.map(d => ({ ...d.data(), id:d.id })).reverse(); ferme = false; if (onglet !== "fic" && onglet !== "mem") dessine(); lu(); }, () => { if (E.id === id && !MS.length) { ferme = true; dessine(); } }); }
async function ouvrir(e){
  offE.forEach(f => f()); offE = []; arreter(); E = e; SUJ = []; MS = []; MED = null; nMax = PAGE; fini = false; onglet = "msg"; sujet = cherche = ""; rep = edit = null; pj = []; ferme = false; enBas = true; monte = ""; luEcrit = 0; dessine();
  luA = String(vus()[e.id] || ""); try { const d = await sous("lus").doc(J).get(); if (d.exists && String(d.data().le) > luA) { luA = String(d.data().le); const v = vus(); v[e.id] = luA; localStorage.setItem("echvu:" + J, JSON.stringify(v)); } } catch(x) {} if (E !== e) return;
  offE.push(sous("sujets").onSnapshot(s => { SUJ = s.docs.map(d => ({ ...d.data(), id:d.id })).sort((a, b) => a.titre.localeCompare(b.titre, "fr")); dessine(); }, () => {})); ecouteMsgs();
}
document.addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !E) return; const d = b.dataset;
  if (d.ong) { onglet = d.ong; if (d.ong === "msg") enBas = true; else MED = null; dessine(); } else if (d.suj !== undefined) { if (d.suj === "+") nouveauSujet(); else if (d.suj === "…") gererSujets(); else { sujet = d.suj; enBas = true; dessine(); } }
  else if (d.menu) menu(d.menu); else if (d.vise) viser(d.vise); else if (d.pjx) { pj.splice(+d.pjx, 1); contexte(); bouton(); } else if (d.pj) { const [m, i] = d.pj.split("|"); ouvrirPj(m, +i, b); }
  else if (d.reac) { const [i, x] = d.reac.split("|"), m = MS.find(y => y.id === i); if (m) reagir(m, x).catch(() => dire("L'opération n'a pas abouti.")); }
  else if (d.vote) { const [i, o] = d.vote.split("|"); sous("msgs").doc(i).update({ ["votes." + J]:+o }).then(() => { MED = null; if (onglet === "son") dessine(); }).catch(() => dire("Le vote n'a pas été enregistré.")); }
  else if (d.ment) { const t = $("tx"), p = t.selectionStart, n = +$("ment").dataset.n, x = "@" + NOMS[d.ment] + " "; t.value = t.value.slice(0, p - n) + x + t.value.slice(p); $("ment").hidden = true; t.focus(); t.setSelectionRange(p - n + x.length, p - n + x.length); if (!edit) brouillon(t.value); hauteur(); bouton(); } });

/* ---- connexion ---- */
function espaces(){
  let T = null, C = [], vu = 0; const veut = Q.get("e");
  const maj = () => { const L = [...C, ...(T ? [T] : [])], x = E && L.find(e => e.id === E.id); ESP = L; if (x) { E = x; dessine(); } else if (E && E.id !== veut) { E = null; }
    if (!E && vu >= 2) { const c = L.find(e => e.id === veut) || (!veut && L.find(nonLu)) || (!veut && L[0]); if (c) ouvrir(c); else if (veut) fs.doc("espaces/" + veut).get().then(s => { if (s.exists) { ouvrir({ ...s.data(), id:s.id }); if (TOTAL) off.push(fs.doc("espaces/" + veut).onSnapshot(z => { if (z.exists && E && E.id === veut) { E = { ...z.data(), id:veut }; dessine(); } }, () => {})); } else fermeMsg(); }).catch(fermeMsg); else fermeMsg(); } };
  off.push(fs.doc("espaces/tous").onSnapshot(s => { T = s.exists ? { ...s.data(), id:"tous" } : null; vu++; maj(); }, () => { vu++; maj(); }));
  off.push(fs.collection("espaces").where("membres", "array-contains", J).onSnapshot(s => { C = s.docs.map(d => ({ ...d.data(), id:d.id })).sort((a, b) => a.titre.localeCompare(b.titre, "fr")); vu++; maj(); }, () => { vu++; maj(); }));
}
const fermeMsg = () => { $("me").innerHTML = `<div class="car"><h1>Cet espace n'est pas encore ouvert</h1><p>Le bureau doit d'abord activer ses droits d'accès, ou vous ajouter à la commission. Revenez un peu plus tard.</p></div>`; };
if (!ok) $("me").innerHTML = `<div class="car"><p>Le service est momentanément indisponible.</p></div>`;
else auth.onAuthStateChanged(async u => { off.forEach(f => f()); offE.forEach(f => f()); if (offM) offM(); off = []; offE = []; offM = null; J = NOM = ""; TOTAL = false; E = null; ESP = []; monte = "";
  if (u) { try { const s = await fs.doc("membres/" + u.uid).get(); if (s.exists && s.data().jeuneId) { J = String(s.data().jeuneId); TOTAL = s.data().total === true || u.email === PRES; } } catch(x) {}
    if (!J) { try { const s = await fs.doc("espace/" + u.uid).get(), d = s.exists ? s.data() : null; if (d && d.jeuneId) { J = String(d.jeuneId); NOM = String(d.nom || ""); } } catch(x) {} } }
  if (!J) { $("me").innerHTML = `<div class="car"><h1>Espaces d'échange de la jeunesse</h1><p>Connectez-vous d'abord dans « Ma situation » avec votre numéro et le code reçu du bureau, puis revenez ici. Les membres du bureau passent par le site.</p><p><a class="bt" href="ma-situation.html">Aller à Ma situation</a></p></div>`; return; }
  NOM = NOM || "Jeune " + J;
  off.push(fs.doc("postes/annuaire").onSnapshot(s => { NOMS = (s.exists && s.data().n) || {}; if (NOMS[J]) NOM = NOMS[J]; if (E) dessine(); }, () => {})); off.push(fs.doc("blocages/" + J).onSnapshot(s => { BLQ = (s.exists && s.data().l) || []; if (E) dessine(); }, () => {})); espaces(); });
})();
