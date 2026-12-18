/* Escolha da língua: quem está em inglês ou espanhol baixa antes o dicionário (js/idiomas-dic.js) e este arquivo roda de novo.
   Quem lê em português não baixa os 160 KB de tradução. */
(function () {
  if (window.__DIC) return;
  let l = new URLSearchParams(location.search).get("lang");
  try { if (!l) l = localStorage.getItem("raiz-lang"); } catch (e) {}
  if (l === "en" || l === "es") { window.__DIC = "baixando"; document.write('<script src="js/idiomas-dic.js?v=20261218c"><\/script><script src="js/idiomas.js?v=20261218c"><\/script>'); }
})();
if (window.__DIC !== "baixando") {
/* Três línguas: português (original), inglês e espanhol.
   A página é escrita em português; este script troca os textos pelo dicionário abaixo.
   - Textos fixos: troca pelo texto exato (sem espaços extras) e pelos atributos aria-label, alt, title e data-zap.
   - Textos montados pelos scripts: os scripts chamam T("texto {var}", {var}).
   - Escolha salva no navegador (localStorage "raiz-lang"); ?lang=en também funciona.
   Espanhol com "tú", como o "você" do português. */
(function () {
  const LINGUAS = ["pt", "en", "es"];
  const daUrl = new URLSearchParams(location.search).get("lang");
  let lang = "pt";
  try { lang = localStorage.getItem("raiz-lang") || "pt"; } catch (e) {}
  if (LINGUAS.includes(daUrl)) { lang = daUrl; try { localStorage.setItem("raiz-lang", lang); } catch (e) {} }
  if (!LINGUAS.includes(lang)) lang = "pt";
  const idx = LINGUAS.indexOf(lang);

  // [português, inglês, espanhol]
  const D = Array.isArray(window.__DIC) ? window.__DIC : [];
  const mapa = new Map(D.map((r) => [r[0], r]));

  // T("texto {x}", {x: ...}): devolve o texto na língua escolhida, com as variáveis no lugar
  const T = (s, v) => {
    let r = idx && mapa.has(s) ? mapa.get(s)[idx] : s;
    if (v) r = r.replace(/\{(\w+)\}/g, (_, k) => (v[k] != null ? v[k] : ""));
    return r;
  };

  // nome do dente pela numeração FDI (quadrante 1 a 4, dente 1 a 7)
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

  // seletor PT · EN · ES no cabeçalho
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
  // o que outros scripts desenham depois do carregamento (ilustração, menu)
  document.addEventListener("DOMContentLoaded", () => traduz(document.body));
})();

// barra do topo: transparente sobre o palco 3D; com fundo quando texto passa por baixo dela
(() => {
  const barra = document.querySelector(".barra"); if (!barra) return;
  let pedido = false;
  const confere = () => {
    pedido = false;
    const y = barra.offsetHeight / 2;
    const el = document.elementsFromPoint(innerWidth * 0.5, y).find((e) => !barra.contains(e));
    document.body.classList.toggle("barra-solida", !(el && el.closest(".palco-fixo")));
    // no celular o botão fixo de agendar cobria os botões do palco 3D: some enquanto o palco ocupa o pé da tela (o palco tem os seus)
    const pe = document.elementsFromPoint(innerWidth * 0.5, innerHeight - 40).find((e) => !e.closest(".zap-fixo"));
    document.body.classList.toggle("pe-no-palco", !!(pe && pe.closest(".palco-fixo")));
  };
  addEventListener("scroll", () => { if (!pedido) { pedido = true; requestAnimationFrame(confere); } }, { passive: true });
  addEventListener("resize", confere); confere();
})();

// (o rosto 3D do celular não encolhe mais para o texto caber: agora é o fundo da tela inteira e o texto fica por cima,
//  e o enquadramento do espaço livre é feito em js/rosto3d.js)
}
