(function () {
if (window.__DIC) return;
let l = new URLSearchParams(location.search).get("lang");
try { if (!l) l = localStorage.getItem("raiz-lang"); } catch (e) {}
if (l === "en" || l === "es") { window.__DIC = "baixando"; document.write('<script src="js/idiomas-dic.js?v=20261224k"><\/script><script src="js/idiomas.js?v=20261224k"><\/script>'); }
})();
if (window.__DIC !== "baixando") {
(function () {
const LINGUAS = ["pt", "en", "es"];
const daUrl = new URLSearchParams(location.search).get("lang");
let lang = "pt";
try { lang = localStorage.getItem("raiz-lang") || "pt"; } catch (e) {}
if (LINGUAS.includes(daUrl)) { lang = daUrl; try { localStorage.setItem("raiz-lang", lang); } catch (e) {} }
if (!LINGUAS.includes(lang)) lang = "pt";
const idx = LINGUAS.indexOf(lang);
const D = Array.isArray(window.__DIC) ? window.__DIC : [];
const mapa = new Map(D.map((r) => [r[0], r]));
const T = (s, v) => {
let r = idx && mapa.has(s) ? mapa.get(s)[idx] : s;
if (v) r = r.replace(/\{(\w+)\}/g, (_, k) => (v[k] != null ? v[k] : ""));
return r;
};
const POS = [
["", "incisivo central", "incisivo lateral", "canino", "primeiro pré-molar", "segundo pré-molar", "primeiro molar", "segundo molar"],
["", "central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar"],
["", "incisivo central", "incisivo lateral", "canino", "primer premolar", "segundo premolar", "primer molar", "segundo molar"],
];
const LADO = [
["", "de cima, lado direito", "de cima, lado esquerdo", "de baixo, lado esquerdo", "de baixo, lado direito"],
["", "upper right", "upper left", "lower left", "lower right"],
["", "superior derecho", "superior izquierdo", "inferior izquierdo", "inferior derecho"],
];
const nomeDente = (q, n) => (idx === 1 ? LADO[1][q] + " " + POS[1][n] : POS[idx][n] + " " + LADO[idx][q]);
const ATRIBUTOS = ["aria-label", "alt", "title", "placeholder", "data-zap"];
function chave(t) { return t.replace(/\s+/g, " ").trim(); }
function traduz(raiz) {
if (!idx || !raiz) return;
const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
let n;
while ((n = w.nextNode())) {
const p = n.parentElement;
if (!p || p.closest("script, style")) continue;
const k = chave(n.nodeValue);
if (k && mapa.has(k)) n.nodeValue = n.nodeValue.match(/^\s*/)[0] + mapa.get(k)[idx] + n.nodeValue.match(/\s*$/)[0];
}
raiz.querySelectorAll("[" + ATRIBUTOS.join("],[") + "]").forEach((el) => {
for (const a of ATRIBUTOS) {
const v = el.getAttribute(a);
if (v && mapa.has(chave(v))) el.setAttribute(a, mapa.get(chave(v))[idx]);
}
});
}
function seletor() {
const acoes = document.querySelector(".barra .acoes");
if (!acoes || acoes.querySelector(".idiomas")) return;
const g = document.createElement("div");
g.className = "idiomas"; g.setAttribute("role", "group"); g.setAttribute("aria-label", ["Idioma", "Language", "Idioma"][idx]);
const NOMES = ["Português", "English", "Español"];
LINGUAS.forEach((l, i) => {
const b = document.createElement("button");
b.type = "button"; b.textContent = l.toUpperCase(); b.lang = ["pt-BR", "en", "es"][i];
b.setAttribute("aria-label", NOMES[i]); b.setAttribute("aria-pressed", String(l === lang));
b.addEventListener("click", () => {
if (l === lang) return;
try { localStorage.setItem("raiz-lang", l); } catch (e) {}
const u = new URL(location.href);
u.searchParams.set("lang", l);
location.href = u.toString();
});
g.append(b);
});
acoes.prepend(g);
}
window.LANG = lang;
window.T = T;
window.nomeDente = nomeDente;
document.documentElement.lang = ["pt-BR", "en", "es"][idx];
if (idx) document.title = T(document.title);
traduz(document.body);
seletor();
document.addEventListener("DOMContentLoaded", () => traduz(document.body));
})();
(() => {
const barra = document.querySelector(".barra"); if (!barra) return;
const palco = document.querySelector(".palco-fixo");
let pedido = false, antes = [];
const confere = () => {
pedido = false;
const y = barra.offsetHeight / 2, r = palco && palco.getBoundingClientRect(), noPalco = (v) => !!r && r.top <= v && r.bottom > v;
const topo = noPalco(y), pe = noPalco(innerHeight - 40);
if (topo === antes[0] && pe === antes[1]) return;
antes = [topo, pe];
document.body.classList.toggle("barra-solida", !topo);
document.body.classList.toggle("pe-no-palco", pe);
};
addEventListener("scroll", () => { if (!pedido) { pedido = true; requestAnimationFrame(confere); } }, { passive: true });
addEventListener("resize", confere); document.addEventListener("carga-fechou", confere); confere();
})();
}
