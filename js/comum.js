(function () {
const T_ = (s, v) => (window.T ? window.T(s, v) : v ? s.replace(/\{(\w+)\}/g, (_, k) => v[k]) : s);
function toast(msg) {
let t = document.querySelector(".toast");
if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
t.textContent = msg; t.classList.add("on");
clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 4200);
}
window.toastEsboco = toast;
const ZAP = "";
const linkZap = (a) => "https://wa.me/" + ZAP + "?text=" + encodeURIComponent(a.dataset.zap);
if (ZAP) document.querySelectorAll("[data-zap]").forEach((a) => { a.href = linkZap(a); a.target = "_blank"; a.rel = "noopener"; });
document.addEventListener("click", (ev) => {
const a = ev.target.closest("[data-zap]");
if (a) {
ev.preventDefault();
if (ZAP) open(linkZap(a), "_blank", "noopener");
else toast(T_("Site de demonstração: numa clínica real, esta mensagem iria direto para o WhatsApp. “{m}”", { m: a.dataset.zap }));
}
});
const fixoZap = document.querySelector(".zap-fixo");
if (fixoZap && "IntersectionObserver" in window) {
const vistos = new Set();
const io = new IntersectionObserver((ents) => {
for (const en of ents) en.isIntersecting ? vistos.add(en.target) : vistos.delete(en.target);
document.body.classList.toggle("cta-na-tela", vistos.size > 0);
}, { rootMargin: "0px 0px -60px 0px" });
document.querySelectorAll("[data-zap]:not(.zap-fixo)").forEach((a) => io.observe(a));
}
})();
(function () {
const els = document.querySelectorAll(".revela");
if (!els.length) return;
if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("visto")); return; }
document.documentElement.classList.add("js");
const io = new IntersectionObserver((es) => es.forEach((e) => {
if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); }
}), { rootMargin: "0px 0px -12% 0px" });
els.forEach((e) => io.observe(e));
})();
window.poeRaioX = (() => {
const mq = matchMedia("(max-width: 760px)"); let ult = null;
const poe = (fixo, on) => { ult = [fixo, on]; fixo.classList.toggle("escuro", on && !mq.matches); fixo.classList.toggle("noite", on && mq.matches); };
mq.addEventListener("change", () => { if (ult) poe(...ult); });
const ini = document.querySelector(".palco-fixo.escuro"); if (ini) poe(ini, true);
return poe;
})();
window.rolagemViva = (palco, limites) => {
if (!palco || !("ViewTimeline" in window) || !matchMedia("(max-width: 760px)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
const timeline = new ViewTimeline({ subject: palco, axis: "block" }), pc = (v) => "contain " + (v * 100).toFixed(3) + "%", fim = limites.length - 1;
const feitas = [];
const liga = (el, quadros, a, b) => feitas.push(el.animate(quadros, { timeline, rangeStart: pc(a), rangeEnd: pc(b), fill: "both", easing: "linear" }));
try {
palco.querySelectorAll(".bloco").forEach((el) => {
const i = +el.dataset.bloco, [a, b] = limites[i];
if (i === 0) liga(el, [{ opacity: 1, translate: "0 0" }, { opacity: 1, translate: "0 0", offset: 0.7 }, { opacity: 0, translate: "0 -32px" }], a, b);
else if (i === fim) liga(el, [{ opacity: 0, translate: "0 32px" }, { opacity: 1, translate: "0 0", offset: 0.08 }, { opacity: 1, translate: "0 0" }], a, b);
else liga(el, [{ opacity: 0, translate: "0 32px" }, { opacity: 1, translate: "0 10px", offset: 0.07 }, { opacity: 1, translate: "0 -10px", offset: 0.93 }, { opacity: 0, translate: "0 -32px" }], a, b);
});
palco.querySelectorAll(".barra-paradas span").forEach((el, j) => { if (limites[j + 1]) liga(el, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], ...limites[j + 1]); });
} catch (e) { feitas.forEach((a) => a.cancel()); return false; }
const zoom = () => {
const c = palco.querySelector(".r-canvas"); if (!c) return;
const q = [{ scale: 1, offset: 0 }];
limites.forEach(([a, b], i) => { if (!i) return; q.push({ scale: 1, offset: a }); if (i < fim) q.push({ scale: 1.05, offset: (a + b) / 2 }); });
q.push({ scale: 1, offset: 1 }); liga(c, q, 0, 1);
};
if (palco.querySelector(".vivo .r-canvas")) zoom(); else document.addEventListener("rosto-pronto", zoom, { once: true });
return true;
};
