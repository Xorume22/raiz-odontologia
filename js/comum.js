/* Esboço do rosto em 2D (SVG). No site real, este lugar é do rosto 3D de porcelana feito no Blender.
   O rosto tem os dentes por dentro. Cada tratamento é um "estado" do mesmo modelo. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const CX = 300, NECK_UP = 150, NECK_LO = 310;
  // arcada desenhada em coordenadas próprias e encaixada dentro do rosto
  const ARC = { s: 0.75, tx: 75, ty: 262 };
  const UP = [{ w: 46, h: 84, r: 78 }, { w: 38, h: 72, r: 70 }, { w: 36, h: 86, r: 92 }, { w: 32, h: 68, r: 72 }, { w: 30, h: 64, r: 68 }];
  const LO = [{ w: 30, h: 60, r: 66 }, { w: 33, h: 62, r: 68 }, { w: 36, h: 72, r: 84 }, { w: 34, h: 62, r: 72 }, { w: 32, h: 58, r: 70 }];
  let uid = 0;

  function el(n, a, p) {
    const e = document.createElementNS(NS, n);
    for (const k in a) e.setAttribute(k, a[k]);
    if (p) p.appendChild(e);
    return e;
  }
  const grad = (defs, id, cores, radial) => {
    const g = el(radial ? "radialGradient" : "linearGradient", radial ? { id, cx: "50%", cy: "42%", r: "62%" } : { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    cores.forEach(([o, c, op]) => el("stop", { offset: o, "stop-color": c, "stop-opacity": op == null ? 1 : op }, g));
  };

  function layout(set) {
    const out = [];
    for (const s of [-1, 1]) {
      let x = s > 0 ? CX + 1 : CX - 1;
      set.forEach((t, k) => {
        const f = 1 - k * 0.07, w = t.w * f, x0 = s > 0 ? x : x - w;
        out.push({ id: (s > 0 ? "+" : "-") + k, k, x: x0, w, h: t.h * (1 - k * 0.03), r: t.r * 0.8, cx: x0 + w / 2, luz: 1 - k * 0.04 });
        x = s > 0 ? x + w + 2 : x - w - 2;
      });
    }
    return out;
  }
  function coroa(t, top, desce) {
    const { x, w, h } = t, r = w * 0.38, ins = w * 0.12;
    if (desce) {
      const b = top + h;
      return `M${x + ins},${top} L${x + w - ins},${top} Q${x + w},${top + h * 0.25} ${x + w},${top + h * 0.55} L${x + w},${b - r} Q${x + w},${b} ${x + w - r},${b} L${x + r},${b} Q${x},${b} ${x},${b - r} L${x},${top + h * 0.55} Q${x},${top + h * 0.25} ${x + ins},${top} Z`;
    }
    const b = top, t2 = top - h;
    return `M${x + ins},${b} L${x + w - ins},${b} Q${x + w},${b - h * 0.25} ${x + w},${b - h * 0.55} L${x + w},${t2 + r} Q${x + w},${t2} ${x + w - r},${t2} L${x + r},${t2} Q${x},${t2} ${x},${t2 + r} L${x},${b - h * 0.55} Q${x},${b - h * 0.25} ${x + ins},${b} Z`;
  }
  const raiz = (t, neck, sobe) => { const { x, w, r } = t, tip = neck + (sobe ? -1 : 1) * r; return `M${x + w * 0.16},${neck} Q${x + w * 0.26},${tip} ${x + w / 2},${tip} Q${x + w * 0.74},${tip} ${x + w * 0.84},${neck} Z`; };
  const ext = (teeth) => [Math.min(...teeth.map((t) => t.x)) - 26, Math.max(...teeth.map((t) => t.x + t.w)) + 26];
  function gengiva(teeth, neck, sobe) {
    const d = sobe ? 1 : -1, borda = sobe ? 70 : 392, [a, b] = ext(teeth);
    let p = `M${a + 30},${borda} L${b - 30},${borda} Q${b},${borda} ${b},${borda + d * 30} L${b},${neck + d * 2} `;
    teeth.slice().sort((p1, q) => q.x - p1.x).forEach((t) => { p += `L${t.x + t.w + 1},${neck + d * 14} Q${t.cx},${neck - d * 16} ${t.x - 1},${neck + d * 14} `; });
    return p + `L${a},${neck + d * 2} L${a},${borda + d * 30} Q${a},${borda} ${a + 30},${borda} Z`;
  }

  // osso de escultura: maxila (em cima) e mandíbula (embaixo), com a borda recortada nos dentes
  function ossoEsc(teeth, neck, sobe) {
    const [a, b] = ext(teeth), ord = teeth.slice().sort((p1, q) => q.x - p1.x);
    let p;
    if (sobe) {
      p = `M${a - 6},${neck - 4} C${a - 16},90 ${a + 10},34 ${a + 60},30 L${CX - 26},22 Q${CX},38 ${CX + 26},22 L${b - 60},30 C${b - 10},34 ${b + 16},90 ${b + 6},${neck - 4} `;
      ord.forEach((t) => { p += `L${t.x + t.w + 1},${neck + 6} Q${t.cx},${neck - 22} ${t.x - 1},${neck + 6} `; });
    } else {
      p = `M${a - 6},${neck + 4} C${a - 16},380 ${a + 40},440 ${CX},452 C${b - 40},440 ${b + 16},380 ${b + 6},${neck + 4} `;
      ord.forEach((t) => { p += `L${t.x + t.w + 1},${neck - 6} Q${t.cx},${neck + 22} ${t.x - 1},${neck - 6} `; });
    }
    return p + "Z";
  }
  const ramo = (a, b) => [
    `M${a + 4},400 C${a - 30},360 ${a - 44},260 ${a - 36},180 Q${a - 30},166 ${a - 16},172 C${a - 18},240 ${a - 6},300 ${a + 14},330 Z`,
    `M${b - 4},400 C${b + 30},360 ${b + 44},260 ${b + 36},180 Q${b + 30},166 ${b + 16},172 C${b + 18},240 ${b + 6},300 ${b - 14},330 Z`,
  ];

  // lábios: mesma estrutura de caminho nos três estados, para a transição ser suave
  const LAB = {
    fechado: { cw: 100, cy: 440, upTop: 421, upBot: 441, loTop: 441, loBot: 478 },
    entreaberto: { cw: 104, cy: 440, upTop: 418, upBot: 433, loTop: 462, loBot: 494 },
    sorriso: { cw: 124, cy: 418, upTop: 392, upBot: 404, loTop: 458, loBot: 488 },
  };
  function labios(n) {
    const { cw, cy, upTop, upBot, loTop, loBot } = LAB[n] || LAB.fechado, L = CX - cw, R = CX + cw;
    return {
      sup: `M${L},${cy} Q${CX - cw * 0.45},${upTop - 8} ${CX},${upTop + 4} Q${CX + cw * 0.45},${upTop - 8} ${R},${cy} Q${CX},${upBot * 2 - cy} ${L},${cy} Z`,
      inf: `M${L},${cy} Q${CX},${loTop * 2 - cy} ${R},${cy} Q${CX},${loBot * 2 - cy} ${L},${cy} Z`,
      boca: `M${L},${cy} Q${CX},${upBot * 2 - cy} ${R},${cy} Q${CX},${loTop * 2 - cy} ${L},${cy} Z`,
    };
  }
  const ROSTO = "M58,-30 L542,-30 C554,190 548,370 512,494 C474,612 400,692 300,704 C200,692 126,612 88,494 C52,370 46,190 58,-30 Z";

  function cria(alvo, opts = {}) {
    const n = ++uid, ID = (s) => s + n, URL = (s) => `url(#${s}${n})`;
    const up = layout(UP), lo = layout(LO);
    const svg = el("svg", { viewBox: "0 0 600 700", class: "rosto", role: "img", "aria-label": "Ilustração: rosto em porcelana com os dentes por dentro" });
    const defs = el("defs", {}, svg);
    grad(defs, ID("esmalte"), [["0", "#FFFDF8"], ["1", "#E8E0D0"]]);
    grad(defs, ID("amarelo"), [["0", "#F1E3BE"], ["1", "#D9C08E"]]);
    grad(defs, ID("faceta"), [["0", "#FFFFFF"], ["1", "#EEF0F2"]]);
    grad(defs, ID("gengiva"), [["0", "#E9B8B2"], ["1", "#D9958F"]]);
    grad(defs, ID("pele"), [["0", "#F8F1E6"], ["0.6", "#EADFCD"], ["1", "#D6C6AE"]], true);
    grad(defs, ID("ossoG"), [["0", "#F6F0E4"], ["0.55", "#EBE1CF"], ["1", "#D6C7AC"]]);
    grad(defs, ID("labio"), [["0", "#DDB5A4"], ["1", "#C69482"]]);
    const brilho = el("filter", { id: ID("brilho"), x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
    el("feGaussianBlur", { stdDeviation: "3", result: "b" }, brilho);
    const mg = el("feMerge", {}, brilho); el("feMergeNode", { in: "b" }, mg); el("feMergeNode", { in: "SourceGraphic" }, mg);
    const suave = el("filter", { id: ID("suave"), x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
    el("feGaussianBlur", { stdDeviation: "14" }, suave);
    const bordaLente = el("filter", { id: ID("bordaLente") }, defs);
    el("feGaussianBlur", { stdDeviation: "6" }, bordaLente);

    // máscara da pele: tudo visível, menos a lente e a abertura da boca
    const mask = el("mask", { id: ID("mascara"), maskUnits: "userSpaceOnUse", x: -100, y: -100, width: 800, height: 900 }, defs);
    el("rect", { x: -100, y: -100, width: 800, height: 900, fill: "#fff" }, mask);
    const lente = el("circle", { cx: 300, cy: 440, r: 0, fill: "#000", filter: URL("bordaLente"), class: "lente" }, mask);
    const furo = el("path", { class: "furo", fill: "#000" }, mask);

    const cam = el("g", { class: "camera" }, svg);
    const flut = el("g", { class: "flutua" }, cam);

    // ---- por dentro: fundo + arcadas ----
    const dentro = el("g", { class: "dentro" }, flut);
    el("path", { d: ROSTO, class: "fundo-dentro" }, dentro);
    el("ellipse", { cx: 300, cy: 446, rx: 118, ry: 46, class: "boca-funda" }, dentro);
    const arc = el("g", { class: "arcadas", transform: `translate(${ARC.tx} ${ARC.ty}) scale(${ARC.s})` }, dentro);
    const cima = el("g", { class: "arcada cima" }, arc), baixo = el("g", { class: "arcada baixo" }, arc);

    function arcada(grupo, teeth, neck, sobe, pref) {
      const [a, b] = ext(teeth);
      el("rect", { class: "osso", x: a, y: sobe ? 62 : 300, width: b - a, height: 96, rx: 24 }, grupo);
      const raizes = el("g", {}, grupo);
      if (!sobe) ramo(a, b).forEach((d) => el("path", { class: "osso-esc", d, fill: URL("ossoG") }, grupo));
      el("path", { class: "osso-esc", d: ossoEsc(teeth, neck, sobe), fill: URL("ossoG") }, grupo);
      const dentes = el("g", { class: "dentes" }, grupo);
      teeth.forEach((t) => {
        const id = pref + t.id;
        el("path", { class: "raiz", d: raiz(t, neck, sobe) }, raizes);
        const g = el("g", { class: "dente", "data-id": id, style: `--luz:${t.luz}` }, dentes);
        el("path", { class: "coroa", d: coroa(t, neck, sobe), fill: URL("esmalte") }, g);
        el("path", { class: "canal", d: `M${t.cx},${neck + (sobe ? -1 : 1) * (t.r - 10)} L${t.cx},${neck + (sobe ? 1 : -1) * t.h * 0.45}` }, g);
        if (t.k <= 3) { // bráquete do aparelho
          const by = neck + (sobe ? 1 : -1) * t.h * 0.55;
          el("rect", { class: "braquete", x: t.cx - 7, y: by - 6, width: 14, height: 12, rx: 2 }, g);
        }
      });
      return { dentes };
    }
    const A = arcada(cima, up, NECK_UP, true, "u");
    arcada(baixo, lo, NECK_LO, false, "l");

    const tI = up.find((t) => t.id === "+3");
    const imp = el("g", { class: "implante" }, cima);
    const iw = tI.w * 0.42, ix = tI.cx - iw / 2, itop = NECK_UP - 62;
    el("rect", { x: ix, y: itop, width: iw, height: 62, rx: 3, class: "pino" }, imp);
    for (let y = itop + 6; y < NECK_UP - 2; y += 7) el("line", { x1: ix - 2, x2: ix + iw + 2, y1: y, y2: y + 3, class: "rosca" }, imp);
    el("rect", { x: tI.cx - iw * 0.35, y: NECK_UP - 2, width: iw * 0.7, height: 12, rx: 2, class: "pilar" }, imp);
    el("path", { class: "coroa-nova", d: coroa(tI, NECK_UP, true), fill: URL("faceta") }, A.dentes);

    // fios do aparelho (retos: puxam os dentes até eles)
    const fio = (teeth, neck, sobe) => { const f = teeth.filter((t) => t.k <= 3), y = neck + (sobe ? 1 : -1) * 38; return `M${Math.min(...f.map((t) => t.cx))},${y + 2} Q${CX},${y - (sobe ? -6 : 6)} ${Math.max(...f.map((t) => t.cx))},${y + 2}`; };
    el("path", { class: "fio", d: fio(up, NECK_UP, true) }, cima);
    el("path", { class: "fio", d: fio(lo, NECK_LO, false) }, baixo);
    const fr = lo.filter((t) => t.k <= 2);
    const px0 = Math.min(...fr.map((t) => t.x)) - 4, px1 = Math.max(...fr.map((t) => t.x + t.w)) + 4;
    el("rect", { x: px0, y: NECK_LO - 80, width: px1 - px0, height: 86, rx: 16, class: "placa" }, baixo);
    el("path", { class: "gengiva", d: gengiva(up, NECK_UP, true), fill: URL("gengiva") }, cima);
    el("path", { class: "gengiva", d: gengiva(lo, NECK_LO, false), fill: URL("gengiva") }, baixo);

    // ---- a pele (escultura) ----
    const pele = el("g", { class: "pele", mask: URL("mascara") }, flut);
    el("path", { d: ROSTO, fill: URL("pele"), class: "pele-base" }, pele);
    const sombra = el("g", { class: "sombras", filter: URL("suave") }, pele);
    el("ellipse", { cx: 120, cy: 360, rx: 70, ry: 150, fill: "#B9A48A", opacity: 0.35 }, sombra);
    el("ellipse", { cx: 480, cy: 360, rx: 70, ry: 150, fill: "#B9A48A", opacity: 0.35 }, sombra);
    el("ellipse", { cx: 300, cy: 330, rx: 46, ry: 16, fill: "#A89176", opacity: 0.45 }, sombra);
    el("ellipse", { cx: 300, cy: 520, rx: 70, ry: 18, fill: "#A89176", opacity: 0.35 }, sombra);
    el("ellipse", { cx: 300, cy: 600, rx: 90, ry: 40, fill: "#FFF8EE", opacity: 0.6 }, sombra);
    el("ellipse", { cx: 300, cy: 200, rx: 26, ry: 90, fill: "#FFF8EE", opacity: 0.7 }, sombra);
    const tr = el("g", { class: "tracos" }, pele);
    el("path", { d: "M140,40 Q200,22 262,44" }, tr); el("path", { d: "M338,44 Q400,22 460,40" }, tr);
    el("path", { d: "M150,104 Q202,128 252,104", class: "olho" }, tr); el("path", { d: "M348,104 Q398,128 450,104", class: "olho" }, tr);
    el("path", { d: "M158,92 Q202,82 246,94", class: "palpebra" }, tr); el("path", { d: "M354,94 Q398,82 442,92", class: "palpebra" }, tr);
    el("path", { d: "M276,70 Q270,190 254,282", class: "palpebra" }, tr);
    el("path", { d: "M250,296 Q240,316 262,322 Q282,334 300,330 Q318,334 338,322 Q360,316 350,296", class: "nariz" }, tr);
    el("ellipse", { cx: 280, cy: 318, rx: 9, ry: 4, class: "narina" }, tr); el("ellipse", { cx: 320, cy: 318, rx: 9, ry: 4, class: "narina" }, tr);
    el("path", { d: "M290,338 L292,416 M310,338 L308,416", class: "palpebra" }, tr);
    el("path", { d: "M228,356 Q196,420 202,470 M372,356 Q404,420 398,470", class: "palpebra" }, tr);
    const labSup = el("path", { class: "labio", fill: URL("labio") }, pele);
    const labInf = el("path", { class: "labio", fill: URL("labio") }, pele);

    // marca "Ilustração"
    const leg = el("text", { x: 576, y: 684, "text-anchor": "end", class: "legenda" }, svg);
    leg.textContent = "Ilustração";

    alvo.appendChild(svg);
    const q = (s) => svg.querySelectorAll(s);
    const frente = ["u-0", "u+0", "u-1", "u+1", "u-2", "u+2"];
    const tortos = {
      "u-0": "rotate(-7deg) translate(-2px,3px)", "u+0": "rotate(6deg) translate(3px,-2px)", "u-1": "rotate(9deg) translate(5px,4px)", "u+1": "rotate(-8deg) translate(-4px,5px)",
      "l-0": "rotate(-9deg) translate(-3px,4px)", "l+0": "rotate(7deg) translate(2px,-2px)", "l-1": "rotate(10deg) translate(4px,6px)", "l+1": "rotate(-8deg) translate(-4px,3px)", "l-2": "rotate(-4deg)", "l+2": "rotate(5deg)",
    };
    const regioes = { perdi: ["u+3"], alinhar: Object.keys(tortos), cor: frente, dor: ["l+3"] };

    let lenteOn = false, alvoLente = [300, 440], posLente = [300, 440], raioL = 0, raioAlvo = 0, tLente = 0, mexeu = 0;
    function setLabios(nome) {
      const p = labios(nome);
      labSup.style.d = `path("${p.sup}")`; labInf.style.d = `path("${p.inf}")`; furo.style.d = `path("${p.boca}")`;
    }

    function estado(e = {}) {
      const c = svg.classList;
      ["falta", "raiox", "implante", "plano", "coroa", "placa", "amarelo", "facetas", "canal", "braquete", "fio", "translucida", "osso", "sempele", "semgengiva"].forEach((k) => c.toggle("e-" + k, !!e[k]));
      q(".dente").forEach((d) => {
        const id = d.dataset.id;
        d.style.transform = e.torto && tortos[id] ? tortos[id] : "";
        d.classList.toggle("frente", frente.includes(id));
        d.classList.toggle("alvo-canal", id === "l+3");
        d.classList.toggle("alvo-implante", id === "u+3");
      });
      const reg = e.destaque ? regioes[e.destaque] : null;
      c.toggle("e-destaque", !!reg);
      q(".dente").forEach((d) => d.classList.toggle("aceso", !!reg && reg.includes(d.dataset.id)));
      setLabios(e.labios || "fechado");
      lenteOn = !!e.lente; raioAlvo = lenteOn ? 92 : 0;
      ligaLaco();
      foco(e.foco || "geral");
    }

    // câmera: anima o recorte (viewBox)
    const FOCOS = { ossos: [300, 440, 1.25], geral: [300, 350, 1], boca: [300, 450, 1.5], perdi: [392, 410, 1.9], alinhar: [300, 455, 1.75], cor: [300, 440, 1.8], dor: [372, 470, 1.65] };
    const W = 600, H = 700;
    let vb = [0, 0, W, H], anim = 0;
    const calma = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function foco(nome) {
      const [x, y, s] = FOCOS[nome] || FOCOS.geral;
      const alvoVb = [x - W / s / 2, y - H / s / 2, W / s, H / s];
      const de = vb.slice(), t0 = performance.now(), dur = calma ? 0 : 1100;
      cancelAnimationFrame(anim);
      const passo = (agora) => {
        const k = dur ? Math.min(1, (agora - t0) / dur) : 1;
        const ez = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        vb = de.map((v, i) => v + (alvoVb[i] - v) * ez);
        svg.setAttribute("viewBox", vb.map((v) => v.toFixed(2)).join(" "));
        if (k < 1) anim = requestAnimationFrame(passo);
      };
      anim = requestAnimationFrame(passo);
    }

    // lente de raio-X: segue o mouse; parada, passeia sozinha em volta da boca
    if (opts.mouse !== false) {
      svg.addEventListener("pointermove", (ev) => {
        const m = svg.getScreenCTM(); if (!m) return;
        const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
        alvoLente = [p.x, p.y]; mexeu = performance.now();
      });
      if (!calma) window.addEventListener("pointermove", (ev) => {
        alvo.style.setProperty("--rx", ((ev.clientY / innerHeight - 0.5) * -6).toFixed(2) + "deg");
        alvo.style.setProperty("--ry", ((ev.clientX / innerWidth - 0.5) * 10).toFixed(2) + "deg");
      });
    }
    // o laço só roda enquanto a lente está aberta (ou fechando): parado, não gasta quadro nenhum
    let rodando = false;
    function laco(t) {
      if (performance.now() - mexeu > 1600) { tLente = t / 1000; alvoLente = [300 + Math.cos(tLente * 0.7) * 90, 430 + Math.sin(tLente * 1.1) * 40]; }
      posLente = posLente.map((v, i) => v + (alvoLente[i] - v) * 0.12);
      raioL += (raioAlvo - raioL) * 0.12;
      lente.setAttribute("cx", posLente[0].toFixed(1)); lente.setAttribute("cy", posLente[1].toFixed(1)); lente.setAttribute("r", Math.max(0, raioL).toFixed(1));
      rodando = lenteOn || raioL > 0.5;
      if (rodando) requestAnimationFrame(laco); else lente.setAttribute("r", "0");
    }
    function ligaLaco() { if (!rodando && (lenteOn || raioL > 0.5)) { rodando = true; requestAnimationFrame(laco); } }

    estado(opts.estado || {});
    return { svg, estado };
  }

  window.Maxilar = { cria };
})();

/* Comum às páginas do esboço: menu, notas e "WhatsApp" de mentira */
(function () {
  // textos passam por window.T (js/idiomas.js) quando a página tem as três línguas
  const T_ = (s, v) => (window.T ? window.T(s, v) : v ? s.replace(/\{(\w+)\}/g, (_, k) => v[k]) : s);
  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 4200);
  }
  window.toastEsboco = toast;
  // número do WhatsApp da clínica, só dígitos com DDI e DDD (ex.: 5511999999999). Vazio até a clínica mandar
  const ZAP = "";
  // com o número, cada botão vira um link de verdade (funciona com toque longo, nova aba e sem JavaScript na hora do clique)
  const linkZap = (a) => "https://wa.me/" + ZAP + "?text=" + encodeURIComponent(a.dataset.zap);
  if (ZAP) document.querySelectorAll("[data-zap]").forEach((a) => { a.href = linkZap(a); a.target = "_blank"; a.rel = "noopener"; });
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest("[data-zap]");
    if (a) {
      ev.preventDefault();
      if (ZAP) open(linkZap(a), "_blank", "noopener");   // a mensagem já traduzida (data-zap muda com o idioma)
      else toast(T_("Site de demonstração: numa clínica real, esta mensagem iria direto para o WhatsApp. “{m}”", { m: a.dataset.zap }));
    }
    const n = ev.target.closest("[data-nao-feita]");
    if (n) { ev.preventDefault(); toast(T_("Esta página ainda não existe no esboço. Ela segue o mesmo modelo da página do implante.")); }
  });

  // celular: o botão fixo do rodapé some enquanto outro botão de agendar está na tela
  // (na primeira tela apareciam dois "Agendar avaliação" quase colados)
  const fixoZap = document.querySelector(".zap-fixo");
  if (fixoZap && "IntersectionObserver" in window) {
    const vistos = new Set();
    const io = new IntersectionObserver((ents) => {
      for (const en of ents) en.isIntersecting ? vistos.add(en.target) : vistos.delete(en.target);
      document.body.classList.toggle("cta-na-tela", vistos.size > 0);
    }, { rootMargin: "0px 0px -60px 0px" });
    document.querySelectorAll("[data-zap]:not(.zap-fixo)").forEach((a) => io.observe(a));
  }

  const menu = document.getElementById("menu");
  const abre = document.querySelectorAll("[data-abre-menu]");
  if (menu) {
    const caixa = menu.querySelector(".menu-maxilar");
    const fig = document.getElementById("rosto3d");
    // com o rosto 3D ao vivo na página, ele mesmo entra no menu (o mesmo canvas, sem carregar de novo);
    // sem ele, fica o maxilar desenhado do esboço
    const vivo = () => fig && fig.querySelector(".r-canvas");
    let mini = null;
    let casa = null, depois = null;
    const avisa = (regiao) => {
      window.__menu = { aberto: !menu.hidden, regiao: regiao || null };
      menu.classList.toggle("com-regiao", !!regiao && regiao !== "familia");
      document.dispatchEvent(new Event("menu"));
    };
    const fecha = () => {
      menu.hidden = true; document.body.classList.remove("menu-aberto");
      if (casa) { casa.insertBefore(fig, depois); casa = null; caixa.classList.remove("com-3d"); }
      avisa(null);
      abre[0] && abre[0].focus();
    };
    abre.forEach((b) => b.addEventListener("click", () => {
      menu.hidden = false; document.body.classList.add("menu-aberto");
      if (vivo()) { casa = fig.parentNode; depois = fig.nextSibling; caixa.append(fig); caixa.classList.add("com-3d"); }
      else if (!mini) mini = window.Maxilar.cria(caixa, { mouse: false, estado: { translucida: 1 } }); // sem WebGL
      avisa(null);
      menu.querySelector("a,button").focus();
    }));
    menu.querySelector(".fechar").addEventListener("click", fecha);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) fecha(); });
    menu.querySelectorAll("[data-regiao]").forEach((g) => {
      const on = () => (mini ? mini.estado({ translucida: 1, destaque: g.dataset.regiao, foco: "boca" }) : avisa(g.dataset.regiao));
      g.addEventListener("mouseenter", on); g.addEventListener("focusin", on);
    });
    menu.querySelector(".menu-lista").addEventListener("mouseleave", () => (mini ? mini.estado({ translucida: 1 }) : avisa(null)));
  }

  const bt = document.querySelector(".bt-notas");
  if (bt) bt.addEventListener("click", () => {
    const off = document.body.classList.toggle("sem-notas");
    bt.setAttribute("aria-pressed", String(!off));
    bt.textContent = T_(off ? "Notas do esboço: desligadas" : "Notas do esboço: ligadas");
  });
})();

/* entrada das seções marcadas com .revela: aparecem quando entram na tela (uma vez só) */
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