/* Actualités non lues (Valdez, 31/12/2026) : une actualité est lue quand sa carte (data-vu) est restée une seconde à l'écran.
   La liste des actualités lues reste dans le navigateur de chaque jeune : rien n'est envoyé, aucun compte n'est nécessaire. */
(() => {
  const CLE = "actuVues", MAX = 600, DUREE = 1000, memoire = new Set(), minuteries = new Map(), suivies = new WeakSet();
  const lire = () => { let L = []; try { L = JSON.parse(localStorage.getItem(CLE) || "[]"); } catch(e) {} return new Set([...(Array.isArray(L) ? L : []), ...memoire]); };
  const prevenir = () => document.dispatchEvent(new Event("actuvues"));
  const noter = k => { const s = lire(); if (s.has(k)) return; s.add(k); memoire.add(k);
    try { localStorage.setItem(CLE, JSON.stringify([...s].slice(-MAX))); } catch(e) {} prevenir(); };
  window.ActuVues = { noter, nonLues:L => { const s = lire(); return L.filter(k => !s.has(k)).length; } };
  if (!("IntersectionObserver" in window)) return;
  const arreter = el => { clearTimeout(minuteries.get(el)); minuteries.delete(el); };
  const obs = new IntersectionObserver(L => L.forEach(x => { const el = x.target, h = x.intersectionRect.height;
    /* la moitié de la carte, ou la moitié de l'écran pour une carte plus haute que l'écran */
    if (!x.isIntersecting || !h || (x.intersectionRatio < .5 && h < innerHeight / 2)) return arreter(el);
    if (!minuteries.has(el)) minuteries.set(el, setTimeout(function fini(){
      if (!el.isConnected) return arreter(el);
      if (document.hidden) return void minuteries.set(el, setTimeout(fini, DUREE));
      arreter(el); obs.unobserve(el); noter(el.dataset.vu); }, DUREE)); }), { threshold:[0, .1, .2, .3, .4, .5, .75, 1] });
  const suivre = () => document.querySelectorAll("article[data-vu]").forEach(el => { if (!suivies.has(el)) { suivies.add(el); obs.observe(el); } });
  let t = 0; new MutationObserver(() => { if (!t) t = setTimeout(() => { t = 0; suivre(); }, 200); }).observe(document.documentElement, { childList:true, subtree:true }); suivre();
  addEventListener("storage", e => { if (e.key === CLE) prevenir(); });
  addEventListener("pageshow", prevenir);
})();
