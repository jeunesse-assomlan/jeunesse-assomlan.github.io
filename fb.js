/* Jeunesse d'Assomlan : liaison de la plateforme avec Firebase (Firestore + Authentication).
   Remplace la base de donnees de Claude quand le site est heberge hors de claude.ai. */
(() => {
"use strict";
const CFG = window.FIREBASE_CONFIG;
if (!CFG || !window.firebase) return;
const DOMAINE = "jeunesse-assomlan.app";
const app = firebase.initializeApp(CFG);
const auth = firebase.auth(), fs = firebase.firestore();
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});

/* ---- encodage : chaque document est garde en JSON (Firestore refuse les tableaux imbriques) ---- */
/* VERROU-BASE (27/12/2026) : les champs d'accès d'un compte sont recopiés en clair dans _acces ; seul un compte à accès total peut les changer (règles). */
const accesDe = d => JSON.stringify([d.role || "", d.fonction || "", d.commission || "", d.jeuneId || "", d.actif !== false, d.perms || null]);
/* CIRCUIT DE L'ARGENT (27/12/2026) : ces champs sont aussi écrits en clair, et priment sur _j, pour que les règles vérifient qui fait passer une opération d'une étape à l'autre. */
const COEUR = { operations:["num","sens","montant","caisse","compte","caisseVers","compteVers","libelle","tiers","categorie","jeuneId","cotisExt","lien","duree"], cotisext:["titre","motif","montant","echeance","qui","liste","caisse"] };
const enClair = (o, d, col) => { const c = {}; COEUR[col].forEach(k => { if (d[k] != null) c[k] = d[k]; }); Object.assign(o, JSON.parse(JSON.stringify({ _coeur:c, _etape:d.etape, _vis:d.vis || {} }))); if (col === "operations") Object.assign(o, JSON.parse(JSON.stringify({ _date:d.date || "", _pj:d.pj || [], _ctl:d.ctl || null }))); };
const enc = (d, col) => { const o = { _j:JSON.stringify(d) }; if (d && d.t != null) o.t = d.t; if (col === "comptes" && d) o._acces = accesDe(d); if (COEUR[col] && d && d.etape) enClair(o, d, col); return o; };
const dec = (raw, col) => { if (!raw) return undefined; let d = raw;
  if (typeof raw._j === "string") { try { d = JSON.parse(raw._j); } catch(e) { d = {}; } }
  if (col === "comptes" && d && typeof raw._acces === "string") { try { const [role, fonction, commission, jeuneId, actif, perms] = JSON.parse(raw._acces); Object.assign(d, { role, fonction, commission, jeuneId, actif }); if (perms) d.perms = perms; else delete d.perms; } catch(e) {} }
  if (raw._coeur && d) { const col0 = "_pj" in raw ? "operations" : "cotisext"; COEUR[col0].forEach(k => { delete d[k]; }); Object.assign(d, raw._coeur, { etape:raw._etape, vis:raw._vis || {} }); if (col0 === "operations") Object.assign(d, { date:raw._date, pj:raw._pj || [], ctl:raw._ctl || null }); }
  return d; };
const colDe = s => { try { return s.ref.parent.id; } catch(e) { return ""; } };
const docSnap = s => ({ id:s.id, exists:s.exists, data:() => dec(s.data(), colDe(s)) });
const colSnap = (docs, fromCache) => ({ docs:docs.map(docSnap), size:docs.length, empty:!docs.length, metadata:{ fromCache:!!fromCache } });
const segs = p => p.split("/").filter(Boolean);

