/* Tela de carregamento das páginas com rosto 3D.
   Enquanto o modelo baixa e o js/rosto3d.js prepara todos os efeitos de antemão (para não travar depois, na rolagem),
   um joguinho: o dentinho corre e pula as cáries. Toque, clique, espaço ou seta para cima: pula (dá para pular duas vezes no ar).
   O 3D avisa o andamento pelo evento "carga" (0 a 1) e "rosto-pronto" quando acabou; aí a tela comemora e mostra "Entrar no site".
   A tela só sai quando o cliente toca nesse botão. Se o 3D falhar ou parar de avançar, o botão aparece com um aviso
   (o site nunca fica preso nela). */
(() => {
  const html = document.documentElement;
  if (!html.classList.contains("abrindo")) return;
  const inicio = performance.now();
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const toque = matchMedia("(pointer: coarse)").matches;

  // idioma: o mesmo que o js/idiomas.js usa (endereço ?lang= ou a escolha salva)
  let lang = new URLSearchParams(location.search).get("lang");
  try { if (!lang) lang = localStorage.getItem("raiz-lang"); } catch (e) {}
  const TXT = {
    pt: { titulo: "Ajude o dentinho a fugir da cárie", dica: toque ? "Toque na tela para pular" : "Clique ou aperte espaço para pular",
      carga: "Preparando o rosto 3D", pronto: "Rosto 3D pronto", lento: "A internet está lenta. Você já pode entrar: o rosto aparece quando chegar", placar: "Cáries puladas", recorde: "recorde", ops: "Ops! Escova nele!", entrar: "Entrar no site" },
    en: { titulo: "Help the little tooth escape the cavities", dica: toque ? "Tap the screen to jump" : "Click or press space to jump",
      carga: "Preparing the 3D face", pronto: "3D face ready", lento: "Slow connection. You can go in now: the face appears when it arrives", placar: "Cavities jumped", recorde: "best", ops: "Oops! Brush it off!", entrar: "Enter the site" },
    es: { titulo: "Ayuda al dientito a escapar de las caries", dica: toque ? "Toca la pantalla para saltar" : "Haz clic o pulsa espacio para saltar",
      carga: "Preparando el rostro 3D", pronto: "Rostro 3D listo", lento: "La conexión está lenta. Ya puedes entrar: el rostro aparece cuando llegue", placar: "Caries saltadas", recorde: "récord", ops: "¡Uy! ¡A cepillarlo!", entrar: "Entrar al sitio" },
  }[lang === "en" || lang === "es" ? lang : "pt"];

  /* ---------- a tela ---------- */
  const tela = document.createElement("div");
  tela.className = "tela-carga";
  tela.setAttribute("role", "dialog");
  tela.setAttribute("aria-label", TXT.carga);
  tela.innerHTML =
    '<p class="tc-marca">Raiz Odontologia</p>' +
    '<canvas class="tc-jogo" aria-hidden="true"></canvas>' +
    `<p class="tc-titulo">${TXT.titulo}</p>` +
    `<p class="tc-placar" aria-hidden="true">${TXT.placar}: <b>0</b><span></span></p>` +
    `<div class="tc-barra" role="progressbar" aria-label="${TXT.carga}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>` +
    `<p class="tc-estado" aria-live="polite"><span>${TXT.carga}</span> <b>0%</b></p>` +
    `<p class="tc-dica">${TXT.dica}</p>` +
    `<button class="tc-entrar" type="button" hidden>${TXT.entrar}</button>`;
  // proteção: se o estilo da tela não chegou (site.css antigo guardado no navegador), ela nem aparece;
  // sem estilo ela ficava jogada no canto da página
  // (a conferência fica no fim deste arquivo, depois que tudo o que fecha a tela já existe)
  const monta = () => document.body.prepend(tela);
  document.body ? monta() : document.addEventListener("DOMContentLoaded", monta, { once: true });

  const cv = tela.querySelector(".tc-jogo"), ctx = cv.getContext("2d");
  const barra = tela.querySelector(".tc-barra"), barraI = barra.firstChild;
  const estado = tela.querySelector(".tc-estado"), estadoTxt = estado.firstChild, estadoN = estado.lastChild;
  const placarN = tela.querySelector(".tc-placar b"), placarRec = tela.querySelector(".tc-placar span");
  const btEntrar = tela.querySelector(".tc-entrar");

  /* ---------- andamento ---------- */
  // até o 3D começar a avisar, a barra anda sozinha devagar até 12% (os scripts do 3D ainda estão chegando)
  let real = 0, mostrado = 0, pronto = false, fechando = false;
  let ultimoAvanco = performance.now();
  document.addEventListener("carga", (e) => { const v = Math.min(1, +e.detail || 0); if (v > real) { real = v; ultimoAvanco = performance.now(); } });
  document.addEventListener("rosto-pronto", () => { real = 1; pronto = true; quandoPronto(); });
  // falhou (sem WebGL, erro no 3D): o head tira a classe "tem3d"; aí não há o que esperar
  // (a tela continua esperando o clique, com o aviso de que o rosto não veio)
  new MutationObserver(() => { if (!html.classList.contains("tem3d")) quandoPronto(TXT.lento); }).observe(html, { attributes: true, attributeFilter: ["class"] });
  // trava de segurança: internet lenta pode levar mais de 20 s e tudo bem, desde que esteja andando
  const vigia = setInterval(() => {
    if (fechando) return clearInterval(vigia);
    const agora = performance.now();
    // o rosto já está na tela sem nunca ter avisado o andamento: é um rosto3d.js antigo, que não conversa com esta tela
    if (!pronto && real === 0 && document.querySelector(".vivo")) return quandoPronto();
    // parado 15 s (ou 60 s no total): o botão aparece com o aviso de internet lenta; a tela continua esperando o clique
    if (!pronto && (agora - ultimoAvanco > 15000 || agora - inicio > 60000)) quandoPronto(TXT.lento);
  }, 1000);

  let melhor = 0; try { melhor = +localStorage.getItem("raiz-dente-recorde") || 0; } catch (e) {}
  if (melhor) placarRec.textContent = ` · ${TXT.recorde} ${melhor}`;

  // decisão do dono (16/12/2026): a tela nunca sai sozinha. Quando o rosto terminou de baixar e de ser preparado,
  // o dentinho comemora, aparece "Entrar no site" e quem decide a hora de entrar é o cliente
  function quandoPronto(aviso) {
    if (fechando) return;
    if (!aviso && pronto) {
      estadoTxt.textContent = TXT.pronto;
      // pulinho de comemoração por 1,6 s; depois o jogo continua para quem quiser seguir jogando
      comemora = 1; setTimeout(() => { comemora = 0; }, 1600);
    } else if (aviso && !pronto) estadoTxt.textContent = aviso;
    if (!btEntrar.hidden) return;
    btEntrar.hidden = false;
    tela.classList.add("pronta");
    // sem foco automático no botão: quem está jogando com a barra de espaço entraria sem querer
  }
  btEntrar.addEventListener("click", (e) => { e.stopPropagation(); fecha(); });

  function fecha(falhou) {
    if (fechando) return; fechando = true;
    tela.classList.add("sai");
    const fim = () => {
      tela.remove(); html.classList.remove("abrindo");
      // um toque que já vinha (o jogo ensina a tocar várias vezes) não abre link nenhum logo depois que a tela sai
      const ate = performance.now() + 500;
      const barra = (e) => { if (performance.now() < ate) { e.preventDefault(); e.stopPropagation(); } else document.removeEventListener("click", barra, true); };
      document.addEventListener("click", barra, true);
      document.dispatchEvent(new Event("carga-fechou"));   // o rosto 3D começa a se formar agora
    };
    if (calmo || falhou) fim(); else setTimeout(fim, 450);
  }

  /* ---------- jogo ---------- */
  const COR = { tinta: "#1d1f21", dente: "#FFFDF8", sombra: "#E7E1D6", bochecha: "#F2A7A0", carie: "#5B3A26", carie2: "#7A4E33", chao: "#D9D1C4", gengiva: "#E7A9A0" };
  let W = 0, H = 0, escala = 1, chao = 0;
  function mede() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    escala = H / 220; chao = H - 34 * escala;
  }
  addEventListener("resize", mede);

  const dente = { x: 0, y: 0, vy: 0, pulos: 0, mancha: 0, passo: 0 };
  let caries = [], migalhas = [], proxima = 1.2, vel = 210, pontos = 0, jogou = false, comemora = 0, tAnt = 0, ops = 0;
  const G = 2300, PULO = 690;   // pulo de ~100 unidades: passa por cima das cáries maiores com folga
  const TAM = 1.35;             // tamanho do dentinho (o desenho foi feito em 1)

  function pula() {
    if (fechando) return;
    jogou = true;
    if (dente.pulos < 2) { dente.vy = -PULO * (dente.pulos ? 0.82 : 1); dente.pulos++; }
  }
  tela.addEventListener("pointerdown", (e) => { if (e.target === btEntrar) return; e.preventDefault(); pula(); });
  addEventListener("keydown", (e) => {
    if (!tela.isConnected) return;
    if (e.code === "Space" || e.code === "ArrowUp" || e.key === "w") { e.preventDefault(); pula(); }
    if (e.key === "Enter" && pronto) fecha();
  });

  function novaCarie() {
    const voa = pontos > 4 && Math.random() < 0.25;   // de vez em quando uma cárie que voa (passa por baixo ou pula duas vezes)
    const r = (voa ? 15 : 14 + Math.random() * 12) * escala;
    caries.push({ x: W + r * 2, r, voa, fase: Math.random() * 6, contou: false, y: 0 });
  }

  function atualiza(dt) {
    // andamento: a barra persegue o valor real sem pular
    const alvoP = pronto ? 1 : Math.max(real, Math.min(0.12, (performance.now() - inicio) / 9000));
    mostrado += (alvoP - mostrado) * Math.min(1, dt * 6);
    // pronto: o número já diz 100% (a barra ainda termina de encher suave); antes ficava "pronto 60%" por um instante
    const pct = pronto ? 100 : Math.round(mostrado * 100);
    barraI.style.transform = `scaleX(${mostrado.toFixed(3)})`;
    if (estadoN.textContent !== pct + "%") { estadoN.textContent = pct + "%"; barra.setAttribute("aria-valuenow", pct); }
    if (calmo || !W) return;

    const s = escala;
    dente.x = Math.min(W * 0.22, 120 * s);
    // física do pulo (em unidades do desenho: a cena tem 220 de altura; s converte para pixels)
    dente.vy += G * dt * (dente.vy > 0 ? 1.25 : 1);   // desce mais rápido do que sobe (o pulo fica mais "desenho animado")
    dente.y += dente.vy * dt;
    if (dente.y > 0) { dente.y = 0; dente.vy = 0; dente.pulos = 0; }
    if (comemora && dente.pulos === 0 && dente.y === 0) { dente.vy = -PULO * 0.7; dente.pulos = 1; }
    dente.passo += dt * (dente.y === 0 ? 14 : 4);
    dente.mancha = Math.max(0, dente.mancha - dt * 0.6);
    ops = Math.max(0, ops - dt);

    if (!comemora) {
      vel = Math.min(420, 210 + pontos * 9);
      proxima -= dt;
      if (proxima <= 0) { novaCarie(); proxima = 0.85 + Math.random() * 1.1 - Math.min(0.35, pontos * 0.02); }
    }
    const dx = vel * s * dt;
    for (const c of caries) {
      c.x -= dx * (comemora ? 1.6 : 1);
      c.fase += dt * 6;
      c.y = c.voa ? -(94 + Math.sin(c.fase) * 6) * s : 0;   // a que voa passa por cima do dente parado: quem pula bate nela
      // colisão: círculo da cárie contra a caixa do dente (generosa a favor de quem joga)
      const dy = chao + dente.y * s - 32 * TAM * s, cy = chao + c.y - c.r;
      const ddx = Math.abs(c.x - dente.x), ddy = Math.abs(cy - dy);
      if (!c.bateu && ddx < c.r + 15 * TAM * s && ddy < c.r + 21 * TAM * s) {
        c.bateu = true; dente.mancha = 1; ops = 1.1;
        if (navigator.vibrate && toque && jogou) navigator.vibrate(30);   // só depois de a pessoa tocar (antes disso o navegador bloqueia)
      }
      if (!c.contou && !c.bateu && c.x < dente.x - c.r) {
        c.contou = true; pontos++; placarN.textContent = pontos;
        for (let k = 0; k < 6; k++) migalhas.push({ x: dente.x, y: chao + dente.y * s - 50 * s, vx: (Math.random() - 0.5) * 160 * s, vy: (-120 - Math.random() * 120) * s, v: 1 });
        if (pontos > melhor) { melhor = pontos; placarRec.textContent = ` · ${TXT.recorde} ${melhor}`; try { localStorage.setItem("raiz-dente-recorde", melhor); } catch (e) {} }
      }
    }
    caries = caries.filter((c) => c.x > -c.r * 3);
    for (const m of migalhas) { m.x += m.vx * dt; m.y += m.vy * dt; m.vy += 500 * s * dt; m.v -= dt * 1.6; }
    migalhas = migalhas.filter((m) => m.v > 0);
  }

  /* ---------- desenho (estilo desenho animado: contorno grosso, cores chapadas) ---------- */
  function contorno(w) { ctx.lineWidth = w * escala; ctx.strokeStyle = COR.tinta; ctx.lineJoin = "round"; ctx.lineCap = "round"; }

  function desenhaDente(x, base, pulando) {
    const s = escala, p = dente.passo;
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(TAM, TAM);
    // estica no pulo, achata quando cai
    const est = pulando ? 1 + Math.min(0.12, Math.abs(dente.vy) / 6000) : 1;
    ctx.scale(1 / est, est);
    // raízes = perninhas correndo
    contorno(3);
    for (const [lado, fase] of [[-1, 0], [1, Math.PI]]) {
      const a = pulando ? 0.35 * lado : Math.sin(p + fase) * 0.5;
      ctx.save(); ctx.translate(lado * 9 * s, -12 * s); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-5 * s, 0); ctx.quadraticCurveTo(-4 * s, 12 * s, 0, 14 * s); ctx.quadraticCurveTo(4 * s, 12 * s, 5 * s, 0);
      ctx.fillStyle = COR.dente; ctx.fill(); ctx.stroke(); ctx.restore();
    }
    // coroa: corpo do molar, com o topo em duas cúspides
    const sobe = pulando ? 0 : Math.abs(Math.sin(p)) * 2 * s;
    ctx.translate(0, -sobe);
    // o formato da coroa fica guardado: serve para pintar, recortar a sombra e contornar (o caminho do canvas não volta com o restore)
    const coroa = new Path2D();
    coroa.moveTo(-20 * s, -14 * s);
    coroa.bezierCurveTo(-24 * s, -34 * s, -20 * s, -52 * s, -9 * s, -52 * s);
    coroa.quadraticCurveTo(0, -52 * s, 0, -46 * s);
    coroa.quadraticCurveTo(0, -52 * s, 9 * s, -52 * s);
    coroa.bezierCurveTo(20 * s, -52 * s, 24 * s, -34 * s, 20 * s, -14 * s);
    coroa.quadraticCurveTo(0, -6 * s, -20 * s, -14 * s);
    coroa.closePath();
    ctx.fillStyle = COR.dente; ctx.fill(coroa);
    // sombra do lado de baixo (volume)
    ctx.save(); ctx.clip(coroa); ctx.fillStyle = COR.sombra; ctx.beginPath(); ctx.ellipse(6 * s, -10 * s, 26 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    contorno(3); ctx.stroke(coroa);
    // brilho
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(-9 * s, -38 * s, 6 * s, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    // mancha de cárie quando é pego (some aos poucos)
    if (dente.mancha > 0) { ctx.globalAlpha = dente.mancha; ctx.fillStyle = COR.carie; ctx.beginPath(); ctx.ellipse(10 * s, -22 * s, 5 * s, 4 * s, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    // rosto
    const olhoY = -32 * s, assusta = dente.mancha > 0.5;
    ctx.fillStyle = COR.tinta;
    for (const ox of [-7, 7]) {
      ctx.beginPath();
      if (comemora) { contorno(2.4); ctx.arc(ox * s, olhoY + 2 * s, 3.2 * s, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }   // olhos felizes ^^
      else { ctx.ellipse(ox * s, olhoY, 2.6 * s, (assusta ? 4.2 : 3.6) * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ox * s + 1 * s, olhoY - 1.4 * s, 1 * s, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = COR.tinta; }
    }
    ctx.fillStyle = COR.bochecha; ctx.globalAlpha = 0.8;
    for (const bx of [-13, 13]) { ctx.beginPath(); ctx.ellipse(bx * s, -25 * s, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    contorno(2.4); ctx.beginPath();
    if (assusta) { ctx.ellipse(0, -23 * s, 3 * s, 3.6 * s, 0, 0, Math.PI * 2); ctx.fillStyle = COR.tinta; ctx.fill(); }
    else { ctx.arc(0, -27 * s, comemora ? 6 * s : 5 * s, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    ctx.restore();
  }

  function desenhaCarie(c) {
    const s = escala, x = c.x, base = chao + c.y, r = c.r;
    ctx.save(); ctx.translate(x, base);
    const pisca = Math.sin(c.fase * 0.7) > 0.96;
    const pula = c.voa ? 0 : Math.abs(Math.sin(c.fase)) * 3 * s;
    ctx.translate(0, -pula);
    // corpo: bolha com pontas (gosma da cárie)
    ctx.beginPath();
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const a = Math.PI + (k / n) * Math.PI, rr = r * (k % 2 ? 1.12 : 0.94);
      const px = Math.cos(a) * rr, py = -r + Math.sin(a) * rr;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.quadraticCurveTo(r * 1.05, 0, 0, 0); ctx.quadraticCurveTo(-r * 1.05, 0, -r * 0.94, -r);
    ctx.closePath();
    ctx.fillStyle = c.bateu ? COR.carie2 : COR.carie; ctx.fill(); contorno(3); ctx.stroke();
    if (c.voa) {   // asinhas
      ctx.fillStyle = "#fff"; contorno(2);
      const bat = Math.sin(c.fase * 3) * 0.5;
      for (const l of [-1, 1]) { ctx.save(); ctx.translate(l * r * 0.8, -r * 1.3); ctx.rotate(l * (0.5 + bat)); ctx.beginPath(); ctx.ellipse(l * 6 * s, 0, 8 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
    }
    // cara de brava
    const oy = -r * 1.05;
    ctx.fillStyle = "#fff";
    for (const l of [-1, 1]) { ctx.beginPath(); ctx.ellipse(l * r * 0.36, oy, r * 0.2, pisca ? r * 0.04 : r * 0.22, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = COR.tinta;
    if (!pisca) for (const l of [-1, 1]) { ctx.beginPath(); ctx.arc(l * r * 0.36 - r * 0.06, oy + r * 0.04, r * 0.1, 0, Math.PI * 2); ctx.fill(); }
    contorno(2.6);
    ctx.beginPath(); ctx.moveTo(-r * 0.62, oy - r * 0.34); ctx.lineTo(-r * 0.16, oy - r * 0.2); ctx.moveTo(r * 0.62, oy - r * 0.34); ctx.lineTo(r * 0.16, oy - r * 0.2); ctx.stroke();
    // boca com dentinho torto
    ctx.beginPath(); ctx.moveTo(-r * 0.3, oy + r * 0.45); ctx.quadraticCurveTo(0, oy + r * 0.3, r * 0.3, oy + r * 0.45); ctx.stroke();
    ctx.restore();
  }

  function desenha(t) {
    if (!W) return;
    const s = escala;
    ctx.clearRect(0, 0, W, H);
    // chão: uma faixa de gengiva, com pontinhos que correm (dá a sensação de velocidade)
    ctx.fillStyle = COR.gengiva; ctx.globalAlpha = 0.35; ctx.fillRect(0, chao + 2 * s, W, H - chao); ctx.globalAlpha = 1;
    contorno(3); ctx.beginPath(); ctx.moveTo(0, chao + 2 * s); ctx.lineTo(W, chao + 2 * s); ctx.stroke();
    ctx.fillStyle = COR.chao;
    const desloc = (t / 1000 * vel * s) % (40 * s);
    for (let x = -desloc; x < W; x += 40 * s) { ctx.beginPath(); ctx.ellipse(x, chao + 16 * s, 6 * s, 2 * s, 0, 0, Math.PI * 2); ctx.fill(); }
    // sombra no chão
    ctx.fillStyle = "rgba(29,31,33,.12)";
    const alt = Math.min(1, -dente.y / 120);
    ctx.beginPath(); ctx.ellipse(dente.x, chao + 3 * s, 20 * TAM * s * (1 - alt * 0.5), 4 * TAM * s * (1 - alt * 0.5), 0, 0, Math.PI * 2); ctx.fill();
    for (const c of caries) desenhaCarie(c);
    desenhaDente(dente.x, chao + dente.y * s, dente.y < 0);
    ctx.fillStyle = "#FFFDF8"; contorno(1.5);
    for (const m of migalhas) { ctx.globalAlpha = Math.max(0, m.v); ctx.beginPath(); ctx.arc(m.x, m.y, 3 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (ops > 0) {
      ctx.font = `600 ${Math.round(14 * s)}px "Segoe UI", system-ui, sans-serif`; ctx.fillStyle = COR.tinta; ctx.textAlign = "center";
      ctx.globalAlpha = Math.min(1, ops * 2); ctx.fillText(TXT.ops, dente.x + 44 * s, chao - 100 * s); ctx.globalAlpha = 1;
    }
  }

  function quadro(t) {
    if (!tela.isConnected && fechando) return;
    requestAnimationFrame(quadro);
    if (!W) mede();
    const dt = tAnt ? Math.min(0.05, (t - tAnt) / 1000) : 0; tAnt = t;
    if (document.visibilityState !== "visible") return;
    atualiza(dt);
    if (!calmo) desenha(t);
  }
  if (calmo) { tela.classList.add("calmo"); }
  const confereEstilo = () => { if (tela.isConnected && getComputedStyle(tela).position !== "fixed") fecha(true); };
  document.body ? confereEstilo() : document.addEventListener("DOMContentLoaded", confereEstilo, { once: true });
  requestAnimationFrame(quadro);
})();
