/* Jeunesse d'Assomlan : images et vidéos jointes aux informations (29/12/2026).
   Partagé par la plateforme (index.html) et la page publique informations.html.
   Fichiers publics : public/infoimg-<image> et public/infoclip-<video>-000, -001… (Firebase Storage est payant). */
(() => {
"use strict";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const sure = d => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d || "") ? d : "";
const temps = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/* un fichier encore à valider n'est pas public : seul le bureau connecté le lit */
const doc = id => ({ get:async () => { const r = await firebase.firestore().doc("public/" + id).get(), d = !r.exists && window.infoDepot && window.infoDepot(id); return d ? await d.catch(() => null) || r : r; } });
const IMG = new Map(), VID = new Map(), INFOS = new Map();
function image(id){
  if (!IMG.has(id)) IMG.set(id, doc("infoimg-" + id).get().then(r => sure(r.exists ? r.data().data : "")).catch(() => "").then(u => { if (!u) IMG.delete(id); return u; }));
  return IMG.get(id);
}
async function video(c, dire, actif){
  if (VID.has(c.id)) return VID.get(c.id);
  const B = new Array(c.n); let lus = 0, suivant = 0;
  const lire = async () => { while (suivant < c.n && actif()) { const i = suivant++, r = await doc("infoclip-" + c.id + "-" + String(i).padStart(3, "0")).get(); if (!r.exists) throw new Error("manque");
    const s = atob(r.data().data), o = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) o[k] = s.charCodeAt(k); B[i] = o; dire(Math.round(++lus / c.n * 100)); } };
  await Promise.all([lire(), lire(), lire()]); if (!actif()) return "";
  const u = URL.createObjectURL(new Blob(B, { type:/^video\/[\w.-]+$/.test(c.type || "") ? c.type : "video/mp4" })); VID.set(c.id, u); return u;
}
const medias = x => [...(x.images || []).map(id => ({ t:"i", id })), ...(x.clips || []).filter(c => c && c.id && c.n).map(c => ({ t:"v", id:c.id, c }))];
/* Vignettes : l'image entière est chargée quand elle va paraître à l'écran ; une vidéo, seulement quand on la touche. */
function galerie(x, max){
  INFOS.set(x.id, x); const M = medias(x), V = M.slice(0, max || M.length); if (!V.length) return "";
  return `<div class="im-g im-n${Math.min(V.length, 3)}">${V.map((m, k) => { const mini = sure(m.t === "v" ? m.c.mini : k === 0 ? x.v : ""), reste = k === V.length - 1 ? M.length - V.length : 0;
    return `<button type="button" class="im-t" data-im="${esc(x.id)}|${k}" aria-label="${m.t === "v" ? "Lire la vidéo" + (m.c.duree ? ", " + temps(m.c.duree) : "") : "Agrandir l'image " + (k + 1)}"><img ${mini ? `src="${mini}"` : ""} ${m.t === "i" ? `data-infimg="${esc(m.id)}"` : ""} alt="">${m.t === "v" ? `<span class="im-play" aria-hidden="true">▶</span>${m.c.duree ? `<span class="im-d">${temps(m.c.duree)}</span>` : ""}` : ""}${reste ? `<span class="im-r">+${reste}</span>` : ""}</button>`; }).join("")}</div>`;
}
const poser = im => image(im.dataset.infimg).then(u => { if (u) im.src = u; });
const OBS = "IntersectionObserver" in window ? new IntersectionObserver(L => L.forEach(e => { if (e.isIntersecting) { OBS.unobserve(e.target); poser(e.target); } }), { rootMargin:"300px" }) : null;
function brancher(){ document.querySelectorAll("img[data-infimg]:not([data-vu])").forEach(im => { im.dataset.vu = "1"; OBS ? OBS.observe(im) : poser(im); }); }
new MutationObserver(brancher).observe(document.documentElement, { childList:true, subtree:true });
function ouvrir(id, k){
  const x = INFOS.get(id); if (!x) return; const M = medias(x), avant = document.activeElement; let i = k, tour = 0;
  const v = document.createElement("div"); v.className = "im-v"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", x.titre || "Information");
  const montrer = async () => { const m = M[i], moi = ++tour, actif = () => v.isConnected && moi === tour;
    v.innerHTML = `<div class="im-h"><span>${esc(x.titre)}</span><span>${i + 1}/${M.length}</span><button type="button" data-f="1" aria-label="Fermer">✕</button></div><div class="im-c"><p role="status">Chargement…</p></div>${M.length > 1 ? `<button type="button" class="im-p" data-n="-1" aria-label="Précédent">‹</button><button type="button" class="im-s" data-n="1" aria-label="Suivant">›</button>` : ""}`;
    const c = v.querySelector(".im-c");
    try {
      if (m.t === "i") { const u = await image(m.id); if (!actif()) return; c.innerHTML = u ? `<img src="${u}" alt="">` : "<p>Cette image n'est pas disponible. Vérifiez votre connexion.</p>"; return; }
      const u = await video(m.c, n => { if (actif()) c.firstElementChild.textContent = `Chargement de la vidéo… ${n} %`; }, actif); if (!actif() || !u) return;
      c.innerHTML = `<video src="${u}" controls autoplay playsinline></video>`;
      c.firstElementChild.onerror = () => { if (actif()) c.innerHTML = `<p>Ce navigateur ne lit pas cette vidéo. <a href="${u}" download="video.${/webm/.test(m.c.type) ? "webm" : /quicktime/.test(m.c.type) ? "mov" : "mp4"}">Télécharger la vidéo</a></p>`; };
    } catch(e) { if (actif()) c.innerHTML = "<p>La vidéo n'a pas pu être chargée. Vérifiez votre connexion, puis réessayez.</p>"; } };
  const fermer = () => { v.remove(); document.removeEventListener("keydown", clav, true); if (avant && avant.isConnected) avant.focus(); };
  const aller = n => { i = (i + n + M.length) % M.length; montrer(); };
  const clav = e => { if (e.key === "Escape") { e.stopPropagation(); fermer(); } else if (M.length > 1 && !/VIDEO/.test(e.target.tagName) && (e.key === "ArrowRight" || e.key === "ArrowLeft")) aller(e.key === "ArrowRight" ? 1 : -1); };
  v.onclick = e => { const b = e.target.closest("button"); if (e.target === v || e.target.classList.contains("im-c") || (b && b.dataset.f)) fermer(); else if (b && b.dataset.n) aller(+b.dataset.n); };
  document.addEventListener("keydown", clav, true); document.body.appendChild(v); montrer(); v.querySelector("[data-f]").focus();
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-im]"); if (!b) return; e.preventDefault(); const p = b.dataset.im.lastIndexOf("|"); ouvrir(b.dataset.im.slice(0, p), +b.dataset.im.slice(p + 1)); });
const st = document.createElement("style"); st.textContent = `
.im-g{display:grid;gap:6px;grid-template-columns:1fr}.im-g.im-n2{grid-template-columns:1fr 1fr}.im-g.im-n3{grid-template-columns:repeat(3,1fr)}
.im-g .im-t{all:unset;box-sizing:border-box;cursor:pointer;position:relative;display:block;aspect-ratio:1;background:#0F2B45;border-radius:6px;overflow:hidden}.im-g.im-n1 .im-t{aspect-ratio:4/3;max-height:420px;width:100%}
.im-g .im-t:focus-visible{outline:3px solid #E6A04A;outline-offset:2px}.im-t img{width:100%;height:100%;object-fit:contain;display:block}.im-t img:not([src]){visibility:hidden}
.im-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:48px;height:48px;border-radius:50%;background:rgba(8,16,20,.72);color:#fff;display:grid;place-items:center;padding-left:3px;box-sizing:border-box}
.im-d{position:absolute;right:6px;bottom:6px;background:rgba(8,16,20,.78);color:#fff;border-radius:4px;padding:1px 6px;font-size:.8rem}.im-r{position:absolute;left:6px;bottom:6px;background:rgba(8,16,20,.78);color:#fff;border-radius:4px;padding:1px 8px;font-weight:700}
.im-v{position:fixed;inset:0;z-index:1100;background:rgba(8,16,20,.95);color:#fff}.im-h{position:absolute;inset:0 0 auto;display:flex;gap:12px;align-items:center;padding:8px 12px;min-height:44px;font-size:.95rem}.im-h span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.im-v button{background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:50%;width:44px;height:44px;min-height:44px;padding:0;font-size:1.3rem;line-height:1;cursor:pointer}.im-v button:focus-visible{outline:3px solid #E6A04A}
.im-c{position:absolute;inset:60px 8px 16px;display:flex;align-items:center;justify-content:center;text-align:center}.im-c img,.im-c video{max-width:100%;max-height:100%;object-fit:contain}.im-c a{color:#F2C58A}
.im-p,.im-s{position:absolute;top:50%;margin-top:-22px}.im-p{left:10px}.im-s{right:10px}.im-v .im-p,.im-v .im-s{background:rgba(8,16,20,.7)}`;
document.head.appendChild(st);
window.InfoMedia = { galerie, image, medias };
})();