/* ---- ecoutes : rattachees a la connexion, detachees a la deconnexion ---- */
const ecoutes = new Set();
let user = null, pret = false, amorce = null, droits = null;
function brancher(e){
  if (e.off) { e.off(); e.off = null; }
  if (!pret) return;
  if (!user) { // avant connexion : vues vides ; un compte fictif fait afficher l'ecran de connexion
    if (e.kind === "col") { const fake = e.path === "comptes" && amorce ? [{ id:"_", exists:true, data:() => ({ _j:JSON.stringify({ id:"_", identifiant:"\u0000", nom:"", role:"utilisateur", actif:false }) }) }] : [];
      setTimeout(() => e.cb(colSnap(fake, false)), 0); }
    else setTimeout(() => e.cb({ id:segs(e.path).pop(), exists:false, data:() => undefined, metadata:{ fromCache:false } }), 0);
    return;
  }
  if (e.kind === "col" && droits && droits.v && droits.total !== true && !(droits.lire || []).includes(e.path)) { // collection non autorisée : sa propre fiche seulement, sinon vide
    const propre = e.path === "comptes" ? droits.compte : e.path === "jeunes" ? droits.jeuneId : "";
    e.recu = false;
    if (propre) { e.off = fs.doc(e.path + "/" + propre).onSnapshot(s => { e.recu = true; e.cb(colSnap(s.exists ? [s] : [], s.metadata.fromCache)); }, err => { e.recu = true; e.err && e.err(err); }); }
    else setTimeout(() => { e.recu = true; e.cb(colSnap([], false)); }, 0);
    return;
  }
  e.recu = false;
  const ref = e.kind === "col" ? e.q(fs.collection(e.path)) : fs.doc(e.path);
  e.off = ref.onSnapshot(s => { e.recu = true; e.cb(e.kind === "col" ? colSnap(s.docs, s.metadata.fromCache) : docSnap(s)); }, err => { e.recu = true; e.err && e.err(err); });
}
const rebrancher = () => ecoutes.forEach(brancher);

function query(path, steps){
  const q = r => steps.reduce((r, [m, a]) => r[m](...a), r);
  const mk = st => ({
    where:(...a) => mk([...st, ["where", a]]), orderBy:(...a) => mk([...st, ["orderBy", a]]), limit:(...a) => mk([...st, ["limit", a]]),
    async get(){ const s = await st.reduce((r, [m, a]) => r[m](...a), fs.collection(path)).get(); return colSnap(s.docs, s.metadata.fromCache); },
    onSnapshot(cb, err){ const e = { kind:"col", path, cb, err, q:r => st.reduce((r, [m, a]) => r[m](...a), r) }; ecoutes.add(e); brancher(e); return () => { ecoutes.delete(e); if (e.off) e.off(); }; },
    doc:id => docRef(path + "/" + id),
    async add(d){ if (!user) return { id:"" }; const r = await fs.collection(path).add(enc(d, path)); return { id:r.id }; }
  });
  return mk(steps);
}
function docRef(path){
  return {
    id:segs(path).pop(),
    async get(){ return docSnap(await fs.doc(path).get()); },
    async set(d){ await apresEcriture(path, d); },
    async update(p){ const col = segs(path)[0]; await fs.runTransaction(async t => { const s = await t.get(fs.doc(path)); t.set(fs.doc(path), enc({ ...(dec(s.data(), col) || {}), ...p }, col)); }); },
    async delete(){ await fs.doc(path).delete(); },
    onSnapshot(cb, err){ const e = { kind:"doc", path, cb, err }; ecoutes.add(e); brancher(e); return () => { ecoutes.delete(e); if (e.off) e.off(); }; },
    async acquire({ holder, ttlMs }){
      let ok = false;
      await fs.runTransaction(async t => { const r = fs.doc(path), s = await t.get(r), d = dec(s.data()) || {};
        if (!d.until || d.until < Date.now() || d.holder === holder) { t.set(r, enc({ holder, until:Date.now() + (ttlMs || 8000) })); ok = true; } });
      return { acquired:ok };
    }
  };
}

