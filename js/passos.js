(function () {
const POS = ["", "incisivo central", "incisivo lateral", "canino", "primeiro pré-molar", "segundo pré-molar", "primeiro molar", "segundo molar"];
const LADO = { Sup_E: [1, "de cima, lado direito"], Sup_D: [2, "de cima, lado esquerdo"], Inf_D: [3, "de baixo, lado esquerdo"], Inf_E: [4, "de baixo, lado direito"] };
const info = (nome) => { const [, arco, l, n] = nome.match(/^(Sup|Inf)_([DE])(\d)$/); const [q, txt] = LADO[arco + "_" + l]; return { fdi: "" + q + n, nome: window.nomeDente ? nomeDente(q, +n) : POS[+n] + " " + txt }; };
window.Passos = {
info,
ordemNumerica() {
const o = [];
for (const [arco, k] of [["Sup_E", 1], ["Sup_D", 2], ["|"], ["Inf_D", 3], ["Inf_E", 4]]) {
if (arco === "|") { o.push("|"); continue; }
for (let n = 1; n <= 7; n++) o.push(arco + n);
}
return o;
},
liga({ i, estadoDe, topo = 0.2, n = 4, qHero = 0, escuro = (e) => !!e.raiox, aoTrocar }) {
const palco = document.getElementById("palco"), fixo = document.getElementById("palcoFixo");
const blocos = [...palco.querySelectorAll(".bloco")], barras = [...palco.querySelectorAll(".barra-paradas span")];
const passo = (1 - topo) / n;
let chave = "";
const viva = window.rolagemViva && rolagemViva(palco, Array.from({ length: n + 1 }, (_, k) => (k ? [topo + (k - 1) * passo, topo + k * passo] : [0, topo])));
function tick() {
const r = palco.getBoundingClientRect(), total = palco.offsetHeight - innerHeight;
const p = Math.min(1, Math.max(0, -r.top / total));
let k = 0, q = 0;
if (p >= topo) { k = Math.min(n, 1 + Math.floor((p - topo) / passo)); q = Math.min(1, (p - topo - (k - 1) * passo) / passo); }
if (!viva) barras.forEach((b, j) => b.style.setProperty("--p", j + 1 < k ? 1 : j + 1 === k ? q : 0));
const e = estadoDe(k, q);
window.__rostoQ = k === 0 ? qHero : q;
const nova = k + JSON.stringify(e);
if (nova === chave) return;
chave = nova;
blocos.forEach((b) => b.classList.toggle("on", +b.dataset.bloco === k));
poeRaioX(fixo, escuro(e));
document.body.classList.toggle("marcando", k === 0);
window.__rosto = { i, e };
document.dispatchEvent(new Event("rosto"));
aoTrocar && aoTrocar(k, q, e);
}
let pedido = 0;
addEventListener("scroll", () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; tick(); }); }, { passive: true });
addEventListener("resize", tick);
tick();
return { atualiza() { chave = ""; tick(); } };
},
odonto(el) {
const ordem = Passos.ordemNumerica();
const botoes = {};
const avisa = (tipo, d) => () => document.dispatchEvent(new CustomEvent(tipo, { detail: d }));
for (const nome of ordem) {
if (nome === "|") { const s = document.createElement("span"); s.className = "linha-meio"; s.setAttribute("aria-hidden", "true"); el.append(s); continue; }
const d = info(nome), b = document.createElement("button");
b.type = "button"; b.textContent = d.fdi; b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", d.fdi + ", " + d.nome);
b.addEventListener("click", avisa("marca-dente", nome));
b.addEventListener("mouseenter", avisa("acende-dente", nome)); b.addEventListener("focus", avisa("acende-dente", nome));
b.addEventListener("mouseleave", avisa("acende-dente", null)); b.addEventListener("blur", avisa("acende-dente", null));
botoes[nome] = b; el.append(b);
}
document.addEventListener("dentes", (ev) => { for (const [n, b] of Object.entries(botoes)) b.setAttribute("aria-pressed", String(ev.detail.includes(n))); });
document.addEventListener("dente-sobre", (ev) => { for (const [n, b] of Object.entries(botoes)) b.classList.toggle("sobre", n === ev.detail); });
return ordem.filter((n) => n !== "|");
},
troca(grupo, aoEscolher) {
const bs = [...grupo.querySelectorAll("button")];
bs.forEach((b) => b.addEventListener("click", () => {
bs.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
aoEscolher(b.dataset.valor, b);
}));
},
};
})();
