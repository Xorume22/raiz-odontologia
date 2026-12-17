/* Páginas de tratamento: a primeira tela é a "coisa viva" (a pessoa mexe no rosto 3D);
   depois, 4 passos presos à rolagem. O rosto 3D (js/rosto3d.js) lê window.__rosto = {i, e} e window.__rostoQ. */
(function () {
  const POS = ["", "incisivo central", "incisivo lateral", "canino", "primeiro pré-molar", "segundo pré-molar", "primeiro molar", "segundo molar"];
  // FDI como a pessoa vê o próprio rosto de frente; no modelo, "E" é o lado esquerdo de quem olha (lado direito do paciente)
  const LADO = { Sup_E: [1, "de cima, lado direito"], Sup_D: [2, "de cima, lado esquerdo"], Inf_D: [3, "de baixo, lado esquerdo"], Inf_E: [4, "de baixo, lado direito"] };
  const info = (nome) => { const [, arco, l, n] = nome.match(/^(Sup|Inf)_([DE])(\d)$/); const [q, txt] = LADO[arco + "_" + l]; return { fdi: "" + q + n, nome: window.nomeDente ? nomeDente(q, +n) : POS[+n] + " " + txt }; };

  window.Passos = {
    info,
    /* lista em ordem numérica (FDI): 11–17 e 21–27 em cima, 31–37 e 41–47 embaixo.
       Quadrante 1 = Sup_E, 2 = Sup_D, 3 = Inf_D, 4 = Inf_E (no modelo, "E" é o lado direito do paciente) */
    ordemNumerica() {
      const o = [];
      for (const [arco, k] of [["Sup_E", 1], ["Sup_D", 2], ["|"], ["Inf_D", 3], ["Inf_E", 4]]) {
        if (arco === "|") { o.push("|"); continue; }
        for (let n = 1; n <= 7; n++) o.push(arco + n);
      }
      return o;
    },
    /* i: qual câmera/estado do 3D usar (2 aparelho, 3 lentes, 4 canal); estadoDe(k, q) devolve o estado; qHero: giro da câmera na primeira tela */
    liga({ i, estadoDe, topo = 0.2, n = 4, qHero = 0, escuro = (e) => !!e.raiox, aoTrocar }) {
      const palco = document.getElementById("palco"), fixo = document.getElementById("palcoFixo");
      const blocos = [...palco.querySelectorAll(".bloco")], barras = [...palco.querySelectorAll(".barra-paradas span")];
      const passo = (1 - topo) / n;
      let chave = "";
      function tick() {
        const r = palco.getBoundingClientRect(), total = palco.offsetHeight - innerHeight;
        const p = Math.min(1, Math.max(0, -r.top / total));
        let k = 0, q = 0;
        if (p >= topo) { k = Math.min(n, 1 + Math.floor((p - topo) / passo)); q = Math.min(1, (p - topo - (k - 1) * passo) / passo); }
        barras.forEach((b, j) => b.style.setProperty("--p", j + 1 < k ? 1 : j + 1 === k ? q : 0));
        const e = estadoDe(k, q);
        window.__rostoQ = k === 0 ? qHero : q;
        const nova = k + JSON.stringify(e);
        if (nova === chave) return;
        chave = nova;
        blocos.forEach((b) => b.classList.toggle("on", +b.dataset.bloco === k));
        fixo.classList.toggle("escuro", escuro(e));
        document.body.classList.toggle("marcando", k === 0);
        window.__rosto = { i, e };
        document.dispatchEvent(new Event("rosto"));
        aoTrocar && aoTrocar(k, q, e);
      }
      // um cálculo por quadro, no máximo (o celular dispara vários eventos de rolagem no mesmo quadro)
      let pedido = 0;
      addEventListener("scroll", () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; tick(); }); }, { passive: true });
      addEventListener("resize", tick);
      tick();
      return { atualiza() { chave = ""; tick(); } };
    },

    /* lista de dentes (odontograma) ligada ao 3D: tocar no número ou no dente marca; passar o mouse acende */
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

    /* grupo de botões em que só um fica ligado (aria-pressed) */
    troca(grupo, aoEscolher) {
      const bs = [...grupo.querySelectorAll("button")];
      bs.forEach((b) => b.addEventListener("click", () => {
        bs.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        aoEscolher(b.dataset.valor, b);
      }));
    },
  };
})();