const membreDoc = c => { let d = null; try { d = window.droitsBase ? window.droitsBase(c) : null; } catch(e) {} return d || { compte:c.id }; };
/* ---- comptes : chaque compte de la plateforme a son compte Firebase ---- */
let mdpEnAttente = null; // { hash, pwd } : dernier mot de passe choisi dans la plateforme
let mdpSession = null; // mot de passe de la connexion en cours, gardé en mémoire seulement
/* Firebase refuse de changer un mot de passe si la connexion date de plus de quelques minutes : on se reconnecte alors tout seul. */
async function changerMonMdp(nouveau){
  try { await user.updatePassword(nouveau); }
  catch(e) {
    if (e.code !== "auth/requires-recent-login" || !mdpSession) throw e;
    user = (await connexionAvecCode(auth, user.email, mdpSession)).user;
    await user.updatePassword(nouveau);
  }
  mdpSession = nouveau;
}
const emailDe = async ident => { try { const s = await fs.doc("annuaire/" + ident).get(); if (s.exists && s.data().email) return s.data(); } catch(e) {} return { email:ident + "@" + DOMAINE }; };
let second = null;
const appSeconde = () => second || (second = firebase.initializeApp(CFG, "creation"));
async function creerAuth(ident, pwd){
  const a = appSeconde().auth();
  let email = ident + "@" + DOMAINE, cred;
  try { cred = await a.createUserWithEmailAndPassword(email, pwd); }
  catch(e) { if (e.code !== "auth/email-already-in-use") throw e; email = ident + "." + Date.now().toString(36) + "@" + DOMAINE; cred = await a.createUserWithEmailAndPassword(email, pwd); }
  const uid = cred.user.uid; await a.signOut(); return { email, uid };
}
async function apresEcriture(path, d){
  const [col, id] = segs(path);
  if (col === "comptes" && d && d.identifiant) await synchroCompte(d);
  await fs.doc(path).set(enc(d, col));
}
async function synchroCompte(c){
  const nouveauMdp = mdpEnAttente && mdpEnAttente.hash === c.hash ? mdpEnAttente.pwd : null;
  if (!user) { // configuration initiale : le premier compte devient le president
    if (!nouveauMdp) throw { message:"Configuration impossible : mot de passe introuvable." };
    if (c.identifiant !== window.IDENTIFIANT_FONDATEUR) throw { message:"La mise en service est réservée à l'identifiant « " + window.IDENTIFIANT_FONDATEUR + " »." };
    const email = c.identifiant + "@" + DOMAINE;
    let cred;
    try { cred = await auth.createUserWithEmailAndPassword(email, nouveauMdp); }
    catch(e) { if (e.code !== "auth/email-already-in-use") throw e; cred = await auth.signInWithEmailAndPassword(email, nouveauMdp); } // nouvel essai apres un echec
    user = cred.user;
    await fs.doc("membres/" + user.uid).set(membreDoc(c)); droits = membreDoc(c);
    await fs.doc("public/amorce").set({ le:new Date().toISOString() });
    await fs.doc("annuaire/" + c.identifiant).set({ email, uid:user.uid });
    amorce = true; mdpEnAttente = null; rebrancher(); return;
  }
  const an = await fs.doc("annuaire/" + c.identifiant).get(), info = an.exists ? an.data() : null;
  const estMoi = info && info.uid === user.uid;
  if (nouveauMdp) {
    mdpEnAttente = null;
    if (estMoi) { await changerMonMdp(nouveauMdp); }
    else { const n = await creerAuth(c.identifiant, nouveauMdp);
      if (info && info.uid) await fs.doc("membres/" + info.uid).delete().catch(() => {});
      await fs.doc("annuaire/" + c.identifiant).set(n);
      if (c.actif !== false) await fs.doc("membres/" + n.uid).set(membreDoc(c)); return; }
  }
  if (info && info.uid && !estMoi) { // suspension et reactivation
    if (c.actif === false) await fs.doc("membres/" + info.uid).delete().catch(() => {});
    else await fs.doc("membres/" + info.uid).set(membreDoc(c));
  }
}

/* ---- API exposee a la plateforme ---- */
const attendre = ok => new Promise(res => { let n = 0; const t = setInterval(() => { if (ok() || ++n > 150) { clearInterval(t); res(); } }, 100); });
  /* Double authentification (fil registre) : code à 6 chiffres d'une application d'authentification (TOTP).
     Vérifié par Google à la connexion : sans le code, Firebase ne délivre aucun jeton. */
  const MFA_API = "https://identitytoolkit.googleapis.com/v2/accounts/";
  async function mfaRest(m, corps){
    const r = await fetch(MFA_API + m + "?key=" + encodeURIComponent(CFG.apiKey), { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(corps) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error((j.error && j.error.message) || "Erreur " + r.status); e.code = "mfa/" + e.message; throw e; }
    return j;
  }
  const assertionTotp = (enrollmentId, code) => ({ factorId:"totp",
    _process:(a, session) => mfaRest("mfaSignIn:finalize", { mfaPendingCredential:session.credential, mfaEnrollmentId:enrollmentId, totpVerificationInfo:{ verificationCode:code } }) });
  function demanderCode(message){
    return new Promise(res => {
      const d = document.createElement("div");
      d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
      d.style.cssText = "position:fixed;inset:0;background:#0009;display:grid;place-items:center;z-index:99999;padding:16px";
      d.innerHTML = '<form style="background:#fff;color:#13252B;border-radius:6px;padding:22px;max-width:380px;width:100%;display:grid;gap:12px;font:16px system-ui,sans-serif">'
        + '<b style="font:700 1.2rem Roboto,system-ui,sans-serif">Code de l\'application</b><span>Ouvrez votre application d\'authentification et saisissez le code à 6 chiffres de « Jeunesse d\'Assomlan ».</span>'
        + '<input inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required style="font:24px monospace;letter-spacing:.2em;padding:10px;border:1px solid #D3DEDD;border-radius:3px;min-height:44px">'
        + '<span class="m" role="alert" style="color:#A3261A;font-weight:600"></span>'
        + '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="n" style="font:600 16px system-ui;min-height:44px;padding:8px 16px;border-radius:3px;border:1px solid #D3DEDD;background:#fff">Annuler</button>'
        + '<button style="font:600 16px system-ui;min-height:44px;padding:8px 16px;border-radius:3px;border:0;background:#0D5C63;color:#fff">Valider</button></div></form>';
      document.body.appendChild(d);
      const f = d.querySelector("form"), i = d.querySelector("input");
      d.querySelector(".m").textContent = message || ""; i.focus();
      const fin = v => { d.remove(); res(v); };
      d.querySelector(".n").onclick = () => fin(null);
      f.onsubmit = e => { e.preventDefault(); const v = i.value.replace(/\D/g, ""); if (v.length === 6) fin(v); };
    });
  }
  async function connexionAvecCode(a, email, pwd){
    try { return await a.signInWithEmailAndPassword(email, pwd); }
    catch(e) {
      if (!e || e.code !== "auth/multi-factor-auth-required" || !e.resolver) throw e;
      const h = e.resolver.hints.find(x => x.factorId === "totp") || e.resolver.hints[0];
      let msg = "";
      for (let essai = 0; essai < 5; essai++) {
        const code = await demanderCode(msg); if (!code) throw { code:"auth/annule" };
        try { return await e.resolver.resolveSignIn(assertionTotp(h.uid, code)); }
        catch(x) { const t = String((x && (x.code || x.message)) || ""); if (/PENDING_CREDENTIAL|expired/i.test(t)) throw x; msg = "Code incorrect. Attendez le code suivant et réessayez."; }
      }
      throw { code:"auth/too-many-requests" };
    }
  }
  window.FB_MFA = { mfaRest, connexionAvecCode };
window.FB = {
  /* Espace « Ma situation » des jeunes : code a usage unique donne par le bureau.
     Chaque code = un compte Firebase neuf, SANS document membres (aucun acces aux registres), dont le mot de passe est le code. */
  async codeJeune(ident, ancienUid, code){
    if (!user) throw { message:"Connectez-vous d'abord." };
    if (!/^[0-9]{10}$/.test(ident)) throw { message:"Numéro de téléphone invalide (10 chiffres)." };
    const a = await fs.doc("annuaire/" + ident).get();
    if (a.exists && !a.data().jeune) throw { message:"Ce numéro sert déjà d'identifiant à un compte du bureau." };
    const n = await creerAuth(ident, code);
    await fs.doc("annuaire/" + ident).set({ email:n.email, uid:n.uid, jeune:true });
    if (ancienUid) await fs.doc("espace/" + ancienUid).delete().catch(() => {});
    return n.uid;
  },
  async majEspace(uid, d){ if (!user) return; await fs.doc("espace/" + uid).set(d); },
  noterMdp(pwd, h){ mdpEnAttente = { pwd, hash:h.hash }; },
  noterActuel(pwd){ mdpSession = pwd; },
  erreurLogin:"", // code Firebase du dernier échec de connexion
  async login(ident, pwd, pret2){
    this.erreurLogin = "";
    try {
      if (user) { await auth.signOut(); user = null; }
      const { email } = await emailDe(ident);
      const cred = await connexionAvecCode(auth, email, pwd);
      user = cred.user; mdpSession = pwd;
      const m = await fs.doc("membres/" + user.uid).get();
      if (!m.exists) { await auth.signOut(); user = null; droits = null; rebrancher(); return false; }
      droits = m.data();
      rebrancher(); await attendre(() => [...ecoutes].every(e => e.recu !== false)); if (pret2) await attendre(pret2); return true;
    } catch(e) { this.erreurLogin = (e && e.code) || "inconnue"; return false; }
  },
  /* droits de chaque compte pour les règles (appelé par un compte à accès total) ; comptes sans _acces réécrits */
  async majDroits(L){
    if (!user) return 0; let n = 0;
    for (const c of L) {
      try {
        const a = await fs.doc("annuaire/" + c.identifiant).get(), uid = a.exists ? a.data().uid : "";
        const cr = await fs.doc("comptes/" + c.id).get();
        if (cr.exists && typeof cr.data()._acces !== "string") await fs.doc("comptes/" + c.id).set(enc(dec(cr.data()), "comptes"));
        if (!uid || c.actif === false) continue;
        const d = membreDoc(c), m = await fs.doc("membres/" + uid).get();
        if (!m.exists || JSON.stringify(m.data()) !== JSON.stringify(d)) { await fs.doc("membres/" + uid).set(d); n++; if (uid === user.uid) droits = d; }
      } catch(e) {}
    }
    return n;
  },
  async logout(){ try { await auth.signOut(); } catch(e) {} location.reload(); },
  async importer(fichierJSON){ /* transfert des donnees de l'ancienne plateforme */
    if (!user) throw { message:"Connectez-vous d'abord." };
    const data = JSON.parse(await fichierJSON.text()); let n = 0;
    for (const [col, docs] of Object.entries(data)) {
      if (["membres", "annuaire", "public"].includes(col)) continue;
      for (const { id, data:d } of docs) { if (col === "comptes" && d.role === "president" && [...(await fs.collection("comptes").get()).docs].some(s => (dec(s.data()) || {}).identifiant === d.identifiant)) continue;
        if (col === "journal") await fs.collection("journal").doc(id).set(enc(d)); else await fs.doc(col + "/" + id).set(enc(d, col)); n++; }
    }
    return n;
  }
};
window.FBCL = { async use(name){ if (name !== "db") return null; return { collection:p => query(p, []), doc:p => docRef(p) }; } };

auth.onAuthStateChanged(async u => {
  if (u) { try { const m = await fs.doc("membres/" + u.uid).get(); user = m.exists ? u : null; droits = m.exists ? m.data() : null; } catch(e) { user = null; droits = null; } }
  else { user = null; droits = null; }
  if (amorce === null) { try { amorce = (await fs.doc("public/amorce").get()).exists; } catch(e) { amorce = true; } }
  pret = true; rebrancher();
});
})();
