/* Rosto 3D ao vivo (three.js r186).
   O modelo vem do Blender (modelo/rosto.glb) e as posições dos dentes em cada estado vêm de modelo/rosto.json.
   A página manda o estado pelo evento "rosto" (window.__rosto = {i, e}); aqui tudo anda suave até o alvo. */
import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "./vendor/three/addons/environments/RoomEnvironment.js";
import { mergeVertices } from "./vendor/three/addons/utils/BufferGeometryUtils.js";

const fixo = document.getElementById("palcoFixo");
const corpo = document.querySelector(".rosto3d-corpo");
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b); // cores do Blender já são lineares

/* ---------- renderer e cena ---------- */
const canvas = document.createElement("canvas");
canvas.className = "r-canvas";
canvas.setAttribute("aria-hidden", "true");
corpo.prepend(canvas);
// computador sem placa de vídeo (ou sem driver): o navegador desenha o 3D no processador e trava.
// Nesse caso o rosto continua ao vivo, mas com menos pixels, sem suavizar bordas e a 30 quadros por segundo
let GPU = "";
const LEVE = (() => {
  try {
    const c = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl");
    const e = c && c.getExtension("WEBGL_debug_renderer_info");
    GPU = (e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "") || "";
    const perde = c && c.getExtension("WEBGL_lose_context"); if (perde) perde.loseContext();
  } catch (e) {}
  return /[?&]leve\b/.test(location.search) || /SwiftShader|Basic Render|llvmpipe|softpipe|Software/i.test(GPU);
})();
/* faixa do aparelho, para começar já na qualidade certa (antes o site só se ajustava depois de ficar lento, e a
   primeira rolagem travava). Placas de vídeo de entrada (Mali antigos e G52/G57, Adreno 3xx a 61x, PowerVR, Intel HD antigos),
   ou aparelho com pouca memória ou poucos núcleos: menos pixels desde o começo. O ajuste pelo ritmo continua valendo depois */
const FRACO = !LEVE && (/[?&]fraco\b/.test(location.search)
  || /Mali-(4|T|G3|G5[0-7]\b|G6|G7[0-2]\b)|Adreno[^0-9]*([3-5]\d\d|6[01]\d)\b|PowerVR|Rogue|GE8\d\d|Intel.*HD Graphics ([2-6]\d\d\d?|)\b/i.test(GPU)
  || (navigator.deviceMemory && navigator.deviceMemory <= 3)
  || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 && matchMedia("(pointer: coarse)").matches));
let renderer;
try {
  // celular: modo padrão (no Safari do iPhone, "high-performance" já derrubou cenas para 20 quadros por segundo)
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !LEVE, alpha: true, stencil: true, powerPreference: matchMedia("(pointer: coarse)").matches ? "default" : "high-performance" });
} catch (err) { canvas.remove(); document.documentElement.classList.remove("tem3d"); throw err; } // sem WebGL: fica a imagem parada
// celular e tablet (tela de toque): GPU mais fraca e tela com 2,5 a 3 vezes mais pixels.
// Lá o rosto é o fundo da tela inteira (CSS), a cabeça não "respira" sozinha e só se desenha um quadro novo quando algo muda
const CEL = matchMedia("(pointer: coarse)").matches;
// celular, meta de 60 quadros por segundo: o verniz (clearcoat) e o brilho de tecido (sheen) calculam a luz duas vezes por pixel.
// Lá eles ficam sempre em zero (o material usa o caminho simples); no computador nada muda.
// Feito no protótipo, antes de criar qualquer material: nenhum material liga o efeito depois e obriga a recompilar no meio da rolagem
if (CEL) for (const p of ["clearcoat", "sheen", "iridescence"]) {
  Object.defineProperty(THREE.MeshPhysicalMaterial.prototype, p, { get() { return 0; }, set() {}, configurable: true });
}
// teto de pixels por quadro: tela ultralarga ou 4K não pode multiplicar o trabalho sem limite
const TETO_PX = LEVE ? 300000 : FRACO ? 1100000 : 2400000;
let mudou = 0;    // sobe a cada mudança que não passa pelos números suaves (tamanho da tela): pede um quadro novo
let escala = 1;   // cai sozinha se os quadros ficarem lentos e volta quando sobra tempo (ver "ritmo" no laço)
// celular: até 1,5 pixel por ponto (1,25 nos de entrada) e nunca abaixo de 1 (antes caía até 0,3 e o rosto ficava borrado e serrilhado)
const ESCALA_MIN = CEL ? 0.7 : 0.3;
const TETO_PR = CEL ? (FRACO ? 1.25 : 1.5) : FRACO ? 1.25 : innerWidth < 760 ? 1.4 : 1.75;
const razao = (w, h) => Math.max(CEL ? 1 : 0.3, Math.min(Math.min(devicePixelRatio, TETO_PR), Math.sqrt(TETO_PX / (w * h))) * escala);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.autoClear = false;

const cena = new THREE.Scene();
const pm = new THREE.PMREMGenerator(renderer);
cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
cena.environmentIntensity = 0.32;

const cam = new THREE.PerspectiveCamera(16, 1080 / 1350, 0.01, 10);

/* abertura (referência: revelações por ruído do Codrops e loaders do Awwwards):
   enquanto o modelo baixa, a tela fica vazia, só com um contador discreto no lugar da boca (a ilustração parada não aparece:
   o rosto surge uma vez só); pronto o modelo, o contador encolhe e o rosto se forma em manchas dali, com uma borda de luz,
   e a câmera assenta */
fixo.classList.add("carregando");
const linha = document.createElement("div");
linha.className = "r-carga"; linha.setAttribute("aria-hidden", "true");
linha.innerHTML = '<span class="r-carga-n">0</span><span class="r-carga-b"></span>';
corpo.append(linha);
const numCarga = linha.firstChild;
/* tela de carregamento (js/carregando.js): ela mostra o andamento (evento "carga", 0 a 1) e sai quando chega "rosto-pronto".
   Enquanto ela cobre a página, o 3D faz aqui o trabalho que travava a rolagem: monta todos os efeitos na placa de vídeo
   e desenha uma vez cada estado escondido. O rosto só começa a se formar quando a tela sai ("carga-fechou") */
const comTela = !!document.querySelector(".tela-carga");
const avisa = (p) => document.dispatchEvent(new CustomEvent("carga", { detail: p }));
let segura = comTela;   // segura a formação do rosto até a tela sair
let pulaAquece = false;
if (comTela) {
  linha.style.display = "none";
  // a tela pode sair antes do aquecimento acabar (internet lenta: trava de segurança). Aí ele é pulado: desenharia os estados de teste à vista
  document.addEventListener("carga-fechou", () => { segura = false; pulaAquece = true; }, { once: true });
}

// montagem da cena em etapas: entre elas o navegador desenha um quadro do joguinho (só com a tela de carregamento na frente)
const cedeModulo = () => (comTela ? new Promise((r) => setTimeout(r, 0)) : Promise.resolve());
/* ---------- dados do Blender ---------- */
// descompactar o modelo em outras linhas de execução do processador (workers): o jogo da tela de carregamento não congela
try { if (MeshoptDecoder.useWorkers) MeshoptDecoder.useWorkers(Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))); } catch (e) {}
const [dados, gltf] = await Promise.all([
  fetch("modelo/rosto.json").then((r) => r.json()),
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("modelo/rosto.glb", // comprimido pelo dentista/comprimir-modelo.ps1 (a compressão do Blender deixava a pele em degraus)
    (ev) => { if (ev.total) { const p = Math.max(0.03, ev.loaded / ev.total); linha.style.setProperty("--p", p.toFixed(3)); numCarga.textContent = Math.round(p * 100); avisa(0.1 + p * 0.7); } }),
]);
linha.style.setProperty("--p", 1); numCarga.textContent = "100"; avisa(0.82);
// no Blender o sensor de 36 mm fica na altura (imagem em pé), então o ângulo vertical é o "largo"
const lente = 12 / Math.tan((dados.fov_v * Math.PI) / 360);
cam.fov = (2 * Math.atan(18 / lente) * 180) / Math.PI; cam.updateProjectionMatrix();
const fovBase = cam.fov;

/* luzes nas posições da cena do Blender */
const L = dados.luzes, v3 = (a) => new THREE.Vector3(...a);
const chave = new THREE.DirectionalLight(0xfff6ec, 1.7); chave.position.copy(v3(L.Luz_Principal.pos));
const preenche = new THREE.DirectionalLight(0xe8eef6, 0.35); preenche.position.copy(v3(L.Luz_Preenche.pos));
const recorte = new THREE.DirectionalLight(0xffffff, 1.1); recorte.position.copy(v3(L.Luz_Recorte.pos));
const boca = new THREE.PointLight(0xfff1e0, 0.02, 0.09, 2); boca.position.copy(v3(L.Luz_Boca.pos));
cena.add(chave, preenche, recorte, boca);
const QUENTE = new THREE.Color(0xfff1e2), FRIA = new THREE.Color(0xeef3fb), TARDE = new THREE.Color(0xffdcb8);

/* cabeça: gira em volta do pescoço */
const pivo = new THREE.Group(); pivo.position.set(0, 1.42, -0.02); cena.add(pivo);
const modelo = gltf.scene; modelo.position.set(0, -1.42, 0.02); pivo.add(modelo);
const no = (n) => modelo.getObjectByName(n);
// o exportador do Blender 5.2 põe um COLOR_0 todo branco na frente; a cor de verdade vem no COLOR_1
modelo.traverse((m) => { const g = m.geometry; if (g && g.attributes.color_1) { g.setAttribute("color", g.attributes.color_1); g.deleteAttribute("color_1"); } });
const cubo = no("Cube"); if (cubo) cubo.visible = false;

await cedeModulo(); // devolve o navegador entre as etapas da montagem (o joguinho da tela de carregamento não congela)
/* ---------- materiais ---------- */
// borda interna do lábio: mucosa vermelho-escura, não preto (preto virava pixels pretos nos cantos da boca vistos de lado)
const PELE = lin(0.70, 0.66, 0.60), ESCURO = lin(0.13, 0.035, 0.04), MUCOSA = lin(0.40, 0.145, 0.145), MUCOSA_FUNDA = lin(0.24, 0.07, 0.075);
const pele = no("Pele");
const malhasPele = [];
pele.traverse((m) => {
  if (!m.isMesh) return;
  malhasPele.push(m);
  const nome = m.material.name;
  if (nome.startsWith("Marfim")) {
    // cor do vértice: R = borda interna do lábio (quase preto), G = lado de dentro da boca e da bochecha (mucosa rosada).
    // Sem o G, o lado de dentro do canto da boca ficava cor de pele e aparecia no sorriso
    const g = m.geometry, c = g.attributes.color, n = g.attributes.position.count;
    const cor = new Float32Array(n * 3), muc = new Float32Array(n), tmp = new THREE.Color();
    for (let k = 0; k < n; k++) {
      // B = profundidade: o fundo da bochecha fica na sombra (corredor bucal), não rosa-claro
      const e = c ? c.getX(k) : 0, mu = c ? c.getY(k) : 0, fd = c ? c.getZ(k) : 0;
      tmp.copy(PELE).lerp(MUCOSA, mu).lerp(MUCOSA_FUNDA, fd * 0.85).lerp(ESCURO, e * 0.8);
      cor[k * 3] = tmp.r; cor[k * 3 + 1] = tmp.g; cor[k * 3 + 2] = tmp.b; muc[k] = Math.max(mu, e);
    }
    g.setAttribute("color", new THREE.BufferAttribute(cor, 3));
    g.setAttribute("muc", new THREE.BufferAttribute(muc, 1));
    m.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.2, sheenColor: 0xffffff, sheenRoughness: 0.6 });
    // o brilho branco de porcelana (sheen) e o verniz ficam só na pele: na mucosa, de lado para a luz,
    // eles faziam uma faixa clara dentro do canto da boca. Mucosa: fosca e sem o véu branco
    m.material.onBeforeCompile = (sh) => {
      sh.vertexShader = "attribute float muc;\nvarying float vMuc;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vMuc = muc;");
      sh.fragmentShader = "varying float vMuc;\n" + sh.fragmentShader.replace("#include <lights_physical_fragment>",
        "#include <lights_physical_fragment>\n" +
        "#ifdef USE_SHEEN\n material.sheenColor *= 1.0 - vMuc;\n#endif\n" +
        "#ifdef USE_CLEARCOAT\n material.clearcoat *= 1.0 - 0.75 * vMuc;\n#endif\n" +
        " material.roughness = mix(material.roughness, 0.62, vMuc);")
        // janela da boca: dentro da elipse a pele some; fora ela fica inteira (a mucosa de dentro da bochecha não aparece)
        // e a pele clareia (de perto, com a luz da boca, ela ficava cinza): marfim claro como a gengiva some
        // (PDF de 20/12) com a pele translúcida, olhos e orelhas apareciam por dentro na transição: só a boca fica transparente
        .replace("#include <dithering_fragment>", "gl_FragColor.a = mix(1.0, gl_FragColor.a, veBoca());\n" +
          "gl_FragColor.a = mix(gl_FragColor.a, janela() * (1.0 - vMuc), uJanK);\n" +
          " gl_FragColor.rgb = mix(gl_FragColor.rgb, uJanCor, 0.55 * uJanK);\n#include <dithering_fragment>");
      comJanela(sh);
    };
    m.material.customProgramCacheKey = () => "peleMucosa";
  } else if (nome.startsWith("Boca_Interior")) {
    // por dentro da bochecha: mucosa rosada e úmida (antes era quase preto e parecia cinza)
    m.material = new THREE.MeshPhysicalMaterial({ color: lin(0.40, 0.13, 0.14), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 });
    m.material.userData.boca = true;   // continua no grupo "boca" (some inteira com a pele transparente)
  } else {
    // lado de dentro do lábio: mucosa (era bege de pele e aparecia no canto da boca aberta)
    m.material = new THREE.MeshPhysicalMaterial({ color: MUCOSA, roughness: 0.4, clearcoat: 0.45, clearcoatRoughness: 0.25 });
    m.material.userData.boca = true;
  }
});
const fundo = no("Boca_Fundo_w"); if (fundo) fundo.traverse((m) => { if (m.isMesh) m.material = new THREE.MeshBasicMaterial({ color: 0x1c0708 }); });   // garganta: escura, mas de carne
// pele que fica quase transparente (prótese e gengiva): mostra a base e a gengiva que o lábio esconde
const matsPele = [];
const OSSO_GENGIVA = {}, CORTE_OSSO = { Sup: new THREE.Plane(), Inf: new THREE.Plane() }, caixaGengiva = new THREE.Box3();
const CIMA = new THREE.Vector3(0, 1, 0), BAIXO = new THREE.Vector3(0, -1, 0);
const RAIZ_CORTE = [new THREE.Plane(), new THREE.Plane()];
// o fundo da boca continua escuro: atrás dos dentes brancos ele dá o contraste
malhasPele.forEach((m) => { if (!m.material.userData.boca && (m.material.vertexColors || !m.material.color || m.material.color.r > 0.1)) matsPele.push(m.material); });
// com a pele transparente, o lado de dentro da bochecha (quase preto) aparecia como manchas escuras nos cantos: some junto com a pele.
// E o fundo da boca vira vermelho-escuro de mucosa: preto puro, onde faltam dentes, parecia buraco
const matsBoca = [...new Set(malhasPele.map((m) => m.material).filter((mt) => !matsPele.includes(mt)))];
const matFundo = []; if (fundo) fundo.traverse((m) => { if (m.isMesh) matFundo.push(m.material); });
const FUNDO_ESCURO = new THREE.Color(0x1c0708), FUNDO_MUCOSA = lin(0.24, 0.07, 0.08);

const DENTE_ESTUDIO = lin(0.97, 0.96, 0.93);
const DENTE_MARFIM = lin(0.95, 0.91, 0.82), DENTE_MARFIM_E = lin(0.95, 0.91, 0.82).multiplyScalar(0.035);
const DENTE_BRANCO = lin(0.90, 0.87, 0.80),DENTE_AMARELO = lin(0.87, 0.70, 0.49);   // âmbar: com a luz fria perto da boca, o amarelo antigo puxava para o verde-oliva
const matDente = new THREE.MeshPhysicalMaterial({ color: DENTE_BRANCO.clone(), roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.15, sheen: 0.3, sheenColor: 0xfff8ee });
// gengiva rosa mais apagada: no canto da boca ela aparecia como uma mancha vermelha no rosto de porcelana
// v25: sheen avermelhado = luz espalhada por baixo da superfície (a borda da gengiva fica macia e quente, como tecido;
// sem ele parecia borracha). three.js não tem SSS de verdade em tempo real; o sheen é o substituto barato
const matGengiva = new THREE.MeshPhysicalMaterial({ color: lin(0.52, 0.27, 0.26), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.45, sheenColor: lin(1.0, 0.45, 0.42), sheenRoughness: 0.55 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.28 });
// o fio se desenha de um lado ao outro: um plano de corte anda pela arcada
const corteFio = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
const matFio = matMetal.clone(); matFio.clippingPlanes = [corteFio];
// placa do alinhador: modelada no Blender (casca de 0,7 mm com borda lisa), uma para os dentes tortos e outra para os alinhados
const matPlaca = new THREE.MeshPhysicalMaterial({ color: lin(0.86, 0.92, 0.98), roughness: 0.05, transparent: true, opacity: 0.34, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide });
// lente de porcelana: mais branca e mais lisa que o dente, com um brilho de vidro
const matLente = new THREE.MeshPhysicalMaterial({ color: lin(0.94, 0.93, 0.89), roughness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.06, sheen: 0.4, sheenColor: 0xffffff, transparent: true, opacity: 1 });
// borda da placa: brilho onde a superfície fica de lado para a câmera (fresnel); acende forte quando a placa encaixa
const rimPlaca = { value: 0.35 };
matPlaca.onBeforeCompile = (sh) => {
  sh.uniforms.uRim = rimPlaca;
  sh.fragmentShader = "uniform float uRim;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
    "float fr = pow(1.0 - abs(dot(normalize(-vViewPosition), normal)), 3.0);\n gl_FragColor.rgb += vec3(0.75, 0.88, 1.0) * fr * uRim;\n gl_FragColor.a = max(gl_FragColor.a, fr * uRim * 0.6);\n#include <dithering_fragment>");
};
// a placa dos dentes alinhados tem material próprio: na faixa do tempo as duas placas se misturam em vez de trocar de uma vez
const matPlacaB = matPlaca.clone(); matPlacaB.onBeforeCompile = matPlaca.onBeforeCompile;
// coroa do implante: igual ao dente, com um brilho rápido quando assenta
const matCoroa = matDente.clone();
const matTitanio =new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.32 });
/* invisível na cena normal, mas os filhos (cópias do raio-X) continuam aparecendo */
const matSome = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/* gengiva inflamada INCHA, não só avermelha: a borda junto dos dentes e as papilas entre eles engrossam, ficam
   arredondadas e descem um pouco sobre o dente. aMargem (0 a 1) diz quão perto da coroa está cada ponto da gengiva;
   é calculada na primeira vez que a gengiva inflama (calculaMargem). Desinflamar = voltar à forma fina e recortada */
const INCHA = { value: 0 };
/* janela da boca (página da gengiva): como nas ilustrações de clínica, a pele fica inteira e só some numa elipse em volta
   da boca; a gengiva e o osso clareiam até a cor da pele na beirada da elipse, então a gengiva se funde no rosto
   (antes a pele inteira ficava translúcida e aparecia a borda dura da gengiva, cara de dentadura) */
const JAN = { uJanC: { value: new THREE.Vector3() }, uJanR: { value: new THREE.Vector2(0.03, 0.02) }, uJanK: { value: 0 }, uCorK: { value: 0 }, uJanCor: { value: lin(0.90, 0.88, 0.84) },
  uVeR: { value: new THREE.Vector2(0.045, 0.034) } };   // pele translúcida (prótese, gengiva): só nesta elipse em volta das arcadas
const JAN_V = "varying vec3 vJanP;\n", JAN_VP = "\n vJanP = (modelMatrix * vec4(transformed, 1.0)).xyz;";
const JAN_F = "uniform vec3 uJanC;\nuniform vec2 uJanR;\nuniform float uJanK;\nuniform float uCorK;\nuniform vec3 uJanCor;\nuniform vec2 uVeR;\nvarying vec3 vJanP;\n" +
  // 1 dentro da elipse das arcadas, 0 fora (rosto, olhos, orelhas): fora dela a pele nunca fica transparente.
  // Embaixo vai mais longe (raízes de baixo e queixo), em cima para antes do nariz
  "float veBoca() { vec2 d = (vJanP.xy - uJanC.xy) / uVeR; d.y *= d.y < 0.0 ? 0.8 : 1.0; return 1.0 - smoothstep(0.75, 1.0, length(d)); }\n" +
  // embaixo a elipse é mais alta (a gengiva de baixo aparecia pouco); a pele volta mais cedo em cima
  "float janela() { vec2 d = (vJanP.xy - uJanC.xy) / uJanR; d.y *= d.y < 0.0 ? 0.92 : 1.0; return smoothstep(0.72, 1.0, length(d)); }\n" +
  // corredor bucal: nas fotos os dentes de trás ficam na sombra da bochecha (sem isto a arcada parecia uma dentadura chapada)
  "float corredor() { return 1.0 - 0.45 * uCorK * smoothstep(0.35, 0.85, abs(vJanP.x - uJanC.x) / uJanR.x); }\n";
function comJanela(sh) {
  Object.assign(sh.uniforms, JAN);
  sh.vertexShader = JAN_V + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>" + JAN_VP);
  sh.fragmentShader = JAN_F + sh.fragmentShader;
}
const VEST = { value: 0 };
function incha(mat, malha) {
  const g = malha.geometry;
  if (!g.attributes.aMargem) g.setAttribute("aMargem", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  if (!g.attributes.aBorda) g.setAttribute("aBorda", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  const u = { uInch: INCHA, uCoroa: { value: new THREE.Vector3(0, -1, 0) }, uEsc: { value: 1 }, uCorM: { value: lin(0.55, 0.06, 0.11) },
    uVest: VEST, uVBorda: { value: 0 }, uVDir: { value: 1 } };
  mat.userData.incha = u;
  mat.transparent = true;   // para sumir no vestíbulo (página da gengiva); no resto a gengiva fica com alfa 1
  // como nas fotos de gengivite: o vermelho-escuro (quase vinho) fica na borda e nas papilas, que incham redondas e
  // rolam sobre o dente; mais longe dos dentes a gengiva continua rosa. A borda inchada fica lisa e brilhante (sem o pontilhado)
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = "attribute float aMargem;\nattribute float aBorda;\nvarying float vBorda;\nuniform float uInch;\nuniform vec3 uCoroa;\nuniform float uEsc;\nvarying float vMargem;\nvarying vec3 vPosG;\nvarying float vAltG;\n" + sh.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n vBorda = aBorda;\n vPosG = position * uEsc;\n vAltG = (modelMatrix * vec4(transformed, 1.0)).y;\n float mS = aMargem * aMargem * (3.0 - 2.0 * aMargem);\n float inchaM = uInch * mS;\n vMargem = mS;\n" +
      // borda enrolada: incha mais no meio da faixa da margem (arredonda) e desce sobre o dente
      // (na ponta da papila empurra menos: ali as normais abrem e o empurrão virava espinho)
      " float rola = uInch * smoothstep(0.1, 0.55, aMargem) * (1.0 - 0.65 * smoothstep(0.7, 1.0, aMargem));\n" +
      // v25: o volume da gengivite vem da forma "Inflamada" (morph do Blender); aqui fica só um resto pequeno
      " transformed += (normalize(objectNormal) * 0.00015 * rola) / uEsc;");
    // pontilhado (casca de laranja) da gengiva sadia: relevo de ~0,4 mm feito no próprio pixel, sem textura.
    // Some longe (quando o ponto fica menor que um pixel piscaria), na borda livre (que é lisa) e quando inflama
    sh.fragmentShader = "varying float vBorda;\nuniform float uInch;\nuniform vec3 uCorM;\nuniform float uVest;\nuniform float uVBorda;\nuniform float uVDir;\nvarying float vMargem;\nvarying vec3 vPosG;\nvarying float vAltG;\n" +
      // ruído de valor (pontos irregulares; com senos dava uma trama regular, parecia tecido)
      "float hs3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n" +
      "float pontilha(vec3 p) { vec3 q = p * 2600.0, i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);\n" +
      "  float a = mix(mix(hs3(i), hs3(i + vec3(1,0,0)), f.x), mix(hs3(i + vec3(0,1,0)), hs3(i + vec3(1,1,0)), f.x), f.y);\n" +
      "  float b = mix(mix(hs3(i + vec3(0,0,1)), hs3(i + vec3(1,0,1)), f.x), mix(hs3(i + vec3(0,1,1)), hs3(i + vec3(1,1,1)), f.x), f.y);\n" +
      "  float n = mix(a, b, f.z); return -n * n; }\n" +
      // ruído suave (interpolado), para manchas de tom sem blocos
      "float vn3(vec3 q) { vec3 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);\n" +
      "  float a = mix(mix(hs3(i), hs3(i + vec3(1,0,0)), f.x), mix(hs3(i + vec3(0,1,0)), hs3(i + vec3(1,1,0)), f.x), f.y);\n" +
      "  float b = mix(mix(hs3(i + vec3(0,0,1)), hs3(i + vec3(1,0,1)), f.x), mix(hs3(i + vec3(0,1,1)), hs3(i + vec3(1,1,1)), f.x), f.y);\n" +
      "  return mix(a, b, f.z); }\n" +
      sh.fragmentShader
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" +
        " { float esc = length(fwidth(vPosG)) * 2600.0;\n" +
        "   float amp = 0.000035 * (1.0 - smoothstep(0.35, 1.1, esc)) * (1.0 - uInch) * (1.0 - smoothstep(0.55, 0.9, vMargem)) * (1.0 - janela() * uJanK);\n" +
        "   if (amp > 0.0) { float h = pontilha(vPosG) * amp;\n" +
        "     vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);\n" +
        "     float det = dot(sx, r1) * faceDirection; vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);\n" +
        "     normal = normalize(abs(det) * normal - gr); } }")
      .replace("#include <color_fragment>", "#include <color_fragment>\n" +
        // v25: variação de tom de tecido vivo (manchas largas de ~3 mm, ±6%), em vez de uma cor chapada de plástico
        " { float t = vn3(vPosG * 330.0) * 0.6 + vn3(vPosG * 110.0 + 7.0) * 0.4; diffuseColor.rgb *= 0.94 + 0.12 * t; }\n" +
        // vermelho concentrado na borda e nas papilas; no inchaço mais forte aparecem pontinhos de sangue na borda (poucos)
        " diffuseColor.rgb = mix(diffuseColor.rgb, uCorM, uInch * smoothstep(0.15, 0.95, vMargem) * 0.75);\n" +
        // sangramento leve: só um fio vermelho-escuro, em trechos, colado na borda (como ao passar o fio dental)
        " { float sg = smoothstep(0.72, 0.86, vn3(vPosG * 900.0)) * smoothstep(0.5, 0.95, vBorda) * smoothstep(0.45, 0.85, uInch);\n" +
        "   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.012, 0.022), sg * 0.75); }\n" +
        " diffuseColor.rgb = mix(diffuseColor.rgb, uJanCor, janela() * uJanK);")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.22, uInch * smoothstep(0.1, 0.8, vMargem));")
      // na beirada da janela a luz também some (só mudar a cor deixava o relevo das raízes como listras verticais)
      // vestíbulo (página da gengiva, rosto translúcido): a gengiva presa (coral) vai uns 4 a 5 mm acima da margem;
      // depois a mucosa, mais vermelha e escura, e então a gengiva some sem borda (antes o osso fazia um rolo de dentadura)
      // v26: a linha onde a gengiva some ondula um pouco (era reta como régua)
      .replace("#include <dithering_fragment>", " { float dv = (vAltG - uVBorda) * uVDir + (vn3(vPosG * 70.0) - 0.5) * 0.0028;\n" +
        "   gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.90, 0.64, 0.70), uVest * smoothstep(0.0075, 0.011, dv));\n" +
        "   gl_FragColor.a *= 1.0 - uVest * smoothstep(0.0095, 0.0145, dv); }\n" +
        " { float jw = janela() * uJanK; gl_FragColor.rgb = mix(gl_FragColor.rgb * corredor(), uJanCor * 0.93, smoothstep(0.25, 0.95, jw)); }\n#include <dithering_fragment>");
    comJanela(sh);
  };
  return mat;
}

/* tira a quantização (inteiros de 16 bits) e aplica uma matriz na malha */
function assa(g, M) {
  for (const nome of ["position", "normal"]) {
    const a = g.attributes[nome]; if (!a || a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue;
    const f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
    g.setAttribute(nome, new THREE.BufferAttribute(f, 3));
  }
  // formas extras (morph: a gengiva dos dentes tortos) guardam só a diferença: levam a parte de giro/escala da matriz
  const L3 = new THREE.Matrix3().setFromMatrix4(M), N3 = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3();
  for (const nome of ["position", "normal"]) {
    const lista = g.morphAttributes[nome]; if (!lista) continue;
    g.morphAttributes[nome] = lista.map((a) => {
      const f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix3(nome === "position" ? L3 : N3); f[i * 3] = v.x; f[i * 3 + 1] = v.y; f[i * 3 + 2] = v.z; }
      return new THREE.BufferAttribute(f, 3);
    });
  }
  g.applyMatrix4(M); g.computeBoundingBox(); g.computeBoundingSphere();
}
/* boca por dentro (palato, língua, úvula, amígdalas): mucosa úmida. A cor do palato e da língua vem por vértice
   (duro rosa-claro, mole mais vermelho; língua com a ponta e as bordas mais vermelhas). Some junto com a pele transparente */
const INTERIOR = new Set(["Lingua", "Palato", "Uvula", "Amigdala_D", "Amigdala_E", "Arco_Posterior"]);
const matsInterior = {};
function matInterior(nome) {
  const corVert = nome === "Lingua" || nome === "Palato";
  const base = nome === "Lingua" ? { roughness: 0.62, sheen: 0.4, sheenColor: 0xffd8d0, sheenRoughness: 0.5 }
    : { roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 };
  const cor = nome.startsWith("Amigdala") ? lin(0.50, 0.17, 0.18) : lin(0.48, 0.13, 0.14);
  const m = new THREE.MeshPhysicalMaterial({ color: corVert ? 0xffffff : cor, vertexColors: corVert, ...base });
  m.userData.boca = true; matsInterior[nome] = m; matsBoca.push(m);
  return m;
}const NOMES = Object.keys(dados.mats.depois_neutro);
const dentes = {}, malhas = {}, placas = {}, ossos = [], GENGIVA = {};
for (const nome of NOMES) {
  const n = no(nome + "_w"); if (!n) continue;
  dentes[nome] = n;
  // a compressão (gltf-transform, 16 bits) guarda a grade de cada malha na matriz do nó.
  // Q = o que sobra depois de tirar a pose do Blender. Ela vai para dentro da malha (em float) e para os filhos,
  // assim cada peça fica no espaço do próprio dente e a matriz do nó pode vir do JSON a cada quadro
  n.updateMatrix();
  const Q = new THREE.Matrix4().fromArray(dados.mats.depois_neutro[nome]).invert().multiply(n.matrix);
  if (n.isMesh) assa(n.geometry, Q);
  for (const f of n.children) {
    f.updateMatrix(); const local = Q.clone().multiply(f.matrix);
    if (f.isMesh) { assa(f.geometry, local); f.position.set(0, 0, 0); f.quaternion.identity(); f.scale.set(1, 1, 1); }
    else local.decompose(f.position, f.quaternion, f.scale);
  }
  n.userData.Q = new THREE.Matrix4();
  n.matrixAutoUpdate = false;
  // a malha pode estar no próprio nó ou num filho "Web_<nome>" (a compressão separa quando o nó tem filhos)
  const m = n.isMesh ? n : n.children.find((c) => c.isMesh && c.name === "Web_" + nome);
  if (!m) continue;
  malhas[nome] = m;
  if (nome.startsWith("Gengiva")) m.material = GENGIVA[nome] = incha(matGengiva.clone(), m);   // uma por arcada: a base da prótese muda só a dela
  else if (nome.startsWith("Osso")) { m.material = matSome; ossos.push(m); }   // osso só aparece no raio-X
  else if (nome.startsWith("Placa")) { m.material = nome.endsWith("antes") ? matPlaca : matPlacaB; m.renderOrder = 2; n.visible = false; placas[nome] = n; }
  else if (INTERIOR.has(nome)) { m.material = matInterior(nome); m.renderOrder = -1; }
  else m.material = matDente;
}
/* dente de verdade não é de cor única (era o que deixava os dentes com cara de sabonete):
   o colo, junto da gengiva, é mais amarelado (a dentina aparece pelo esmalte fino); o terço da ponta é translúcido,
   cinza-azulado, com a borda clara (halo). aCoroa: 0 no colo, 1 na ponta, medido na pose neutra */
const MAT_PONTA = new THREE.Matrix4(), pontaP = new THREE.Vector3();
for (const [nome, m] of Object.entries(malhas)) {
  if (m.material !== matDente) continue;
  const pos = m.geometry.attributes.position, n = pos.count, ys = new Float32Array(n);
  const M = dados.mats.depois_neutro[nome]; MAT_PONTA.fromArray(M || new THREE.Matrix4().toArray());
  let y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < n; k++) { const y = pontaP.fromBufferAttribute(pos, k).applyMatrix4(MAT_PONTA).y; ys[k] = y; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const cima = nome.startsWith("Sup"), coroa = (dados.corte && dados.corte[nome]) || (y1 - y0) * 0.43;   // comprimento da coroa medido no Blender (antes: ~43% do dente)
  const a = new Float32Array(n);
  for (let k = 0; k < n; k++) a[k] = THREE.MathUtils.clamp(cima ? (y0 + coroa - ys[k]) / coroa : (ys[k] - (y1 - coroa)) / coroa, 0, 1);
  m.geometry.setAttribute("aCoroa", new THREE.BufferAttribute(a, 1));
}
matDente.onBeforeCompile = (sh) => {
  sh.vertexShader = "attribute float aCoroa;\nvarying float vCoroa;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vCoroa = aCoroa;");
  sh.fragmentShader = "varying float vCoroa;\n" + sh.fragmentShader
    .replace("#include <color_fragment>", "#include <color_fragment>\n" +
      " float colo = 1.0 - smoothstep(0.0, 0.38, vCoroa), ponta = smoothstep(0.6, 0.97, vCoroa);\n" +
      " diffuseColor.rgb *= mix(vec3(1.0), vec3(0.95, 0.88, 0.74), colo * 0.6);\n" +
      " diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.85, 0.92), ponta * 0.5);\n" +
      // v25: sombra de contato onde a gengiva encosta (separa dente e gengiva) e periquimácias: faixas horizontais
      // muito leves no esmalte (dente de verdade não é uma peça branca lisa)
      " diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 0.09, vCoroa));\n" +
      " diffuseColor.rgb *= 1.0 + 0.007 * sin(vCoroa * 95.0) * (1.0 - ponta);")
    .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor *= mix(1.0, 0.75, smoothstep(0.6, 0.97, vCoroa));")
    .replace("#include <dithering_fragment>", " gl_FragColor.rgb += vec3(0.05, 0.055, 0.06) * smoothstep(0.95, 1.0, vCoroa);\n gl_FragColor.rgb *= corredor();\n#include <dithering_fragment>");
  comJanela(sh);
};
/* rebordo: quando o dente sai (ponte, implante, protocolo), a gengiva cicatrizada fecha o lugar dele.
   Antes ficava o buraco escuro do alvéolo (o PDF de 20/12 pediu "rebordo plausível, sem buraco").
   Uma cúpula de gengiva no colo de cada dente, achatada como o rebordo de verdade; só aparece com o dente sumido */
const matRebordo = new THREE.MeshPhysicalMaterial({ color: matGengiva.color.clone(), roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.4, sheen: 0.4, sheenColor: lin(1.0, 0.45, 0.42), sheenRoughness: 0.55 });
const matRebordoInf = matRebordo.clone();
const rebordos = {};
{
  const esc = new THREE.Vector3(), M = new THREE.Matrix4(), p = new THREE.Vector3();
  for (const [nome, m] of Object.entries(malhas)) {
    if (!/^(Sup|Inf)_[DE]\d$/.test(nome) || !dados.corte || !dados.corte[nome] || !dados.mats.depois_neutro[nome]) continue;
    esc.setFromMatrixScale(M.fromArray(dados.mats.depois_neutro[nome]));
    const colo = dados.corte[nome] / esc.y, pos = m.geometry.attributes.position;   // no espaço do dente: y = do bordo (0) para a raiz
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < pos.count; k++) {
      p.fromBufferAttribute(pos, k);
      if (Math.abs(p.y - colo) > 0.0006) continue;
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }
    if (!(x1 > x0)) continue;
    const geo = new THREE.SphereGeometry(1, 20, 12);
    // mais largo que o colo para encostar nas papilas dos vizinhos; a crista fica 0,6 mm para o lado da coroa
    geo.scale((x1 - x0) * 0.62, 0.0032, (z1 - z0) * 0.6);
    geo.translate((x0 + x1) / 2, colo + 0.0026, (z0 + z1) / 2);
    const r = new THREE.Mesh(geo, nome.startsWith("Inf") ? matRebordoInf : matRebordo);   // cada arcada com a cor da própria gengiva
    r.name = "Rebordo_" + nome; r.visible = false;
    (dentes[nome] || m).add(r);
    rebordos[nome] = r;
  }
}
const acessorios = { braquetes: [], fios: { antes: [], depois: [] } };
const canais = {}, lentes = [], imp = {};
modelo.traverse((o) => {
  if (/^(Braquete|Tubo)_/.test(o.name)) {
    // ordem de colagem: do centro para os lados, primeiro em cima
    const num = +((o.name.match(/_[DE](\d)/) || [0, 4])[1]);
    o.userData.base = o.position.clone(); o.userData.baseS = o.scale.clone(); o.userData.atraso = (num - 1) * 0.11 + (o.name.includes("_Inf_") ? 0.06 : 0);
    acessorios.braquetes.push(o); o.visible = false; o.traverse((m) => { if (m.isMesh) m.material = matMetal; });
  }
  if (/^Fio_(Sup|Inf)_(antes|depois)$/.test(o.name)) { acessorios.fios[o.name.endsWith("antes") ? "antes" : "depois"].push(o); o.visible = false; o.traverse((m) => { if (m.isMesh) m.material = matFio; }); }
  let r;
  if ((r = /^Canal_((Sup|Inf)_[DE]\d)_w$/.exec(o.name)) && o.isMesh) { o.material = matSome; canais[r[1]] = o; }
  if ((r = /^Lente_Sup_([DE])(\d)_w$/.exec(o.name)) && o.isMesh) { o.material = matLente; o.visible = false; o.userData.base = o.position.clone(); o.userData.ordem = +r[2] - 1; lentes.push(o); }
  if ((r = /^Implante_(Pino|Pilar|Coroa)_w$/.exec(o.name)) && o.isMesh) { o.material = r[1] === "Coroa" ? matCoroa : matTitanio; o.visible = false; o.userData.base = o.position.clone(); imp[r[1]] = o; }
});
const CANAL_DOR = "Sup_D1"; // o dente da parada de canal (na página do canal, o que a pessoa tocar)
let canalDor = CANAL_DOR;
// cor das lentes que a pessoa escolhe na página das lentes: natural, clara, bem clara
// (perto do branco a luz satura: "bem clara" ganha um pouco de brilho próprio para se separar da "clara")
// natural: creme claro de dente natural (sRGB ~ 244, 235, 214), três tons acima do marfim antigo (238, 222, 186)
const TONS = [lin(0.905, 0.83, 0.67), lin(0.94, 0.93, 0.89), lin(1, 1, 1)], BRILHO_TOM = [0, 0, 0.09];
// prova: resina de ensaio (bis-acrílica) é mais branca-azulada, fosca e sem o brilho de vidro da porcelana
const COR_PROVA = lin(0.80, 0.82, 0.84);
const corLente = TONS[1].clone();
let brilhoLente = 0;
let tomAlvo = 1;

await cedeModulo(); // devolve o navegador entre as etapas da montagem (o joguinho da tela de carregamento não congela)
/* ---------- raio-X: cópias das malhas na camada 1, brilho na borda (matcap) e soma de luz ---------- */
function matcap(centro, borda) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const x = cv.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, centro); g.addColorStop(0.62, centro); g.addColorStop(1, borda);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const raiox = (tex, op = 1) => new THREE.MeshMatcapMaterial({ matcap: tex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
/* radiografia: cinza, sem cor. O que é mais denso soma mais luz (esmalte e metal brancos, osso cinza);
   a polpa de cada dente escurece por cima; só o canal doente ganha cor */
const RX = {
  pele: raiox(matcap("#020202", "#262626"), 0.55),
  dente: raiox(matcap("#4c4c4c", "#d8d8d8"), 0.72),
  gengiva: raiox(matcap("#050505", "#161616"), 0.5),
  osso: raiox(matcap("#3a3a3a", "#2a2a2a"), 0.85),   // sem brilho na borda: osso é massa, não casca (v28: mais claro, para a lâmina dura ter onde aparecer)
  metal: raiox(matcap("#ffffff", "#ffffff")),
  canal: raiox(matcap("#ff3b26", "#ff8d6a")),
  canalOk: raiox(matcap("#ffffff", "#ffffff")),
  plano: raiox(matcap("#1e7fd6", "#9fd6ff"), 0),        // pino planejado no computador (azul de tela, ainda não existe)
  sobre: raiox(matcap("#3d6f99", "#e6f5ff"), 1),        // dente sob o dedo/mouse (azul claro: "posso tocar aqui")
  marcado: raiox(matcap("#3a0d08", "#ff6a4d"), 0.85),   // dente marcado como "falta"
};
// polpa: escurece o dente por dentro (desenhada depois dele, mistura normal)
const RX_POLPA = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
// de perto, os dentes do outro lado da arcada somavam luz por trás do dente em foco e viravam um borrão branco com
// manchas pretas (polpas). Agora o raio-X apaga o que fica bem atrás do ponto que a câmera olha (só de perto)
const FOCO = { value: 1 }, FADE = { value: 0 };
function apagaAtras(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFoco = FOCO; sh.uniforms.uFade = FADE;
    sh.vertexShader = "varying float vProf;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vProf = -mvPosition.z;");
    sh.fragmentShader = "uniform float uFoco;\nuniform float uFade;\nvarying float vProf;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
      "#include <dithering_fragment>\n gl_FragColor.a *= 1.0 - uFade * smoothstep(0.010, 0.040, vProf - uFoco);");
  };
  mat.customProgramCacheKey = () => "apagaAtras";
}
for (const k of ["pele", "dente", "gengiva", "sobre", "marcado"]) apagaAtras(RX[k]);
/* osso no raio-X (PDF de 20/12): radiografia de verdade mostra o osso esponjoso como uma malha de traves claras
   (~1 mm) com espaços escuros, não um cinza liso. Ruído 3D no espaço do mundo (metros), barato: duas oitavas */
RX.osso.onBeforeCompile = (sh) => {
  sh.uniforms.uFoco = FOCO; sh.uniforms.uFade = FADE;
  sh.vertexShader = "varying float vProf;\nvarying vec3 vMundo;\n" + sh.vertexShader.replace("#include <project_vertex>",
    "#include <project_vertex>\n vProf = -mvPosition.z; vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  sh.fragmentShader = `uniform float uFoco;\nuniform float uFade;\nvarying float vProf;\nvarying vec3 vMundo;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
` + sh.fragmentShader.replace("#include <dithering_fragment>",
    `#include <dithering_fragment>
 vec3 q = vMundo * 900.0;
 float tr = 0.55 * (1.0 - smoothstep(0.0, 0.22, abs(rn(q) - 0.5))) + 0.45 * rn(q * 2.6 + 7.0);
 gl_FragColor.rgb *= 0.8 + 0.4 * tr;
 gl_FragColor.a *= 1.0 - uFade * smoothstep(0.010, 0.040, vProf - uFoco);`);
};
RX.osso.customProgramCacheKey = () => "ossoTrabecular";
apagaAtras(RX_POLPA);
// obturação: enche o canal de branco a partir da ponta da raiz (plano de corte que anda)
const corteCanal = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
RX.canalOk.clippingPlanes = [corteCanal];
renderer.localClippingEnabled = true;
const clonesPele = [];
function clonaRX(m, mat, ordem = 5) {
  const c = new THREE.Mesh(m.geometry, mat); c.layers.set(1); c.renderOrder = ordem; m.add(c); return c;
}
malhasPele.forEach((m) => { if (!m.material.color || m.material.vertexColors) clonesPele.push([m, clonaRX(m, RX.pele)]); });
const rxDente = {};
for (const [nome, n] of Object.entries(malhas)) {
  if (nome.startsWith("Placa") || INTERIOR.has(nome)) continue;   // boca por dentro não aparece na radiografia
  rxDente[nome] = clonaRX(n, nome.startsWith("Gengiva") ? RX.gengiva : nome.startsWith("Osso") ? RX.osso : RX.dente, nome.startsWith("Osso") ? 4 : 5);
}
/* periodonto no raio-X (PDF de 20/12): em volta de cada raiz, dentro do osso, a radiografia mostra uma linha escura fina
   (o ligamento, ~0,2 mm) e por fora dela uma linha clara (a lâmina dura, a parede do alvéolo). Duas cascas da raiz,
   empurradas pela normal só abaixo da crista óssea (~1,5 mm além do colo). No celular só a linha escura (28 desenhos
   a mais, só no raio-X), que é o sinal mais característico; a lâmina dura fica para o computador */
const RX_LIGA = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
RX.lamina = raiox(matcap("#000000", "#7a7a7a"), 0.3);
apagaAtras(RX_LIGA); apagaAtras(RX.lamina);
{
  const esc = new THREE.Vector3(), M = new THREE.Matrix4(), p = new THREE.Vector3(), nv = new THREE.Vector3();
  const casca = (g, colo, d) => {
    const c = new THREE.BufferGeometry(), pos = g.attributes.position, nor = g.attributes.normal, out = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) {
      p.fromBufferAttribute(pos, k); nv.fromBufferAttribute(nor, k);
      const w = THREE.MathUtils.smoothstep(p.y, colo + 0.001, colo + 0.0025);   // 0 na coroa e na crista, 1 dentro do osso
      p.addScaledVector(nv, d * w); out.set([p.x, p.y, p.z], k * 3);
    }
    c.setAttribute("position", new THREE.BufferAttribute(out, 3)); c.setAttribute("normal", nor); c.setIndex(g.index);
    return c;
  };
  for (const [nome, m] of Object.entries(malhas)) {
    if (!/^(Sup|Inf)_[DE]\d$/.test(nome) || !rxDente[nome] || !dados.corte || !dados.corte[nome] || !dados.mats.depois_neutro[nome]) continue;
    esc.setFromMatrixScale(M.fromArray(dados.mats.depois_neutro[nome]));
    const colo = dados.corte[nome] / esc.y;
    const lig = new THREE.Mesh(casca(m.geometry, colo, 0.0002), RX_LIGA);
    lig.layers.set(1); lig.renderOrder = 4.6; rxDente[nome].add(lig);
    if (!CEL) {
      const lam = new THREE.Mesh(casca(m.geometry, colo, 0.00036), RX.lamina);
      lam.layers.set(1); lam.renderOrder = 4.3; rxDente[nome].add(lam);
    }
  }
}
await cedeModulo(); // devolve o navegador entre as etapas da montagem (o joguinho da tela de carregamento não congela)
/* siso (terceiro molar): o modelo vai até o 7. Cada 8 é uma cópia do 7 do mesmo lado, 10% menor, um dente para trás
   (a distância do 6 ao 7, medida nas poses do Blender). Fica no sistema do próprio 7: acompanha sorriso, arcada e raio-X.
   O de baixo à direita (48) pode ficar incluso: deitado para a frente (mesioangular, o caso mais comum) e afundado no osso */
const SISOS = { Sup_D8: "Sup_D7", Sup_E8: "Sup_E7", Inf_D8: "Inf_D7", Inf_E8: "Inf_E7" };
const SISO_INCLUSO = "Inf_D8";
const matSiso = matDente.clone();
const sisos = {};
for (const [s, n7] of Object.entries(SISOS)) {
  const n6 = n7.slice(0, -1) + "6", nd = dentes[n7], m = malhas[n7];
  if (!nd || !m || !dados.mats.depois_neutro[n6]) continue;
  const M7 = new THREE.Matrix4().fromArray(dados.mats.depois_neutro[n7]);
  const M6 = new THREE.Matrix4().fromArray(dados.mats.depois_neutro[n6]);
  const p7 = new THREE.Vector3().setFromMatrixPosition(M7), p6 = new THREE.Vector3().setFromMatrixPosition(M6);
  const local = p7.clone().add(p7.clone().sub(p6).multiplyScalar(0.92)).applyMatrix4(M7.clone().invert());   // um dente para trás, no sistema do 7
  // v28 (PDF de 20/12): o siso não é um 7 menor. As raízes costumam vir fundidas num cone só, mais curtas e
  // mais curtas. A cópia junta as raízes do 7 em volta do eixo e encurta 18%
  const g8 = m.geometry.clone();
  {
    const esc = new THREE.Vector3().setFromMatrixScale(M7), colo = (dados.corte && dados.corte[n7] ? dados.corte[n7] : 0.007) / esc.y;
    const pos = g8.attributes.position, v = new THREE.Vector3(), cen = new THREE.Vector3(); let nc = 0;
    for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k); if (v.y > colo + 0.002) { cen.add(v); nc++; } }
    if (nc) cen.multiplyScalar(1 / nc);
    let ponta = colo; for (let k = 0; k < pos.count; k++) ponta = Math.max(ponta, pos.getY(k));
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      const u = THREE.MathUtils.smoothstep(v.y, colo + 0.0015, colo + 0.009);   // 0 no colo, 1 da metade da raiz em diante
      if (u <= 0) continue;
      const u2 = THREE.MathUtils.smoothstep(v.y, colo + 0.3 * (ponta - colo), ponta - 0.0015);   // perto da ponta as raízes viram uma só
      v.x = cen.x + (v.x - cen.x) * (1 - 0.55 * u - 0.26 * u2); v.z = cen.z + (v.z - cen.z) * (1 - 0.45 * u - 0.34 * u2);
      if (v.y > ponta - 0.0015) v.y -= (v.y - (ponta - 0.0015)) * 0.6 * u2;   // ponta arredondada, não agulha
      v.y = colo + (v.y - colo) * 0.82;
      pos.setXYZ(k, v.x, v.y, v.z);
    }
    g8.computeVertexNormals(); g8.computeBoundingBox();
  }
  const c = new THREE.Mesh(g8, matSiso);
  c.scale.setScalar(0.9); c.position.copy(local);
  const tras = local.clone().setY(0).normalize();
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  const piv = m.geometry.boundingBox.getCenter(new THREE.Vector3()).multiplyScalar(0.9);   // gira em volta do meio do dente, não da origem (na ponta da raiz)
  c.userData = { base: local.clone(), piv, eixo: new THREE.Vector3(0, 1, 0).cross(tras).normalize() };   // eixo de inclinação: de lado a lado do dente
  c.visible = false; nd.add(c); clonaRX(c, RX.dente, 5);
  sisos[s] = c;
}

await cedeModulo(); // devolve o navegador entre as etapas da montagem (o joguinho da tela de carregamento não congela)
/* crianças: dentição de leite (20 dentes: incisivos, canino e dois molares por lado) e os permanentes como germes no osso.
   O dente de leite é uma cópia menor do permanente do mesmo lugar; os molares de leite (4 e 5) copiam a forma do 6,
   porque são molares pequenos e não pré-molares. A cópia encolhe em volta da ponta da coroa, para a borda ficar na mordida.
   O germe é uma cópia do permanente, mais fundo no osso (+y local = raiz), que sobe na idade em que o dente nasce. */
const NASCE = { 6: 0.12, 1: 0.24, 2: 0.38, 4: 0.55, 3: 0.66, 5: 0.76, 7: 0.92 };   // ordem real: 6 e incisivos (6-8 anos) ... 7 (12 anos)
const matLeite = matDente.clone(); matLeite.color.copy(lin(0.95, 0.94, 0.90)); matLeite.roughness = 0.3;   // leite: mais branco e mais opaco
const infancia = [];
for (const n of Object.keys(malhas)) {
  const r = /^(Sup|Inf)_([DE])(\d)$/.exec(n); if (!r) continue;
  const num = +r[3], nd = dentes[n], m = malhas[n];
  const germe = new THREE.Mesh(m.geometry, matSome);
  germe.visible = false; nd.add(germe); clonaRX(germe, RX.dente, 5);
  let leite = null;
  if (num <= 5) {
    const forma = num <= 3 ? m : malhas[r[1] + "_" + r[2] + "6"] || m, f = num <= 3 ? 0.8 : 0.72;
    if (!forma.geometry.boundingBox) forma.geometry.computeBoundingBox();
    const bb = forma.geometry.boundingBox, ponta = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2);
    leite = new THREE.Mesh(forma.geometry, matLeite);
    leite.scale.setScalar(f); leite.userData.base = ponta.multiplyScalar(1 - f);
    leite.visible = false; nd.add(leite); clonaRX(leite, RX.dente, 5);
  }
  infancia.push({ n, num, germe, leite, rx: null });
}

await cedeModulo(); // devolve o navegador entre as etapas da montagem (o joguinho da tela de carregamento não congela)
/* ATM: a mandíbula abre girando e deslizando para a frente na articulação, que fica na frente da orelha
   (medida na pele do próprio modelo: a orelha sai em z ≈ 0,01 m, y ≈ 1,54 m).
   A pele ganha um segundo morph ("abre"), calculado aqui com a mesma dobradiça; os dentes de baixo, o osso e a gengiva
   recebem a matriz da dobradiça por cima da pose. Côndilo, ramo, fossa e disco são feitos aqui e só aparecem no raio-X. */
const ATM_P = new THREE.Vector3(0, 1.535, 0.036), ATM_X = 0.048, ATM_ANG = 0.34;
const ATM_DESLIZA = new THREE.Vector3(0, -0.004, 0.009);   // na abertura grande o côndilo desce pela eminência, uns 9 mm para a frente
const H_ATM = new THREE.Matrix4(), _rATM = new THREE.Matrix4(), _tATM = new THREE.Matrix4();
function matrizATM(f, H) {
  return H.makeTranslation(ATM_P.x + ATM_DESLIZA.x * f, ATM_P.y + ATM_DESLIZA.y * f, ATM_P.z + ATM_DESLIZA.z * f)
    .multiply(_rATM.makeRotationX(ATM_ANG * f)).multiply(_tATM.makeTranslation(-ATM_P.x, -ATM_P.y, -ATM_P.z));
}
const INFERIOR = new Set(Object.keys(dentes).filter((n) => /(^|_)Inf(_|$)/.test(n) || n === "Lingua"));   // a língua desce com a mandíbula
const paiATM = dentes.Inf_D1 ? dentes.Inf_D1.parent : modelo;   // o espaço do próprio modelo (o mesmo das poses)
{
  modelo.updateMatrixWorld(true);
  const paiInv = paiATM.matrixWorld.clone().invert();
  const H1 = matrizATM(1, new THREE.Matrix4()), v = new THREE.Vector3(), w = new THREE.Vector3(), r = new THREE.Vector3();
  const ss = THREE.MathUtils.smoothstep;
  for (const m of malhasPele) {
    const g = m.geometry, pos = g.attributes.position; if (!g.morphAttributes.position) continue;
    const M = paiInv.clone().multiply(m.matrixWorld), inv = M.clone().invert(), d = new Float32Array(pos.count * 3);
    const nor = g.attributes.normal, NM = new THREE.Matrix3().getNormalMatrix(M), nv = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k); w.copy(v).applyMatrix4(M);
      // a linha que separa o que abre: o encontro dos lábios na frente, subindo para trás até a articulação
      const yl = 1.5065 + Math.max(0, 0.1 - w.z) * 0.45;
      // perto da linha os lábios se encostam: a face virada para cima (lábio de baixo) vai, a virada para baixo (lábio de cima) fica
      let lado = w.y < yl - 0.006 ? 1 : w.y > yl + 0.006 ? 0 : -1;
      if (lado < 0) { nv.fromBufferAttribute(nor, k).applyMatrix3(NM).normalize(); lado = ss(nv.y, -0.2, 0.2) * (1 - ss(w.y, yl + 0.002, yl + 0.006)) + (1 - ss(w.y, yl - 0.006, yl - 0.002)) * (1 - ss(nv.y, -0.2, 0.2)); }
      const peso = lado * ss(w.z, ATM_P.z - 0.012, ATM_P.z + 0.012) * ss(w.y, 1.405, 1.45);
      if (peso <= 0) continue;
      r.copy(w).applyMatrix4(H1).sub(w).multiplyScalar(peso).add(w).applyMatrix4(inv).sub(v);
      d[k * 3] = r.x; d[k * 3 + 1] = r.y; d[k * 3 + 2] = r.z;
    }
    g.morphAttributes.position.push(new THREE.BufferAttribute(d, 3));
    if (g.morphAttributes.normal) g.morphAttributes.normal.push(new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    m.updateMorphTargets();
  }
  for (const [, c] of clonesPele) c.updateMorphTargets();
}
await cedeModulo(); // devolve o navegador entre as etapas da montagem (o joguinho da tela de carregamento não congela)
// as peças da articulação, nos dois lados
const mandibula = new THREE.Group(); mandibula.matrixAutoUpdate = false; paiATM.add(mandibula);
const RX_DISCO = raiox(matcap("#5a1a10", "#ff8a6a"), 0.95), RX_RAMO = raiox(matcap("#3a3a3a", "#8a8a8a"), 0.7);
const pecaRX = (g, mat, ordem, pai) => { const m = new THREE.Mesh(g, mat); m.layers.set(1); m.renderOrder = ordem; pai.add(m); return m; };
// um contorno (z, y) vira peça com espessura em x; "afina" puxa a frente do ramo para dentro, até o osso dos molares
function pecaDeContorno(pts, larg, s, x0, afina = 0, liso = false) {
  // liso: curva que passa pelos pontos (osso não tem quina)
  if (liso) pts = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), true, "centripetal").getPoints(160).map((v) => [v.x, v.y]);
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) sh.lineTo(p[0], p[1]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: larg, bevelEnabled: true, bevelThickness: 0.0011, bevelSize: 0.0011, bevelSegments: 3, curveSegments: 4 });
  const a = g.attributes.position;
  for (let k = 0; k < a.count; k++) { const u = a.getX(k), y = a.getY(k), e = a.getZ(k) - larg / 2; a.setXYZ(k, s * (x0 - Math.max(0, u - 0.035) * afina) + s * e, y, u); }
  g.computeVertexNormals(); return g;
}
const RAMO = [[0.0335, 1.531], [0.031, 1.51], [0.0295, 1.49], [0.031, 1.474], [0.037, 1.4665], [0.055, 1.4648], [0.075, 1.4652], [0.09, 1.4665], [0.098, 1.4695], [0.1065, 1.478], [0.1045, 1.4885], [0.1075, 1.4975], [0.098, 1.4968], [0.082, 1.4962], [0.067, 1.4962], [0.0625, 1.505], [0.059, 1.5255], [0.0545, 1.5215], [0.049, 1.5175], [0.0415, 1.527]];   // a mandíbula inteira de um lado: côndilo, ramo, ângulo, borda de baixo, queixo e a crista atrás dos dentes
const FOSSA_C = [[0.0255, 1.5325], [0.029, 1.5385], [0.033, 1.5415], [0.037, 1.5422], [0.041, 1.5412], [0.045, 1.5388], [0.049, 1.5372], [0.053, 1.5376], [0.057, 1.5395], [0.061, 1.542]];
const FOSSA = FOSSA_C.concat(FOSSA_C.slice().reverse().map(([z, y]) => [z, y + 0.0016]));
const juntas = [];
for (const s of [1]) {   // só o lado da câmera: os dois lados juntos davam dois côndilos meio sobrepostos
  const ramo = pecaRX(pecaDeContorno(RAMO, 0.0032, s, 0.0465, 0.576, true), RX_RAMO, 4, mandibula);
  const cond = pecaRX(new THREE.SphereGeometry(0.0045, 24, 16), RX.dente, 5, mandibula);
  cond.position.set(s * ATM_X, ATM_P.y, ATM_P.z); cond.scale.set(1.9, 1, 1.15);
  const fossa = pecaRX(pecaDeContorno(FOSSA, 0.016, s, ATM_X), RX.dente, 5, paiATM);
  const disco = pecaRX(new THREE.SphereGeometry(1, 24, 12), RX_DISCO, 6, paiATM);
  juntas.push({ s, ramo, cond, fossa, disco, assenta: 1, alvo: 1 });
}
let cicloATM = false, cliqueATM = 0;

/* osso vestido de gengiva: o osso tem os calombos das raízes, e de gengiva isso parecia boneco.
   Esta cópia passa por um alisamento de Taubin (alisa sem encolher) e só aparece com a pele transparente;
   o raio-X continua com o osso original */
const OSSO_LISO = {};
function ossoLiso(g) {
  const b = new THREE.BufferGeometry(); b.setAttribute("position", g.attributes.position.clone()); if (g.index) b.setIndex(g.index.clone());
  const m = mergeVertices(b, 1e-5), p = m.attributes.position, idx = m.index.array, n = p.count;
  const viz = Array.from({ length: n }, () => new Set());
  for (let k = 0; k < idx.length; k += 3) { const x = idx[k], y = idx[k + 1], z = idx[k + 2]; viz[x].add(y).add(z); viz[y].add(x).add(z); viz[z].add(x).add(y); }
  const V = viz.map((s) => [...s]), P = p.array, T = new Float32Array(P.length);
  for (let it = 0; it < 60; it++) for (const f of [0.5, -0.53]) {
    for (let v = 0; v < n; v++) {
      const nb = V[v]; let sx = 0, sy = 0, sz = 0;
      if (!nb.length) { T[v * 3] = P[v * 3]; T[v * 3 + 1] = P[v * 3 + 1]; T[v * 3 + 2] = P[v * 3 + 2]; continue; }
      for (const u of nb) { sx += P[u * 3]; sy += P[u * 3 + 1]; sz += P[u * 3 + 2]; }
      const c = 1 / nb.length;
      T[v * 3] = P[v * 3] + f * (sx * c - P[v * 3]); T[v * 3 + 1] = P[v * 3 + 1] + f * (sy * c - P[v * 3 + 1]); T[v * 3 + 2] = P[v * 3 + 2] + f * (sz * c - P[v * 3 + 2]);
    }
    P.set(T);
  }
  // o osso é mais grosso que a gengiva e saía por fora dela em lóbulos: recua 6% para dentro da arcada (no plano da mordida),
  // assim quem aparece é a faixa de gengiva e o osso só preenche atrás
  m.computeBoundingBox(); const cx = (m.boundingBox.min.x + m.boundingBox.max.x) / 2, cz = (m.boundingBox.min.z + m.boundingBox.max.z) / 2;
  for (let v = 0; v < n; v++) { P[v * 3] = cx + (P[v * 3] - cx) * ENCOLHE; P[v * 3 + 2] = cz + (P[v * 3 + 2] - cz) * ENCOLHE; }
  p.needsUpdate = true; m.computeVertexNormals(); m.computeBoundingBox(); m.computeBoundingSphere(); return m;
}
const ENCOLHE = 1;
// o alisamento leva ~50 ms por arcada: faz logo depois de carregar, com o navegador parado, e não no meio da rolagem
// com a tela de carregamento na frente, um pedaço por vez, devolvendo o navegador entre eles: o joguinho continua liso
// (antes era tudo de uma vez e o dentinho congelava); sem a tela, nos intervalos livres
const cede = () => new Promise((r) => setTimeout(r, 0));
const alisa = (a) => { const o = malhas["Osso_" + a]; if (o && !o.userData.geoOriginal) { o.userData.geoOriginal = o.geometry; OSSO_LISO[a] = ossoLiso(o.geometry); } };
// todas as peças escondidas (fio, placa, raio-X...) compilam já, em paralelo; senão cada uma travava a rolagem na primeira vez que aparece
const compila = () => (renderer.compileAsync ? renderer.compileAsync(cena, cam).catch(() => {}) : Promise.resolve());
let compilado;
if (comTela) compilado = (async () => {
  await cede(); alisa("Sup"); await cede(); alisa("Inf");
  await cede(); await compila();
})();
else {
  const ocioso = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  for (const a of ["Sup", "Inf"]) ocioso(() => alisa(a), { timeout: 4000 });
  compilado = new Promise((r) => ocioso(() => compila().then(r), { timeout: 5000 }));
}
/* gengiva de verdade: junto dos dentes, a gengiva presa (firme, da cor da gengiva); uns 8 mm acima, a mucosa,
   mais vermelha e fina, que vira o lábio. Aqui: a cor escurece para a mucosa e some antes de virar o contorno do osso */
function mucosa(mat) {
  const u = { uBorda: { value: 0 }, uDir: { value: 1 } };
  mat.userData.u = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = "varying float vAltura;\n" + sh.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n vAltura = (modelMatrix * vec4(transformed, 1.0)).y;");
    sh.fragmentShader = "uniform float uBorda;\nuniform float uDir;\nvarying float vAltura;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
      "float dBorda = (vAltura - uBorda) * uDir;\n" +
      // some mais cedo (de 10 a 17 mm): o contorno de baixo do osso aparecia como um rolo ondulado, cara de dentadura
      " gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.92, 0.58, 0.64), smoothstep(0.006, 0.012, dBorda));\n" +
      " gl_FragColor.a *= 1.0 - smoothstep(0.010, 0.017, dBorda);\n" +
      " gl_FragColor.rgb = mix(gl_FragColor.rgb, uJanCor, janela() * uJanK);\n#include <dithering_fragment>");
    comJanela(sh);
  };
  return mat;
}

const rxCanal = {};
for (const [nome, c] of Object.entries(canais)) rxCanal[nome] = clonaRX(c, RX_POLPA, 6);
const rxDor = clonaRX(canais[CANAL_DOR], RX.canal, 7), rxObtura = clonaRX(canais[CANAL_DOR], RX.canalOk, 8);
// restauração depois do canal: a coroa do dente fica branca (densa) no raio-X, da câmara do canal para fora
const corteCoroa = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
RX.restaura = raiox(matcap("#d6d6d6", "#ffffff"), 0);
RX.restaura.clippingPlanes = [corteCoroa];
const rxRestaura = new THREE.Mesh(malhas[CANAL_DOR].geometry, RX.restaura);
rxRestaura.layers.set(1); rxRestaura.renderOrder = 9; rxRestaura.visible = false; malhas[CANAL_DOR].add(rxRestaura);
// página do canal: o canal doente vai para o dente que a pessoa tocou
function poeCanal(nome) {
  if (!canais[nome] || nome === canalDor) return;
  canalDor = nome;
  for (const o of [rxDor, rxObtura]) { o.geometry = canais[nome].geometry; canais[nome].add(o); }
  if (malhas[nome]) { rxRestaura.geometry = malhas[nome].geometry; malhas[nome].add(rxRestaura); }
}
const rxImp = {};
for (const [k, o] of Object.entries(imp)) rxImp[k] = clonaRX(o, k === "Coroa" ? RX.dente : RX.metal, 7);
// planejamento: o pino aparece em azul na posição final, parado (irmão do pino, para não sumir junto com ele)
let rxPlano = null;
if (imp.Pino) {
  rxPlano = new THREE.Mesh(imp.Pino.geometry, RX.plano); rxPlano.layers.set(1); rxPlano.renderOrder = 9;
  rxPlano.position.copy(imp.Pino.userData.base); rxPlano.quaternion.copy(imp.Pino.quaternion); rxPlano.scale.copy(imp.Pino.scale);
  imp.Pino.parent.add(rxPlano); rxPlano.visible = false;
}

/* protocolo (página do protocolo): a arcada inteira sem dentes, 4 pinos espalhados (dois na frente, dois atrás)
   e uma prótese única com todos os dentes, que assenta de uma vez. Os pinos são cópias do pino e do pilar do implante,
   presos nos nós dos dentes (mesmo sistema local), com o clone de raio-X junto */
const PINOS_ARCO = { Sup: ["Sup_D2", "Sup_E2", "Sup_D5", "Sup_E5"], Inf: ["Inf_D2", "Inf_E2", "Inf_D5", "Inf_E5"] };
const pinosArco = { Sup: [], Inf: [] };
if (imp.Pino && imp.Pilar) for (const [arco, nomes] of Object.entries(PINOS_ARCO)) nomes.forEach((nome) => {
  const nd = dentes[nome]; if (!nd) return;
  const p = imp.Pino.clone(), pl = imp.Pilar.clone();
  p.userData = { base: imp.Pino.userData.base.clone() }; pl.userData = { base: imp.Pilar.userData.base.clone() };
  p.visible = pl.visible = false; nd.add(p, pl); pinosArco[arco].push([p, pl]);
});
const matProtese = matDente.clone(); matProtese.transparent = true;
// prótese removível: base de acrílico rosa; na prova, cera rosa fosca. Gengiva inflamada: vermelho vivo
const COR_ACRILICO = lin(0.74, 0.30, 0.36), COR_CERA = lin(0.82, 0.52, 0.50), COR_INFLAMADA = lin(0.64, 0.13, 0.12), COR_SAUDAVEL = lin(0.84, 0.47, 0.47), COR_CORAL = lin(0.87, 0.55, 0.52)   /* v25: coral mais claro e menos saturado (fotos de gengiva sadia); antes salmão forte, cara de borracha */, corBase = new THREE.Color();
const noArco = (n, arco) => arco === "ambos" ? true : !!arco && n.startsWith(arco);

/* implante no dente que a pessoa marcou (página do implante). O pino, o pilar e o plano azul mudam de nó:
   cada dente tem o mesmo sistema local (eixo do dente), então as posições do Blender valem em qualquer um.
   A coroa modelada tem forma de incisivo lateral; nos outros dentes a "coroa" é o próprio dente, que acende no lugar */
let alvoImp = "Sup_D2";
const matCoroaDente = matCoroa.clone(); matCoroaDente.transparent = true;
let coroaDente = null;
function poeImplante(nome) {
  if (!dentes[nome] || !malhas[nome] || nome === alvoImp) return;
  alvoImp = nome;
  const nd = dentes[nome];
  for (const o of [imp.Pino, imp.Pilar, imp.Coroa, rxPlano]) if (o) nd.add(o);
  if (coroaDente) coroaDente.removeFromParent();
  coroaDente = null;
  if (nome !== "Sup_D2") {
    const m = malhas[nome];
    coroaDente = new THREE.Mesh(m.geometry, matCoroaDente);
    if (m !== nd) { coroaDente.position.copy(m.position); coroaDente.quaternion.copy(m.quaternion); coroaDente.scale.copy(m.scale); }
    coroaDente.visible = false; nd.add(coroaDente);
    clonaRX(coroaDente, RX.dente, 7);   // aparece também no raio-X (dentes de trás só se veem assim)
  }
}

/* ponte: falta o 14 (primeiro pré-molar de cima, lado direito); o 13 e o 15 são desgastados e as três coroas, presas
   umas nas outras, assentam juntas. As coroas usam a forma dos próprios dentes, como a coroa do implante */
const PONTE_VAO = "Sup_D4", PONTE_PILARES = ["Sup_D3", "Sup_D5"];
const matPonte = matCoroa.clone(); matPonte.transparent = true;
const matPreparo = matDente.clone();   // dente desgastado: mais fosco e um pouco mais escuro (dentina)
matPreparo.color.copy(lin(0.80, 0.70, 0.55)); matPreparo.roughness = 0.6; matPreparo.clearcoat = 0;
const pecasPonte = [];
for (const nome of [PONTE_PILARES[0], PONTE_VAO, PONTE_PILARES[1]]) {
  const nd = dentes[nome], m = malhas[nome]; if (!nd || !m) continue;
  const c = new THREE.Mesh(m.geometry, matPonte);
  if (m !== nd) { c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); }
  c.userData.base = c.position.clone(); c.visible = false; nd.add(c);
  m.userData.esc0 = m.scale.clone();
  pecasPonte.push(c);
}

/* grão de filme por cima do raio-X (só dentro do estêncil) */
const grao = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, forca: { value: 0 } },
  vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `uniform float t; uniform float forca;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
    void main(){ vec2 p = floor(gl_FragCoord.xy / 1.5); float n = h(p) * 0.6 + h(p * 0.5 + 3.1) * 0.4; gl_FragColor = vec4(vec3(n), 1.0) * forca; }`,
  transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
grao.frustumCulled = false;
const cenaGrao = new THREE.Scene(); cenaGrao.add(grao);

/* abertura: o rosto se forma em manchas (ruído) a partir da boca. Dois passes por cima do quadro pronto:
   1) apaga o que ainda não se formou (deixa o canvas transparente ali); 2) desenha a borda de luz */
const FORMA = { value: 0 };
const formaFrag = (borda) => `uniform float p; uniform vec2 res; uniform vec2 centro; uniform vec3 cor;
  float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
  float ru(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec2 uv = gl_FragCoord.xy / res; vec2 d = (uv - centro) * vec2(res.x / res.y, 1.0);
    float n = ru(uv * 4.0) * 0.6 + ru(uv * 11.0 + 7.0) * 0.3 + ru(uv * 27.0 + 3.0) * 0.1;
    float v = length(d) * 0.9 + n * 0.38;
    float lim = mix(0.06, 1.2, p);
    ${borda
      ? "float b = (1.0 - smoothstep(0.0, 0.022, abs(v - lim))) * (1.0 - smoothstep(0.75, 1.0, p)); gl_FragColor = vec4(cor * b, b * 0.6);"
      : "gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(lim - 0.015, lim + 0.015, v));"}
  }`;
const formaUni = { p: FORMA, res: { value: new THREE.Vector2(1, 1) }, centro: { value: new THREE.Vector2(0.5, 0.3) }, cor: { value: new THREE.Color(0xd9a37a) } };
const formaApaga = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: formaUni, vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: formaFrag(false),
  transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
const formaBorda = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: formaUni, vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: formaFrag(true),
  transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
  // a borda só aparece onde já há rosto desenhado (multiplica pelo alfa do que está no canvas); o alfa não muda
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
formaApaga.frustumCulled = formaBorda.frustumCulled = false; formaBorda.renderOrder = 1;
const cenaForma = new THREE.Scene(); cenaForma.add(formaApaga, formaBorda);
let formado = calmo ? 1 : 0;   // 0 a 1, em ~1,9 s depois que o modelo chega

/* lente: disco na tela que escreve o estêncil e escurece o fundo */
const cenaMascara = new THREE.Scene();
const camMascara = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
const disco = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({
  color: 0x121314, transparent: true, opacity: 0.94, depthTest: false, depthWrite: false, toneMapped: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
cenaMascara.add(disco);

/* ---------- estado: alvo (da página) e atual (suave) ---------- */
const decomp = (arr) => { const m = new THREE.Matrix4().fromArray(arr), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return { p, q, s }; };
const POSES = {};
for (const k of Object.keys(dados.mats)) { POSES[k] = {}; for (const [n, a] of Object.entries(dados.mats[k])) POSES[k][n] = decomp(a); }
const CAM = { hero: { p: v3(dados.cam.hero.pos), a: v3(dados.cam.hero.alvo) }, perto: { p: v3(dados.cam.perto.pos), a: v3(dados.cam.perto.alvo) } };
// computador: o 3D vai até o topo da janela, atrás do cabeçalho. O rosto inteiro desce 1 cm no quadro
// para a testa e os olhos não ficarem atrás dos botões
if (innerWidth > 760) { CAM.hero.p.y += 0.01; CAM.hero.a.y += 0.01; }

/* valores que andam suave: pino, coroa, placa, lentes e obturação têm o próprio "relógio" (0 a 1) */
const alvo = { sorriso: 0, perto: 0, alinhado: 1, amarelo: 0, raiox: 0, lente: 0, pino: 0, coroa: 0, placa: 0, facetas: 0, obtura: 0, dor: 0, frio: 0, bq: 0, fio: 0, tarde: 0, planoV: 0, prova: 0, restaura: 0, pinos: 0, protese: 0, base: 0, cera: 0, inflama: 0, vepele: 0, janela: 0, vest: 0, vao: 0, prepara: 0, ponte: 0, siso: 0, inclui: 0, extrai: 0, crianca: 0, idade: 0, atm: 0, abre: 0, preso: 0 };
const atual = { ...alvo };
let flags = { braquete: false, fio: false, falta: false, marcar: false, um: false, arcada: null };
let sobre = null;              // dente sob o mouse/dedo (página do implante)
const marcados = new Set();    // dentes marcados como "falta"

/* menu aberto: o rosto fica atrás, escuro; o grupo sob o mouse gira a câmera um pouco e abre uma lente de raio-X na região */
let menu = null;
function aplicaMenu() {
  for (const c of Object.keys(alvo)) alvo[c] = 0;
  cicloATM = false;   // a boca da ATM não pode continuar abrindo e fechando fora da página dela
  alvo.alinhado = 1;
  flags = { braquete: false, fio: false, falta: false, marcar: false };
  const r = menu.regiao, regiao = r && r !== "familia";
  alvo.lente = regiao ? 1 : 0;
  alvo.dor = r === "dor" ? 1 : 0;
  alvo.perto = regiao ? 0.5 : 0;   // só metade do caminho: "gira um pouco"
}
document.addEventListener("menu", () => {
  menu = window.__menu && window.__menu.aberto ? window.__menu : null;
  if (menu) aplicaMenu(); else aplicaEstado();
});

function aplicaEstado() {
  const st = window.__rosto; if (!st || menu) return;
  const { i, e } = st, N = 5, parada = i >= 1 && i < N;
  // sorriso: aberto nas paradas; contido quando os lábios estão começando a abrir; meio aberto no recuo (mostra o resultado com o rosto)
  alvo.sorriso = parada ? (e.labios === "contido" ? 0.35 : 1) : i === N && e.labios === "sorriso" ? 1 : 0;
  alvo.perto = parada ? 1 : 0;   // no final (i = N) quem manda é a rolagem, no quadro()
  alvo.tarde = i === N ? 1 : 0;
  alvo.alinhado = e.alinha != null ? e.alinha : e.torto ? 0 : 1;   // alinha: 0 a 1, do começo ao fim do tratamento (página do aparelho)
  // amarelo: 1 = amarelado, 0 = cor natural do modelo; negativo = mais claro que o natural (clareamento, até -0,4)
  alvo.amarelo = typeof e.amarelo === "number" ? Math.max(-0.4, Math.min(1, e.amarelo)) : e.amarelo ? 1 : 0;
  alvo.prova = e.prova ? 1 : 0;
  alvo.restaura = e.restaura ? 1 : 0;                                // canal: restauração por cima. Lentes: prova é a resina por cima, antes de decidir
  if (e.tom != null) tomAlvo = e.tom;
  alvo.raiox = parada && e.raiox ? 1 : 0;
  alvo.lente = 0;   // a lente de raio-X da primeira tela saiu (desenhava a cena duas vezes)
  alvo.pino = e.implante ? 1 : 0;
  alvo.coroa = e.coroa ? 1 : 0;
  alvo.placa = e.placa ? 1 : 0;
  alvo.facetas = e.facetas ? 1 : 0;
  alvo.dor = i === 4 && !e.canal && !e.marcar ? (e.limpa ? 0.3 : 1) : 0;   // limpa: o nervo inflamado sai, sobra pouco vermelho
  alvo.obtura = i === 4 && e.canal ? 1 : 0;
  alvo.frio = parada && i !== 3 && !e.recua ? 1 : 0;   // luz esfria nas paradas clínicas; na de cor fica neutra
  flags = { braquete: !!e.braquete, fio: !!e.fio, falta: !!e.falta, marcar: !!e.marcar, um: e.marcar === 2, arcada: e.arcada || null };   // marcar 2: um dente só (canal)
  alvo.pinos = e.pinos ? 1 : 0;       // protocolo: os pinos entram
  alvo.protese = e.protese ? 1 : 0;   // protocolo: a prótese inteira assenta
  alvo.base = e.base ? 1 : 0;         // prótese removível: a base rosa de acrílico cobre a gengiva
  alvo.cera = e.cera ? 1 : 0;         // prova: dentes montados em cera, antes do acrílico
  alvo.vao = e.vao ? 1 : 0;           // ponte: o dente que falta
  alvo.prepara = e.prepara ? 1 : 0;   // ponte: os vizinhos são desgastados
  alvo.ponte = e.ponte ? 1 : 0;       // ponte: as três coroas assentam juntas
  alvo.siso = e.siso ? 1 : 0;         // siso: os quatro terceiros molares aparecem
  alvo.inclui = e.incluso ? 1 : 0;    // siso: o de baixo à direita deita e afunda no osso
  alvo.extrai = e.extrai ? 1 : 0;     // siso: o incluso sai
  alvo.crianca = e.crianca ? 1 : 0;   // crianças: dentes de leite no lugar dos permanentes
  alvo.idade = typeof e.idade === "number" ? e.idade : 0;   // 0 = 3 anos (só leite), 1 = 12 anos (todos permanentes)
  alvo.atm = e.atm ? 1 : 0;           // ATM: a articulação aparece no raio-X
  cicloATM = e.abre === "ciclo";       // abre e fecha sozinha, devagar
  alvo.abre = typeof e.abre === "number" ? e.abre : e.abre && !cicloATM ? 1 : 0;
  alvo.preso = e.preso ? 1 : 0;       // disco deslocado para a frente: estala ao abrir
  alvo.vepele = e.vepele ? 1 : 0;     // a pele fica quase transparente
  // gengiva: a janela em volta da boca foi desligada (18/12 v24, pedido do dono): volta o rosto todo translúcido,
  // como no implante. O código da janela fica, sem uso, caso volte
  alvo.janela = 0;
  alvo.vest = e.vepele && !e.arcada ? 1 : 0;   // gengiva: a própria gengiva some no vestíbulo, sem o osso por cima
  alvo.inflama = typeof e.inflama === "number" ? e.inflama : e.inflama ? 1 : 0;   // gengiva inflamada (0 a 1)
  alvo.bq = e.braquete ? 1 : 0;
  alvo.fio = e.fio ? 1 : 0;
  alvo.planoV = e.plano ? 1 : 0;
  if (!e.marcar) sobre = null;
}
document.addEventListener("rosto", aplicaEstado);
aplicaEstado();

/* ---------- câmera de cada parada (ROTEIRO-CAMERA.md) ----------
   Órbita em volta de um ponto: az = giro (0 = de frente, + = lado direito do paciente), el = altura,
   h = altura do quadro em metros, mm = lente. A distância sai de h e da lente, então trocar de lente não muda o tamanho do assunto. */
const CENTRO = Object.fromEntries(Object.entries(dados.dente_centro || {}).map(([k, v]) => [k, v3(v)]));
const BOCA = CAM.perto.a.clone();
const GRAUS = Math.PI / 180;
const lerp = THREE.MathUtils.lerp, sobe = (t) => t * t * (3 - 2 * t); // saída e chegada suaves
function planoDaParada(i, e, q) {
  const p = { x: BOCA.x, y: BOCA.y, z: BOCA.z, az: 10, el: 2, h: 0.085, mm: 85 };
  if (e.marcar) {
    // marcar os dentes que faltam: de frente, a arcada inteira, um pouco de cima para separar a de cima da de baixo
    // a pessoa pode girar arrastando (giroMarcar)
    // no celular a faixa do 3D é baixa e larga: com o quadro do computador a arcada ficava pequena e apagada no meio
    Object.assign(p, { az: giroMarcar.az, el: 14 + giroMarcar.el, h: innerWidth < 761 ? 0.064 : 0.082, mm: 100 });
  } else if (i === 1 && (e.arcada || e.vepele)) {   // vepele sem arcada: gengiva, de frente, com todos os dentes
    // protocolo: de frente, a arcada inteira; com os pinos, sobe para o osso e abre o quadro; com a prótese, 3/4 para dar volume
    const baixo = e.arcada === "Inf", ambos = e.arcada === "ambos" || !e.arcada;   // gengiva: as duas arcadas no centro
    const raiz = e.pinos && !e.protese ? 1 : 0;
    // o centro do quadro vai para o meio da arcada com as raízes (a boca fica na borda dela): antes a arcada ficava no pé da tela
    const dy = ambos ? 0 : (baixo ? -1 : 1) * (0.008 * raiz - 0.009 * (1 - raiz));
    Object.assign(p, { y: BOCA.y + dy, az: e.protese ? 20 : 0, el: baixo ? 12 : 6, h: 0.088 + 0.014 * raiz, mm: 100 });
    // gengiva: mesmo quadro do implante (18/12 v24: o close da boca foi reprovado pelo dono)
  } else if (i === 1 && e.atm) {
    // ATM: no raio-X, de lado, da articulação aos dentes da frente; sem raio-X, 3/4 para ver a boca abrir
    if (e.raiox) Object.assign(p, { x: 0, y: 1.501, z: 0.07, az: 88, el: 1, h: 0.118, mm: 200 });   // lente longa: os dois lados quase se sobrepõem, como na radiografia
    else Object.assign(p, { y: BOCA.y - 0.002, az: 18, el: 4, h: 0.062, mm: 100 });
  } else if (i === 1 && e.crianca) {
    // crianças: de frente no sorriso
    // no raio-X: de lado nos molares de leite, como a panorâmica (o germe do pré-molar fica embaixo do molar de leite)
    const d = CENTRO.Inf_D5 || BOCA, lado = d.x < 0 ? -1 : 1;
    if (e.raiox) Object.assign(p, { x: d.x, y: d.y + 0.009, z: d.z, az: lado * 72, el: 2, h: 0.085, mm: 100 });
    else Object.assign(p, { az: 8, el: 3, h: 0.06, mm: 100 });
  } else if (i === 1 && e.siso) {
    // siso: de lado, na altura do 47/48, como uma radiografia panorâmica cortada no fundo da boca
    const d = CENTRO.Inf_D7 || BOCA, lado = d.x < 0 ? -1 : 1;
    Object.assign(p, { x: d.x, y: d.y + 0.006, z: d.z - 0.004, az: lado * 78, el: 2, h: 0.062, mm: 100 });
  } else if (i === 1 && e.vao) {
    // ponte: 3/4 do lado do vão, um pouco de baixo para ver as coroas por inteiro
    const d = CENTRO[PONTE_VAO] || BOCA, lado = d.x < 0 ? -1 : 1;
    Object.assign(p, { x: d.x, y: d.y - 0.002, z: d.z, az: lado * 22, el: -2, h: 0.054, mm: 100 });
  } else if (i === 1) {
    // implante: 3/4 do lado do dente que falta; quando o pino entra, gira 30° para quase perfil e sobe para a raiz
    // o dente do implante pode estar de qualquer lado (página do implante): o giro troca de sinal do lado -x,
    // e nos dentes de baixo a câmera sobe um pouco e a raiz fica para baixo
    const d = CENTRO[alvoImp] || BOCA, lado = d.x < 0 ? -1 : 1, baixo = alvoImp.startsWith("Inf");
    const pino = e.implante && !e.coroa ? 1 : 0;
    // dentes de trás ficam escondidos pela bochecha num giro grande: quanto mais para trás, menos giro
    // incisivo central: quase de frente (num giro grande o canto oposto da boca aparece de raspão e serrilhado)
    const num = +alvoImp.slice(-1), tras = THREE.MathUtils.clamp((num - 2) / 5, 0, 1);
    const giro = num === 1 ? 0.35 : 1 - 0.55 * tras;
    const az = lado * (32 + 30 * pino) * giro;
    if (!baixo) Object.assign(p, { x: d.x, y: d.y + 0.006 * pino, z: d.z, az, el: 4, h: 0.058 + 0.012 * pino, mm: 100 });
    else Object.assign(p, { x: d.x, y: d.y - 0.004 - 0.006 * pino, z: d.z, az, el: 10, h: 0.058 + 0.012 * pino, mm: 100 });   // -4 mm: no sorriso a mandíbula desce
    if (e.coroa) Object.assign(p, { az: lado * 38 * giro, y: d.y + (baixo ? 0.002 : -0.003), h: 0.05 });   // acompanha a coroa
  } else if (i === 2) {
    // tortos: de frente na altura da boca; com o fio, órbita lenta de -20° a +20°
    Object.assign(p, { az: lerp(-20, 20, sobe(q)), el: 1, h: 0.066, mm: 100 });
  } else if (i === 3) {
    // cor: começa meio de lado (30°) para mostrar que a lente é fina e termina de frente
    Object.assign(p, { az: lerp(32, 4, sobe(THREE.MathUtils.clamp((q - 0.35) / 0.6, 0, 1))), el: 3, h: 0.05, mm: 120 });
  } else if (i === 4) {
    // dor: como a radiografia periapical (2 a 3 dentes, raiz inteira), levemente de lado; aproximação lenta no tratamento.
    // De perfil os dentes se sobrepõem no raio-X e o canal some no meio deles
    // no dente que a pessoa tocou: do lado dele; dente de trás pede mais giro (a radiografia de molar é tirada de lado)
    const d = CENTRO[canalDor] || BOCA, lado = d.x < 0 ? -1 : 1, num = +canalDor.slice(-1);
    const tras = THREE.MathUtils.clamp((num - 2) / 5, 0, 1);
    Object.assign(p, { x: d.x, y: d.y + 0.001, z: d.z, az: lado * (14 + 46 * tras), el: canalDor.startsWith("Inf") ? 6 : 0, h: lerp(0.04, 0.034, sobe(q)), mm: 120 });
  }
  if (i === 5) {
    // sorriso final: começa perto da boca (120 mm) e a câmera recua em arco até o rosto (o arco e a lente de 70 mm vêm da mistura com o hero)
    Object.assign(p, { az: 18, el: 3, h: 0.07, mm: 120 });
  }
  if (e.recua) {
    // volta ao rosto: nariz ao queixo, 3/4, lente de 85 mm
    Object.assign(p, { x: BOCA.x, y: BOCA.y + 0.016, z: BOCA.z, az: 22, el: 3, h: 0.115, mm: 85 });
  }
  // quadro estreito (celular, ou computador de tela média com o rosto ao lado do texto): abre aos poucos,
  // senão a arcada de lado a lado sai cortada nas bordas
  p.h *= cam.aspect < 0.9 ? 1.3 : 1 + 0.3 * THREE.MathUtils.clamp((1.3 - cam.aspect) / 0.4, 0, 1);
  return p;
}
/* menu: cada grupo de tratamento olha para uma região (ROTEIRO-CAMERA.md, "Menu") */
const MEIO = (a, b) => (a && b ? a.clone().add(b).multiplyScalar(0.5) : BOCA);
const REGIAO = {
  perdi: { c: CENTRO.Sup_D4 || BOCA, az: 38, el: 6, h: 0.07, mm: 100 },             // o lado de cima
  alinhar: { c: BOCA, az: 0, el: 2, h: 0.07, mm: 100 },                              // a frente
  cor: { c: MEIO(CENTRO.Sup_D1, CENTRO.Sup_E1), az: 6, el: 3, h: 0.055, mm: 120 },   // os dentes da frente
  dor: { c: CENTRO[CANAL_DOR] || BOCA, az: 14, el: 0, h: 0.05, mm: 120 },           // um dente só
};
function planoDoMenu(r) {
  const g = REGIAO[r] || { c: BOCA, az: -12, el: 2, h: 0.085, mm: 85 };
  return { x: g.c.x, y: g.c.y, z: g.c.z, az: g.az, el: g.el, h: g.h, mm: g.mm };
}

/* marcar dentes: clique ou toque num dente da arcada (no raio-X) */
const DENTES = NOMES.filter((n) => /^(Sup|Inf)_[DE]\d$/.test(n) && malhas[n]);
const malhaParaNome = new Map(DENTES.map((n) => [malhas[n], n]));
const raio = new THREE.Raycaster(), ptr = new THREE.Vector2();
function denteEm(ev) {
  const r = canvas.getBoundingClientRect();
  ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raio.setFromCamera(ptr, cam);
  const hit = raio.intersectObjects([...malhaParaNome.keys()], false)[0];
  if (hit) return malhaParaNome.get(hit.object);
  // dedo não é ponteiro (e a raiz no raio-X não pega no raio): vale o dente cuja caixa na tela contém o toque,
  // com folga de ~3% da largura; entre vários, o de centro mais perto
  const px = ev.clientX - r.left, py = ev.clientY - r.top, folga = Math.max(8, r.width * 0.03);
  let melhor = null, dMin = Infinity;
  for (const n of DENTES) {
    const m = malhas[n], g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 8; k++) {
      tmpCentro.set(k & 1 ? g.boundingBox.max.x : g.boundingBox.min.x, k & 2 ? g.boundingBox.max.y : g.boundingBox.min.y, k & 4 ? g.boundingBox.max.z : g.boundingBox.min.z)
        .applyMatrix4(m.matrixWorld).project(cam);
      const sx = (tmpCentro.x + 1) / 2 * r.width, sy = (1 - tmpCentro.y) / 2 * r.height;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    if (px < x0 - folga || px > x1 + folga || py < y0 - folga || py > y1 + folga) continue;
    const d = Math.hypot(px - (x0 + x1) / 2, (py - (y0 + y1) / 2) * 0.5);   // o dente é alto e fino: distância vertical pesa menos
    if (d < dMin) { dMin = d; melhor = n; }
  }
  return melhor;
}
const tmpCentro = new THREE.Vector3();
/* aMargem da gengiva (ver incha): distância de cada ponto da gengiva até a parte do dente que fica fora dela
   (coroa e colo, até 4 mm para dentro da borda). Até ~1 mm: incha inteiro; a partir de ~4,5 mm: nada */
const margemPronta = {};
let margemPendente = false;
function calculaMargem(a) {
  margemPronta[a] = true;
  const g = malhas["Gengiva_" + a]; if (!g || !g.geometry.attributes.aMargem) return;
  modelo.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(g), sup = a === "Sup", pts = [];
  for (const n of DENTES) {
    if (!n.startsWith(a)) continue;
    // metade da coroa junto do colo, medida em cada dente (aCoroa). Antes era uma altura única para a arcada:
    // embaixo, onde a margem da frente fica mais baixa que a de trás, os incisivos ficavam de fora e não inflamavam
    const m = malhas[n], pos = m.geometry.attributes.position, ac = m.geometry.attributes.aCoroa, passo = Math.max(1, Math.floor(pos.count / 400));
    for (let k = 0; k < pos.count; k += passo) {
      const c = ac ? ac.getX(k) : 0;
      if (ac ? c > 0 && c < 0.45 : false) pts.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld));
      else if (!ac) { const p = new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld); if (sup ? p.y < caixa.min.y + 0.004 : p.y > caixa.max.y - 0.004) pts.push(p); }
    }
  }
  if (!pts.length) return;
  // grade de 4,5 mm: além dessa distância o valor é zero, então cada ponto da gengiva só olha as 27 células em volta
  // (antes comparava com todos os pontos dos dentes: ~140 ms no computador, quase 1 s no celular, num quadro só)
  const CEL_M = 0.0045, grade = new Map(), chave = (x, y, z) => x + "," + y + "," + z;
  for (const p of pts) {
    const ch = chave(Math.floor(p.x / CEL_M), Math.floor(p.y / CEL_M), Math.floor(p.z / CEL_M));
    let l = grade.get(ch); if (!l) grade.set(ch, (l = [])); l.push(p);
  }
  const pos = g.geometry.attributes.position, attr = g.geometry.attributes.aMargem, borda = g.geometry.attributes.aBorda, v = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k).applyMatrix4(g.matrixWorld);
    const cx = Math.floor(v.x / CEL_M), cy = Math.floor(v.y / CEL_M), cz = Math.floor(v.z / CEL_M);
    let d2 = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
      const lista = grade.get(chave(cx + i, cy + j, cz + l)); if (!lista) continue;
      for (const q of lista) { const d = v.distanceToSquared(q); if (d < d2) d2 = d; }
    }
    attr.setX(k, d2 === Infinity ? 0 : 1 - THREE.MathUtils.smoothstep(Math.sqrt(d2), 0.0008, 0.0036));   // nas fotos o vermelho fica a ~3 mm da borda; acima, gengiva inserida rosada
    // v27: faixa bem estreita (até ~1 mm do dente) só para o sangramento ficar colado na borda
    borda.setX(k, d2 === Infinity ? 0 : 1 - THREE.MathUtils.smoothstep(Math.sqrt(d2), 0.0004, 0.0011));
  }
  attr.needsUpdate = true; borda.needsUpdate = true;
  // em cima a gengiva inchada desce sobre o dente; embaixo, sobe. A direção vai para o espaço da malha
  const u = GENGIVA["Gengiva_" + a].userData.incha;
  u.uEsc.value = g.matrixWorld.getMaxScaleOnAxis();
  u.uCoroa.value.set(0, sup ? -1 : 1, 0).transformDirection(new THREE.Matrix4().copy(g.matrixWorld).invert());
}
function avisaDentes() { document.dispatchEvent(new CustomEvent("dentes", { detail: [...marcados] })); }
// só dá para marcar dentes onde a página pede; na ATM nunca (o PDF de 20/12 pediu)
const podeMarcar = () => flags.marcar && !menu && alvo.atm < 0.5 && atual.atm < 0.5;
function trocaDente(n) {
  if (!n || !podeMarcar()) return;
  if (flags.um) {   // canal: um dente só; tocar no mesmo desmarca
    const tinha = marcados.has(n); marcados.clear(); if (!tinha) marcados.add(n);
    poeCanal(marcados.size ? n : CANAL_DOR);
  } else {
    marcados.has(n) ? marcados.delete(n) : marcados.add(n);
    poeImplante(marcados.size ? [...marcados][0] : "Sup_D2");   // o implante dos passos vai no primeiro dente marcado
  }
  avisaDentes();
}
corpo.addEventListener("pointermove", (ev) => {
  if (!podeMarcar()) return;
  const n = denteEm(ev);
  if (n !== sobre) { sobre = n; corpo.style.cursor = n ? "pointer" : ""; document.dispatchEvent(new CustomEvent("dente-sobre", { detail: n })); }
});
corpo.addEventListener("pointerleave", () => { if (sobre) { sobre = null; document.dispatchEvent(new CustomEvent("dente-sobre", { detail: null })); } });
/* marcar dentes: arrastar gira a arcada (para ver e tocar os dentes de trás); toque curto continua marcando.
   No celular só o arrasto para os lados gira: o arrasto para cima e para baixo continua rolando a página (touch-action: pan-y) */
const giroMarcar = { az: 0, el: 0 };
let arrasto = null, arrastou = false;
corpo.addEventListener("pointerdown", (ev) => {
  if (!podeMarcar()) return;
  arrasto = { x: ev.clientX, y: ev.clientY, az: giroMarcar.az, el: giroMarcar.el, id: ev.pointerId, toque: ev.pointerType !== "mouse" };
  arrastou = false;
});
addEventListener("pointermove", (ev) => {
  if (!arrasto || ev.pointerId !== arrasto.id) return;
  const dx = ev.clientX - arrasto.x, dy = arrasto.toque ? 0 : ev.clientY - arrasto.y;
  if (!arrastou && Math.hypot(dx, dy) < 8) return;   // menos que isso é toque, não arrasto
  if (!arrastou) { arrastou = true; corpo.classList.add("girando"); document.body.classList.add("girou"); }
  giroMarcar.az = THREE.MathUtils.clamp(arrasto.az - dx * 0.32, -75, 75);
  giroMarcar.el = THREE.MathUtils.clamp(arrasto.el + dy * 0.22, -12, 36);
}, { passive: true });
const soltaArrasto = () => { arrasto = null; corpo.classList.remove("girando"); };
addEventListener("pointerup", soltaArrasto); addEventListener("pointercancel", soltaArrasto);
corpo.addEventListener("click", (ev) => {
  if (arrastou) { arrastou = false; return; }   // o fim de um giro não marca dente
  if (podeMarcar()) trocaDente(denteEm(ev));
});
// a lista de botões (odontograma) da página também marca e acende
document.addEventListener("marca-dente", (ev) => trocaDente(ev.detail));
document.addEventListener("acende-dente", (ev) => { sobre = ev.detail || null; });
const planoAlvo = planoDaParada(1, {}, 0), plano = { ...planoAlvo };
const pPlano = new THREE.Vector3(), aPlano = new THREE.Vector3();
function posicaoDoPlano(pl) {
  aPlano.set(pl.x, pl.y, pl.z);
  const fov = 2 * Math.atan(18 / pl.mm), dist = (pl.h / 2) / Math.tan(fov / 2);
  const a = pl.az * GRAUS, el = pl.el * GRAUS;
  pPlano.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(dist).add(aPlano);
  return fov / GRAUS;
}

/* mouse: a cabeça acompanha um pouco */
let mx = 0, my = 0, rx = 0, ry = 0;
addEventListener("pointermove", (ev) => { mx = (ev.clientX / innerWidth) * 2 - 1; my = (ev.clientY / innerHeight) * 2 - 1; }, { passive: true });

/* ---------- tamanho ---------- */
/* celular: o rosto ocupa a tela inteira, atrás do texto (CSS "fundo"). O quadro que a câmera compõe (rosto, arcada, dente)
   é só o espaço livre entre o cabeçalho e o texto: setViewOffset desenha a tela toda, mas com o assunto centrado nesse espaço */
const textoPalco = fixo.querySelector(".texto-palco"), barraTopo = document.querySelector(".barra");
const emFundo = () => innerWidth <= 760 && !!textoPalco && getComputedStyle(textoPalco).position === "absolute";
let tamAnt = "";
// enquadramento do celular: anda suave quando o texto muda de altura (troca de passo), sem pulo
const quadroAlvo = { livre: 0, topo: 0, w: 1, h: 1 }, quadroAtual = { livre: 0, topo: 0, w: 1, h: 1 };
function aplicaQuadro() {
  const { livre, topo, w, h } = quadroAtual, centro = topo + livre / 2;
  cam.aspect = w / livre;
  cam.setViewOffset(w, livre, 0, -(centro - livre / 2), w, h);
}
function andaQuadro(k) {
  if (!quadroAtual.livre || !emFundo()) return false;
  const d = quadroAlvo.livre - quadroAtual.livre, dt = quadroAlvo.topo - quadroAtual.topo;
  if (Math.abs(d) < 0.5 && Math.abs(dt) < 0.5) {
    if (d || dt) { quadroAtual.livre = quadroAlvo.livre; quadroAtual.topo = quadroAlvo.topo; aplicaQuadro(); cam.updateProjectionMatrix(); }
    return false;
  }
  quadroAtual.livre += d * k; quadroAtual.topo += dt * k; aplicaQuadro(); cam.updateProjectionMatrix(); return true;
}
function ajusta() {
  const r = corpo.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  // a barra de endereço do celular aparece e some na rolagem: só recria o desenho se o tamanho mudou de verdade
  const pr = razao(w, h), chave = w + "x" + h + "@" + pr.toFixed(2);
  if (chave !== tamAnt) { tamAnt = chave; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); }
  if (emFundo()) {
    const topo = Math.max(56, barraTopo ? barraTopo.getBoundingClientRect().bottom - r.top : 64);
    // o espaço livre vai até o bloco de texto que está na tela (antes era o mais alto de todos: com a lista de dentes
    // do começo, o rosto ficava pequeno em todos os passos, mesmo quando o texto era curto)
    const ativo = textoPalco.querySelector(".bloco.on") || textoPalco;
    const baseTexto = Math.min(textoPalco.getBoundingClientRect().bottom, ativo.getBoundingClientRect().top) - r.top;
    fixo.style.setProperty("--texto-h", Math.round(h - baseTexto) + "px");
    // mais alto que largo, a câmera fecha dos lados e corta a arcada: o quadro não passa de ~1,05 vez a largura
    // (o que sobra fica em cima, entre o cabeçalho e o rosto)
    const livreMax = Math.max(h * 0.3, baseTexto - topo - 6), livre = Math.min(livreMax, w * 1.05);
    quadroAlvo.livre = livre; quadroAlvo.topo = topo + (livreMax - livre) * 0.6; quadroAlvo.w = w; quadroAlvo.h = h;
    if (!quadroAtual.livre || quadroAtual.w !== w || quadroAtual.h !== h) Object.assign(quadroAtual, quadroAlvo);
    aplicaQuadro();
  } else {
    quadroAtual.livre = 0;
    cam.clearViewOffset();
    cam.aspect = w / h;
  }
  cam.updateProjectionMatrix();
  camMascara.left = -w / 2; camMascara.right = w / 2; camMascara.top = h / 2; camMascara.bottom = -h / 2; camMascara.updateProjectionMatrix();
  mudou++;   // tamanho novo: pede um quadro novo
}
new ResizeObserver(ajusta).observe(corpo);
// o texto do palco troca de bloco (e de altura) com a rolagem e com o idioma: o espaço livre do rosto acompanha
if (textoPalco) new ResizeObserver(() => { if (emFundo()) ajusta(); }).observe(textoPalco);
if (textoPalco) new MutationObserver(() => { if (emFundo()) ajusta(); }).observe(textoPalco, { subtree: true, attributes: true, attributeFilter: ["class"] });
ajusta();

/* ---------- laço ---------- */
let visivel = true;
new IntersectionObserver(([en]) => { visivel = en.isIntersecting; }).observe(corpo);
let tAnt = performance.now(), tempo = 0;
const relogio = { update(t) { this.d = Math.max(0, (t - tAnt) / 1000); tAnt = t; tempo += this.d; }, getDelta() { return this.d || 0; }, getElapsed() { return tempo; } };
const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpM = new THREE.Matrix4();
const pA = new THREE.Vector3(), pB = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
let raioLente = 0;
const caixaFio = new THREE.Box3(), clique = { placa: 0, coroa: 0, protese: 0 };
fixo.classList.add("vivo"); fixo.classList.remove("carregando");
setTimeout(() => linha.remove(), 1500);

// ritmo: mede o tempo entre quadros desenhados seguidos.
// Lento (média acima de 40 ms): no celular primeiro trava em 30 quadros por segundo (30 constantes parecem mais lisos que 40 tremidos);
// continuando lento, desenha com menos pixels. Sobrando tempo, os pixels voltam aos poucos
const ritmo = { soma: 0, n: 0, ult: 0, limite: LEVE ? 30 : 0, folga: 0 };
let assinAnt = [], desenhou = false, ultDesenho = 0;

/* aquecimento, atrás da tela de carregamento: desenha a cena em três estados extremos (tudo pela metade, tudo ligado, tudo desligado),
   com raio-X e lente juntos. Cada efeito que existe em alguma parada é montado e enviado à placa de vídeo agora,
   e não no meio da rolagem (no celular, montar um efeito leva de 100 a 500 ms: era a travada ao chegar numa parada nova) */
const AQUECE = comTela && !calmo ? [0.5, 1, 0] : [];
let aquece = comTela ? -1 : AQUECE.length, guardaFlags = null;   // -1: esperando os efeitos compilarem; -2: enviando as malhas
if (comTela) compilado.then(() => { avisa(0.88); aquece = -2; });

/* envio das malhas aos poucos: no primeiro desenho a placa de vídeo recebia todas as malhas e as deformações do sorriso
   de uma vez (~300 ms no computador, mais de 1 s num celular: o joguinho congelava). Aqui vão algumas por quadro,
   desenhadas num único pixel. Cada cópia usa a mesma geometria e o mesmo material da peça, então o que sobe fica guardado
   para a peça de verdade, e o programa da placa de vídeo é o mesmo já compilado (as luzes entram na mesma camada) */
// aqueceFase: 0 = estado novo, 1 = compilando aos poucos, 3 = esperando a placa de vídeo, 2 = pronto para desenhar.
// Enquanto "promessas" existe, desenhar só anota as peças; elas compilam algumas por quadro (compilar todas juntas levava ~180 ms)
let aqueceFase = 0, promessas = null, filaComp = [], pendentes = [];
const desenhaDeVerdade = renderer.render.bind(renderer);
renderer.render = (s, c) => {
  if (!promessas) return desenhaDeVerdade(s, c);
  const mask = c.layers.mask;
  s.traverse((o) => { if (o.material && (o.isMesh || o.isLine || o.isPoints)) filaComp.push([o, c, mask, s]); });
};
function compilaPedaco() {
  const t0 = performance.now();
  while (filaComp.length && performance.now() - t0 < 5) {
    const [o, c, mask, s] = filaComp.shift(), antes = c.layers.mask;
    c.layers.mask = mask;
    try { pendentes.push(renderer.compileAsync ? renderer.compileAsync(o, c, s).catch(() => {}) : (renderer.compile(o, c, s), Promise.resolve())); } catch (e) {}
    c.layers.mask = antes;
  }
  if (!filaComp.length) { const p = pendentes; pendentes = []; aqueceFase = 3; Promise.all(p).then(() => { aqueceFase = 2; }); }
}
const SOBE = 3, grupoSobe = new THREE.Group(), filaSobe = [];
cena.traverse((o) => { if (o.isMesh && o.geometry && !o.isInstancedMesh && !o.isSkinnedMesh) filaSobe.push(o); if (o.isLight) o.layers.enable(SOBE); });
const totalSobe = filaSobe.length || 1;
let porQuadro = 4;
function sobePedaco() {
  grupoSobe.clear();
  for (let i = 0; i < porQuadro && filaSobe.length; i++) {
    const o = filaSobe.shift();
    const c = new THREE.Mesh(o.geometry, o.material);
    c.frustumCulled = false; c.layers.set(SOBE); c.renderOrder = o.renderOrder;
    grupoSobe.add(c);
  }
  if (!grupoSobe.parent) cena.add(grupoSobe);
  const t0 = performance.now(), camadas = cam.layers.mask;
  cam.layers.set(SOBE);
  renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
  renderer.render(cena, cam);
  renderer.setScissorTest(false);
  cam.layers.mask = camadas;
  // quadro rápido: manda mais no próximo; lento: menos
  const gasto = performance.now() - t0;
  porQuadro = gasto < 6 ? Math.min(16, porQuadro + 2) : Math.max(1, porQuadro - 2);
  avisa(0.88 + 0.07 * (1 - filaSobe.length / totalSobe));
  if (!filaSobe.length) { grupoSobe.clear(); cena.remove(grupoSobe); aquece = 0; }
}
function aquecimento() {
  if (aquece < AQUECE.length && !pulaAquece) {
    const v = AQUECE[aquece];
    for (const c of Object.keys(atual)) atual[c] = v;
    flags = { braquete: v > 0, fio: v > 0, falta: v > 0, marcar: v > 0, um: false, arcada: null };
    avisa(0.9 + 0.1 * (aquece + 1) / (AQUECE.length + 1));
    return;
  }
  // terminou: volta ao estado da página, sem passar pelo caminho suave
  // (antes guardava as marcas da página no 1º quadro; mas o quadro 0 roda de novo depois de compilar e guardava as do
  //  aquecimento, com "falta" ligado: o dente do implante sumia em qualquer página. Agora relê o estado da página)
  flags = { braquete: false, fio: false, falta: false, marcar: false, um: false, arcada: null };
  if (menu) aplicaMenu(); else aplicaEstado();
  Object.assign(atual, alvo);
  aquece = Infinity;
  margemPendente = true;   // a margem da gengiva é medida no próximo quadro, com os dentes já no lugar da página
  avisa(1);
  document.dispatchEvent(new Event("rosto-pronto"));
}
if (!comTela) aquece = Infinity;

function quadro(t) {
  requestAnimationFrame(quadro);
  if (ritmo.limite && t - ritmo.ult < ritmo.limite) return;   // limite de quadros (sem placa de vídeo, ou celular lento)
  if (aquece === -1) return;   // efeitos ainda compilando em paralelo: desenhar agora obrigaria a esperar por eles
  if (aquece === -2) { sobePedaco(); return; }
  if (aqueceFase === 1) { compilaPedaco(); return; }   // efeitos deste estado do aquecimento: alguns por quadro
  if (aqueceFase === 3) return;                         // a placa de vídeo termina de montar em paralelo
  // os quadros do aquecimento e os da tela de carregamento são lentos de propósito: não contam na medição do ritmo
  if (visivel && ritmo.ult && desenhou && aquece === Infinity && !segura && document.visibilityState === "visible") {
    const gasto = t - ritmo.ult;
    if (gasto < 500) { ritmo.soma += gasto; ritmo.q = (ritmo.q || 0) + gasto * gasto; ritmo.n++; }
    if (ritmo.n >= 30 && CEL) {
      // celular: a meta é 60 quadros por segundo. Lento (abaixo de ~50), primeiro tira pixels, aos poucos, até o piso;
      // só se ainda assim ficar muito lento (abaixo de 25) trava em 30 constantes. Sobrando tempo, os pixels voltam
      const media = ritmo.soma / ritmo.n, desvio = Math.sqrt(Math.max(0, ritmo.q / ritmo.n - media * media));
      ritmo.q = 0;
      // iPhone em economia de bateria: o próprio sistema entrega 30 quadros certinhos (33 ms, quase sem variação).
      // Isso não é o 3D pesado; tirar pixels só borraria o rosto sem ganhar nada
      const tetoDoSistema = media > 30 && media < 37 && desvio < 3;
      if (tetoDoSistema) { ritmo.soma = 0; ritmo.n = 0; }
      else if (media > 20 && escala > ESCALA_MIN + 0.01) { escala = Math.max(ESCALA_MIN, escala * 0.9); ajusta(); ritmo.folga = 0; }
      else if (media > 40 && !ritmo.limite) ritmo.limite = 30;
      else if (media < 15 && escala < 1 && ++ritmo.folga >= 4) { escala = Math.min(1, escala / 0.9); ajusta(); ritmo.folga = 0; }
      ritmo.soma = 0; ritmo.n = 0;
    } else if (ritmo.n >= 30) {
      const media = ritmo.soma / ritmo.n;
      if (media > (ritmo.limite ? 45 : 40)) {
        if (CEL && !ritmo.limite) ritmo.limite = 30;
        else if (escala > ESCALA_MIN + 0.01) { escala = Math.max(ESCALA_MIN, escala * 0.85); ajusta(); }
        ritmo.folga = 0;
      } else if (media < (ritmo.limite ? 36 : 20) && escala < 1 && ++ritmo.folga >= 3) { escala = Math.min(1, escala / 0.85); ajusta(); ritmo.folga = 0; }
      ritmo.soma = 0; ritmo.n = 0;
    }
  }
  ritmo.ult = t;
  relogio.update(t);
  if (!visivel && aquece === Infinity) { ritmo.ult = 0; return; }   // fora da tela não desenha (o aquecimento roda mesmo assim, senão a tela de carregamento não sai)
  const dt = Math.min(0.05, relogio.getDelta());
  const k = calmo ? 1 : 1 - Math.exp(-dt * 4.5 * (window.__lento ?? 1)); // __lento: só para conferência (câmera lenta)
  if (cicloATM) alvo.abre = 0.5 - 0.5 * Math.cos((t / 1000) * Math.PI * 2 / 3.6);   // ATM: um ciclo a cada 3,6 s
  for (const c of Object.keys(alvo)) atual[c] += (alvo[c] - atual[c]) * k;
  const aquecendo = aquece < Infinity;
  if (aquecendo) aquecimento();
  // pronto e ainda atrás da tela de carregamento: não desenha (a placa de vídeo fica livre para o joguinho)
  if (aquece === Infinity && segura) { assinAnt = []; return; }

  // boca: morph do sorriso
  for (const m of malhasPele) if (m.morphTargetInfluences) { m.morphTargetInfluences[0] = atual.sorriso; if (m.morphTargetInfluences.length > 1) m.morphTargetInfluences[1] = atual.abre; }
  for (const [m, c] of clonesPele) if (c.morphTargetInfluences) { c.morphTargetInfluences[0] = atual.sorriso; if (c.morphTargetInfluences.length > 1) c.morphTargetInfluences[1] = atual.abre; }
  const abreATM = atual.abre > 0.0005; if (abreATM) matrizATM(atual.abre, H_ATM);

  // dentes: mistura antes/depois e neutro/sorriso
  const s = atual.sorriso, a = atual.alinhado;
  for (const [nome, n] of Object.entries(dentes)) {
    const an = POSES.antes_neutro[nome], as = POSES.antes_sorriso[nome], dn = POSES.depois_neutro[nome], ds = POSES.depois_sorriso[nome];
    pA.lerpVectors(an.p, as.p, s); pB.lerpVectors(dn.p, ds.p, s); tmpP.lerpVectors(pA, pB, a);
    qA.slerpQuaternions(an.q, as.q, s); qB.slerpQuaternions(dn.q, ds.q, s); tmpQ.slerpQuaternions(qA, qB, a);
    tmpS.lerpVectors(an.s, dn.s, a);
    // a placa chega por fora e encaixa: a de cima sobe, a de baixo desce
    if (nome.startsWith("Placa")) tmpP.y += (nome.startsWith("Placa_Sup") ? -1 : 1) * 0.007 * (1 - atual.placa) ** 2;
    n.matrix.compose(tmpP, tmpQ, tmpS).multiply(n.userData.Q);
    if (abreATM && INFERIOR.has(nome)) n.matrix.premultiply(H_ATM);   // ATM: a mandíbula leva os dentes de baixo
    n.matrixWorldNeedsUpdate = true;
  }
  // a gengiva acompanha os dentes: nos tortos usa a forma moldada neles (senão a papila fica por cima do dente)
  for (const a2 of ["Sup", "Inf"]) for (const m of [malhas["Gengiva_" + a2], rxDente["Gengiva_" + a2]]) if (m && m.morphTargetInfluences) {
    m.morphTargetInfluences[0] = 1 - a;
    // v25: gengivite modelada no Blender (shape key "Inflamada"): margem e papilas incham e descem sobre o dente
    if (m.morphTargetInfluences.length > 1) m.morphTargetInfluences[1] = atual.inflama;
  }
  matDente.color.copy(DENTE_BRANCO).lerp(DENTE_AMARELO, atual.amarelo);
  matDente.roughness = 0.22 + 0.2 * Math.max(0, atual.amarelo);
  // gengiva (janela da boca): esmalte mais branco e sombra mais aberta, como luz de estúdio de frente
  // (pouco: branco demais e sem sombra o dente vira recorte de papel e só sobra o contorno)
  matDente.color.lerp(DENTE_ESTUDIO, 0.3 * atual.janela);
  matDente.emissive.copy(DENTE_ESTUDIO).multiplyScalar(0.03 * atual.janela);
  // v25 (gengiva, rosto translúcido): esmalte marfim, um pouco mais quente e com reflexo mais contido
  // (atrás da pele translúcida os dentes ficavam cinza-lilás, cara de peça de plástico)
  matDente.color.lerp(DENTE_MARFIM, 0.45 * atual.vest);
  matDente.emissive.lerp(DENTE_MARFIM_E, atual.vest);
  matDente.clearcoat = 0.4 - 0.15 * atual.vest;
  // com lentes, a cor escolhida vale para o sorriso inteiro (os dentes sem lente acompanham, como no planejamento)
  // (na prova não: a resina está por cima dos dentes de hoje)
  if (atual.facetas > 0.01) matDente.color.lerp(corLente, 0.7 * atual.facetas * (1 - atual.prova));

  // peças de cada parada
  // bráquetes: colados um por um, do centro para os lados; cada um chega pela frente e assenta com uma sobra pequena
  for (const o of acessorios.braquetes) {
    const f = THREE.MathUtils.clamp(atual.bq * 1.9 - o.userData.atraso, 0, 1);
    o.visible = f > 0.01;
    if (!o.userData.base) continue;
    const pousa = f < 1 ? 1 - Math.pow(1 - f, 3) : 1;
    o.position.copy(o.userData.base); o.position.z += 0.003 * (1 - pousa) - 0.00012 * Math.sin(f * Math.PI);
    o.scale.copy(o.userData.baseS).multiplyScalar(0.6 + 0.4 * pousa);
  }
  // fio: corre da direita para a esquerda do paciente, depois que os bráquetes estão colados
  const fioVisto = flags.fio || atual.fio > 0.02;
  acessorios.fios.antes.forEach((o) => (o.visible = fioVisto && a < 0.5));
  acessorios.fios.depois.forEach((o) => (o.visible = fioVisto && a >= 0.5));
  if (fioVisto) {
    caixaFio.makeEmpty();
    for (const o of [...acessorios.fios.antes, ...acessorios.fios.depois]) if (o.visible) caixaFio.expandByObject(o);
    const u = sobe(THREE.MathUtils.clamp((atual.fio - 0.62) / 0.36, 0, 1)); // espera os bráquetes de fora assentarem
    corteFio.constant = lerp(caixaFio.min.x - 0.001, caixaFio.max.x + 0.001, u); // mostra só x <= constante
  }
  const vePlaca = atual.placa > 0.01;
  // entre 35% e 65% do caminho as duas placas se cruzam (cada uma é rígida, moldada numa posição dos dentes)
  const wPlaca = sobe(THREE.MathUtils.clamp((a - 0.35) / 0.3, 0, 1));
  const opPlaca = 0.34 * Math.min(1, atual.placa * 1.5);
  matPlaca.opacity = opPlaca * (1 - wPlaca); matPlacaB.opacity = opPlaca * wPlaca;
  for (const [nome, p] of Object.entries(placas)) p.visible = vePlaca && (nome.endsWith("antes") ? wPlaca < 0.99 : wPlaca > 0.01);
  if (atual.atm > 0.5) for (const [nome, p] of Object.entries(placas)) if (nome.startsWith("Placa_Inf")) p.visible = false;   // ATM: placa de mordida só em cima
  // brilho quando a placa encaixa e quando a coroa assenta (um "clique" de luz que some em meio segundo)
  if (atual.placa > 0.95 && !clique.placa) clique.placa = tempo; else if (atual.placa < 0.5) clique.placa = 0;
  if (atual.coroa > 0.8 && !clique.coroa) clique.coroa = tempo; else if (atual.coroa < 0.5) clique.coroa = 0;
  const brilho = (t0) => (t0 ? Math.exp(-(tempo - t0) * 4) : 0);
  rimPlaca.value = 0.35 + 1.4 * brilho(clique.placa);
  matCoroa.emissive.setScalar(0.35 * brilho(clique.coroa));

  // implante: o dente some; o pino entra girando pela rosca (sobe 1 mm antes = antecipação), depois o pilar e a coroa
  // quando a coroa assenta, volta o dente inteiro (a coroa do implante é igual a ele e não deixa fresta no colo)
  const fp = atual.pino, fc = atual.coroa, sumiu = flags.falta && fc < 0.97;
  // o dente que falta é o do implante (22 na página inicial; o primeiro marcado na página do implante)
  for (const n of DENTES) {
    const alvoN = n === alvoImp;
    malhas[n].material = alvoN && sumiu ? matSome : matDente;
    if (rxDente[n]) rxDente[n].visible = !(alvoN && sumiu);
    if (rxCanal[n]) rxCanal[n].visible = !(alvoN && flags.falta);
  }
  if (imp.Pino) {
    const u = THREE.MathUtils.clamp(fp * 1.25, 0, 1), sobe = Math.sin(Math.min(1, fp * 4) * Math.PI) * 0.001;
    imp.Pino.visible = imp.Pilar.visible = fp > 0.01;
    imp.Pino.position.copy(imp.Pino.userData.base); imp.Pino.position.y += -0.011 * (1 - u) ** 2 - sobe * (1 - u);
    imp.Pino.rotation.y = (1 - u) ** 2 * Math.PI * 5;
    const v = THREE.MathUtils.clamp((fp - 0.7) / 0.3, 0, 1);
    imp.Pilar.position.copy(imp.Pilar.userData.base); imp.Pilar.position.y += -0.008 * (1 - v) ** 2;
    imp.Pilar.visible = v > 0.01 && sumiu;
    if (!sumiu) imp.Pino.visible = false; // com o dente de volta, pino e pilar só aparecem no raio-X (senão vazam pela pele em algumas câmeras)
    imp.Coroa.visible = fc > 0.01 && sumiu && !coroaDente;
    imp.Coroa.position.copy(imp.Coroa.userData.base); imp.Coroa.position.y += -0.009 * (1 - fc) ** 2;
    if (coroaDente) {
      // outros dentes: a coroa com a forma do próprio dente acende no lugar, por cima do pilar
      coroaDente.visible = fc > 0.01 && sumiu;
      matCoroaDente.opacity = Math.min(1, fc * 1.3);
      matCoroaDente.emissive.copy(matCoroa.emissive);
      matCoroaDente.color.copy(matDente.color);
    }
  }
  // protocolo: a arcada some; os pinos entram um depois do outro (frente, depois trás), girando pela rosca;
  // a prótese inteira aparece de uma vez e dá o mesmo "clique" de luz da coroa
  {
    const arco = flags.arcada, fpi = atual.pinos, fpr = atual.protese, semArco = !!arco && fpr < 0.97;
    if (fpr > 0.8 && !clique.protese) clique.protese = tempo; else if (fpr < 0.5) clique.protese = 0;
    for (const [a, lista] of Object.entries(pinosArco)) lista.forEach(([p, pl], j) => {
      const u = noArco(a, arco) ? THREE.MathUtils.clamp(fpi * 1.7 - j * 0.22, 0, 1) : 0;
      p.visible = u > 0.01;
      // com a prótese no lugar, pino e pilar só aparecem no raio-X (a malha normal some, o clone de raio-X fica)
      p.material = pl.material = semArco ? matTitanio : matSome;
      p.position.copy(p.userData.base); p.position.y += -0.011 * (1 - u) ** 2;
      p.rotation.y = (1 - u) ** 2 * Math.PI * 5;
      const v = THREE.MathUtils.clamp((u - 0.7) / 0.3, 0, 1);
      pl.visible = v > 0.01;
      pl.position.copy(pl.userData.base); pl.position.y += -0.008 * (1 - v) ** 2;
    });
    if (arco) for (const n of DENTES) {
      if (!noArco(n, arco)) continue;
      malhas[n].material = fpr < 0.01 ? matSome : semArco ? matProtese : matDente;
      if (rxDente[n]) rxDente[n].visible = false;   // a prótese não tem raiz: no raio-X a arcada mostra só os pinos
      if (rxCanal[n]) rxCanal[n].visible = false;
    }
    matProtese.color.copy(matDente.color);
    matProtese.opacity = Math.min(1, fpr * 1.3);
    matProtese.emissive.setScalar(0.35 * brilho(clique.protese));
  }
  // ATM: o ramo e o côndilo vão com a dobradiça; o disco fica em cima do côndilo. Preso, o disco fica na frente
  // e o côndilo só passa por baixo dele no meio da abertura (o estalo); ao fechar, ele escorrega de volta (o segundo estalo)
  {
    const ve = atual.atm > 0.5, f = atual.abre;
    mandibula.visible = ve; mandibula.matrix.copy(abreATM ? H_ATM : mandibula.matrix.identity()); mandibula.matrixWorldNeedsUpdate = true;
    const br = cliqueATM ? Math.exp(-(tempo - cliqueATM) * 5) : 0;
    for (const j of juntas) {
      j.fossa.visible = j.disco.visible = ve;
      if (!ve) continue;
      if (atual.preso < 0.5) j.alvo = 1; else if (f > 0.45) j.alvo = 1; else if (f < 0.18) j.alvo = 0;
      const antes = j.assenta;
      j.assenta += (j.alvo - j.assenta) * Math.min(1, dt * 22);   // o salto é rápido: é isso que faz o barulho
      if (j.s === 1 && atual.preso > 0.5 && (antes - 0.5) * (j.assenta - 0.5) < 0) { cliqueATM = tempo; document.dispatchEvent(new Event("estalo")); }
      const a = j.assenta;
      j.disco.position.set(j.s * ATM_X, ATM_P.y + ATM_DESLIZA.y * f + lerp(0.0029, 0.0053, a), ATM_P.z + ATM_DESLIZA.z * f + lerp(0.0064, 0.0004, a));
      j.disco.rotation.x = lerp(0.55, 0.22 * f, a);
      const inc = 1 + 0.4 * br;
      j.disco.scale.set(0.0082 * inc, 0.0009 * inc, 0.0058 * inc);
    }
    RX_DISCO.opacity = 0.8 + 0.2 * br;
  }
  // crianças: na idade de cada dente, o de leite sobe e sai e o germe sobe do osso até o lugar; até lá o permanente some
  {
    const fc = atual.crianca, t = atual.idade, ligado = fc > 0.5;
    // no raio-X de lado, o outro lado da boca apareceria por trás e embaralharia a imagem: some
    const so1lado = ligado && atual.raiox > 0.3;
    for (const d of infancia) {
      const longe = so1lado && d.n.includes("_E");
      const u = THREE.MathUtils.clamp((t - NASCE[d.num] + 0.2) / 0.2, 0, 1);   // 0 = germe no fundo, 1 = permanente no lugar
      if (ligado) { malhas[d.n].material = matSome; if (rxDente[d.n]) rxDente[d.n].visible = false; }
      d.germe.visible = ligado && u < 0.999 && !longe;
      d.germe.material = u > 0.55 ? matDente : matSome;   // fora do raio-X só aparece quando rompe a gengiva
      d.germe.position.set(0, 0.013 * (1 - sobe(u)), 0);
      if (ligado && u >= 0.999) malhas[d.n].material = matDente;
      if (rxDente[d.n] && ligado && u >= 0.999 && !longe) rxDente[d.n].visible = true;
      if (d.leite) {
        const cai = THREE.MathUtils.clamp((u - 0.25) / 0.3, 0, 1);   // o de leite amolece e sai antes do permanente chegar
        d.leite.visible = ligado && cai < 0.98 && !longe;
        d.leite.position.copy(d.leite.userData.base); d.leite.position.y -= 0.01 * cai * cai;
      }
    }
  }
  // siso: aparecem com o resto; o incluso deita 40° para a frente e desce 5 mm no osso; na extração sobe e sai
  {
    const fs = atual.siso, fi = atual.inclui, fx = atual.extrai;
    for (const [s, c] of Object.entries(sisos)) {
      const inc = s === SISO_INCLUSO ? fi : 0, sai = s === SISO_INCLUSO ? fx : 0;
      c.visible = fs > 0.5 && sai < 0.97;
      // +y local aponta para a raiz: afundar é +y, sair é -y
      const raiz = 1;
      c.quaternion.setFromAxisAngle(c.userData.eixo, 0.7 * inc * (1 - sai * 0.6));
      c.position.copy(c.userData.piv).applyQuaternion(c.quaternion).multiplyScalar(-1).add(c.userData.piv).add(c.userData.base);
      c.position.y += raiz * (0.0065 * inc - 0.018 * sai * sai);
    }
  }
  // ponte: o vão some; os vizinhos encolhem um pouco (desgaste) e ficam foscos; as três coroas sobem juntas e dão o clique de luz
  {
    const fv = atual.vao, fpp = atual.prepara, fpo = atual.ponte, coberto = fpo > 0.97;
    if (fpo > 0.8 && !clique.ponte) clique.ponte = tempo; else if (fpo < 0.5) clique.ponte = 0;
    if (fv > 0.5 && !coberto && malhas[PONTE_VAO]) { malhas[PONTE_VAO].material = matSome; if (rxDente[PONTE_VAO]) rxDente[PONTE_VAO].visible = false; }
    for (const n of PONTE_PILARES) {
      const m = malhas[n]; if (!m || !m.userData.esc0) continue;
      m.scale.copy(m.userData.esc0).multiplyScalar(1 - 0.1 * fpp);
      if (fpp > 0.3 && !coberto) m.material = matPreparo;
    }
    for (const c of pecasPonte) {
      c.visible = fpo > 0.01;
      c.position.copy(c.userData.base); c.position.y += -0.008 * (1 - fpo) ** 2;
    }
    matPonte.opacity = Math.min(1, fpo * 1.3);
    matPonte.color.copy(matDente.color);
    matPonte.emissive.setScalar(0.35 * brilho(clique.ponte));
  }
  // pele quase transparente: só troca o modo de transparência quando precisa (trocar recompila o material)
  {
    // v25: na gengiva o rosto fica ainda mais apagado (secundário): o véu cinza da pele não cobre tanto os dentes
    const op = 1 - 0.86 * atual.vepele - 0.05 * atual.vest, tr = op < 0.995;
    for (const m of matsPele) {
      // a pele continua gravando profundidade: sem isso o lado de dentro da cabeça (órbitas, orelha) era desenhado por cima
      if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = true; m.needsUpdate = true; }
      m.opacity = op;
    }
    // ...e é desenhada por último entre os transparentes: gengiva, base de cera e osso (também transparentes) entram antes
    // e aparecem através da janela da boca; se a pele viesse antes, a profundidade dela os escondia
    for (const p of malhasPele) p.renderOrder = tr ? 6 : 0;
    for (const m of matsBoca) {
      if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; }
      m.opacity = 1 - atual.vepele;
    }
    for (const m of matFundo) m.color.copy(FUNDO_ESCURO).lerp(FUNDO_MUCOSA, atual.vepele);
    // gengiva (vestíbulo): onde a gengiva some, o fundo da boca aparecia como um arco vermelho acima dos incisivos
    if (fundo) fundo.visible = alvo.vest < 0.5;
    // janela da boca: centro e tamanho no espaço do mundo (a cabeça gira e respira)
    JAN.uJanK.value = atual.janela;
    VEST.value = atual.vest;
    // v26: luz de estúdio mais aberta (ambiente) na gengiva: os incisivos de frente ficavam cinza na sombra da luz de cima
    cena.environmentIntensity = 0.32 + 0.18 * atual.vest;
    // v27: o corredor bucal (sombra da bochecha nos dentes de trás) vale também na gengiva com o rosto translúcido
    JAN.uCorK.value = Math.max(atual.janela, 0.75 * atual.vest);
    if (atual.janela > 0.001 || atual.vest > 0.001 || atual.vepele > 0.001) {
      const esc = modelo.matrixWorld.getMaxScaleOnAxis();
      JAN.uJanC.value.set(BOCA.x, BOCA.y - 0.002, BOCA.z).applyMatrix4(modelo.matrixWorld);
      JAN.uVeR.value.set(0.045 * esc, 0.034 * esc);
      // até os pré-molares: mais para o lado a gengiva de cada dente de trás aparecia como uma coluna
      // altura: só a gengiva presa aparece (uns 4 mm acima da margem, como numa foto de sorriso); com 21 mm a
      // gengiva virava uma faixa alta e esticada
      JAN.uJanR.value.set(0.028 * esc, 0.0165 * esc);
    }
    // com a pele transparente, o osso veste a cor da gengiva e cobre as raízes, como numa boca de verdade.
    // Um plano corta o osso na borda da gengiva: senão ele cobriria a coroa dos dentes
    for (const a of ["Sup", "Inf"]) {
      const g = malhas["Gengiva_" + a], o = malhas["Osso_" + a], mg = GENGIVA["Gengiva_" + a];
      if (!g || !o || !mg) continue;
      if (atual.vepele > 0.01) {
        const mo = OSSO_GENGIVA[a] || (OSSO_GENGIVA[a] = mucosa(Object.assign(mg.clone(), { clippingPlanes: [CORTE_OSSO[a]], transparent: true })));
        mo.color.copy(mg.color); mo.roughness = mg.roughness; mo.clearcoat = mg.clearcoat;
        caixaGengiva.setFromObject(g);
        // a faixa de gengiva conta a partir da borda dela, que fica junto dos dentes (em cima: o ponto mais baixo; embaixo: o mais alto)
        mo.userData.u.uBorda.value = a === "Sup" ? caixaGengiva.min.y : caixaGengiva.max.y;
        mo.userData.u.uDir.value = a === "Sup" ? 1 : -1;
        if (a === "Sup") CORTE_OSSO.Sup.set(CIMA, -caixaGengiva.min.y); else CORTE_OSSO.Inf.set(BAIXO, caixaGengiva.max.y);
        const ui = mg.userData.incha; ui.uVBorda.value = mo.userData.u.uBorda.value; ui.uVDir.value = mo.userData.u.uDir.value;
        // gengiva (vestíbulo): a própria gengiva vai até a mucosa e some; o osso por cima dela fazia um degrau (rolo de dentadura)
        o.material = alvo.janela > 0.5 || alvo.vest > 0.5 ? matSome : mo;
        if (!o.userData.geoOriginal) { o.userData.geoOriginal = o.geometry; OSSO_LISO[a] = ossoLiso(o.geometry); }
        o.geometry = OSSO_LISO[a];
      } else { o.material = matSome; if (o.userData.geoOriginal) o.geometry = o.userData.geoOriginal; }
    }
    // o osso some aos poucos longe da borda: a raiz dos dentes acaba antes, ainda dentro da parte opaca
    const veRaiz = atual.vepele > 0.01 && OSSO_GENGIVA.Sup && OSSO_GENGIVA.Inf;
    if (veRaiz) {
      const fimRaiz = alvo.vest > 0.5 ? 0.0095 : 0.0105;   // vestíbulo: a raiz acaba antes da gengiva começar a sumir
      RAIZ_CORTE[0].set(BAIXO, OSSO_GENGIVA.Sup.userData.u.uBorda.value + fimRaiz);
      RAIZ_CORTE[1].set(CIMA, -(OSSO_GENGIVA.Inf.userData.u.uBorda.value - fimRaiz));
    }
    const querCorte = veRaiz ? RAIZ_CORTE : null;
    if (matDente.clippingPlanes !== querCorte) { matDente.clippingPlanes = querCorte; matDente.needsUpdate = true; }
  }
  // gengiva de cada arcada: base de acrílico da prótese (rosa brilhante), prova em cera (rosa fosco) ou inflamada (vermelha e inchada)
  // margem da gengiva (inflamação): medida com os dentes já no lugar (no fim do aquecimento, ainda atrás da tela de
  // carregamento; ou na primeira vez que a gengiva inflama). Com a grade, leva poucos milissegundos
  if ((margemPendente && aquece === Infinity) || alvo.inflama > 0.001 || atual.inflama > 0.001) {
    modelo.updateMatrixWorld(true);
    for (const a of ["Sup", "Inf"]) if (!margemPronta[a]) calculaMargem(a);
    margemPendente = false;
  }
  INCHA.value = atual.inflama;
  for (const [nome, m] of Object.entries(GENGIVA)) {
    const b = noArco(nome.endsWith("Sup") ? "Sup" : "Inf", flags.arcada) ? atual.base * atual.protese : 0;
    corBase.copy(COR_ACRILICO).lerp(COR_CERA, atual.cera);
    m.color.copy(matGengiva.color).lerp(COR_SAUDAVEL, atual.vepele).lerp(COR_CORAL, 0.7 * Math.max(atual.janela, atual.vest)).lerp(corBase, b).lerp(COR_INFLAMADA, atual.inflama * 0.35);   // o resto do vermelho fica na borda (shader de incha)   // de perto e sem lábio, gengiva sadia é rosa-coral
    // a de baixo olha um pouco para cima e recebe a luz principal de frente: sem isto fica rosa-esbranquiçada
    // (inflamada: a de baixo também precisa do vermelho escuro; o ajuste a deixava rosada perto da de cima)
    if (nome.endsWith("Inf")) { const k = atual.inflama; m.color.r *= 0.86 - 0.08 * k; m.color.g *= 0.78 - 0.18 * k; m.color.b *= 0.80 - 0.15 * k; }
    m.roughness = 0.5 + b * (0.15 * atual.cera - 0.32 * (1 - atual.cera)) - 0.12 * atual.inflama;   // inflamada fica lisa e brilhante
    m.clearcoat = 0.25 + b * 0.65 * (1 - atual.cera) + 0.3 * atual.inflama;
    // janela da boca (luz de frente): gengiva sadia é fosca, como nas fotos; o verniz refletia cada ondinha da malha em listras
    const fosca = Math.max(atual.janela, atual.vest) * (1 - atual.inflama);
    m.clearcoat *= 1 - fosca;
    m.roughness += 0.15 * fosca;
  }
  // planejamento: pino azul parado, pisca devagar como cursor de tela; some quando o pino de verdade entra
  if (rxPlano) {
    rxPlano.visible = atual.planoV > 0.02;
    RX.plano.opacity = atual.planoV * (1 - fp) * (0.75 + 0.25 * Math.sin(tempo * 3));
  }
  // marcar: dente sob o mouse clareia; marcado fica vermelho (falta)
  for (const n of DENTES) {
    const c = rxDente[n]; if (!c) continue;
    c.material = flags.marcar && !menu ? (marcados.has(n) ? RX.marcado : n === sobre ? RX.sobre : RX.dente) : RX.dente;
  }

  // lentes: chegam pela frente, uma por uma, do centro para fora
  for (const l of lentes) {
    const f = THREE.MathUtils.clamp(atual.facetas * 1.6 - l.userData.ordem * 0.3, 0, 1);
    l.visible = f > 0.01;
    l.position.copy(l.userData.base); l.position.z += 0.006 * (1 - f) ** 2;
  }
  // cor escolhida (anda suave) e prova: resina por cima, mais fosca e um pouco transparente
  corLente.lerp(TONS[tomAlvo] || TONS[1], k);
  matLente.color.copy(corLente).lerp(COR_PROVA, 0.85 * atual.prova);
  brilhoLente += ((BRILHO_TOM[tomAlvo] || 0) - brilhoLente) * k;
  matLente.emissive.setScalar(brilhoLente * (1 - atual.prova));
  matLente.opacity = 1 - 0.18 * atual.prova;
  matLente.roughness = 0.12 + 0.68 * atual.prova;
  // nunca chega a zero: zerar clearcoat/sheen troca o shader e recompila no meio da animação
  matLente.clearcoat = 0.02 + 0.88 * (1 - atual.prova);
  matLente.sheen = 0.02 + 0.38 * (1 - atual.prova);
  // a resina é mais grossa que a lente: fica um pouco mais para fora
  if (atual.prova > 0.01) for (const l of lentes) l.position.z += 0.0004 * atual.prova;

  // canal: a polpa do dente doente acende em vermelho e pulsa; no tratamento, enche de branco a partir da ponta da raiz
  rxDor.visible = atual.dor > 0.02;
  RX.canal.opacity = atual.dor * (0.65 + 0.35 * Math.sin(tempo * 2.4));
  rxObtura.visible = atual.obtura > 0.02;
  if (rxObtura.visible) {
    const c = canais[canalDor], g = c.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    // da ponta da raiz para a coroa, no espaço do dente. Nos de cima a raiz fica no y alto da malha; nos de baixo, no y baixo
    const baixo = canalDor.startsWith("Inf");
    const y = baixo ? THREE.MathUtils.lerp(g.boundingBox.min.y, g.boundingBox.max.y, atual.obtura) : THREE.MathUtils.lerp(g.boundingBox.max.y, g.boundingBox.min.y, atual.obtura);
    c.updateWorldMatrix(true, false);
    tmpP.set(0, y, 0).applyMatrix4(c.matrixWorld);
    const eixo = new THREE.Vector3(0, baixo ? -1 : 1, 0).transformDirection(c.matrixWorld);
    corteCanal.normal.copy(eixo); corteCanal.constant = -eixo.dot(tmpP);
  }
  // restauração: só a parte do dente além da ponta do canal do lado da coroa (a câmara), em branco denso
  rxRestaura.visible = atual.restaura > 0.02;
  if (rxRestaura.visible) {
    const c = canais[canalDor], g = c.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const baixo = canalDor.startsWith("Inf");
    c.updateWorldMatrix(true, false);
    // fim do canal do lado da coroa: y baixo da malha nos de cima, y alto nos de baixo; sobe 0,5 mm para dentro do dente
    const yc = baixo ? g.boundingBox.max.y - 0.0005 : g.boundingBox.min.y + 0.0005;
    tmpP.set(0, yc, 0).applyMatrix4(c.matrixWorld);
    const paraCoroa = new THREE.Vector3(0, baixo ? 1 : -1, 0).transformDirection(c.matrixWorld);
    corteCoroa.normal.copy(paraCoroa); corteCoroa.constant = -paraCoroa.dot(tmpP);
    RX.restaura.opacity = 0.9 * atual.restaura;
  }

  // luz: quente no rosto, mais fria perto da boca
  chave.color.copy(QUENTE).lerp(FRIA, atual.frio).lerp(TARDE, atual.tarde * 0.6); // no final, luz de fim de tarde
  preenche.intensity = 0.35 + 0.15 * atual.frio;

  // câmera: do rosto inteiro até perto da boca
  // plano da parada: os números andam suave (mais devagar que as peças, como uma grua)
  const st = window.__rosto;
  if (menu) Object.assign(planoAlvo, planoDoMenu(menu.regiao));
  else if (st && st.i >= 1 && st.i <= 5) Object.assign(planoAlvo, planoDaParada(st.i, st.e, window.__rostoQ || 0));
  // final: a rolagem leva a câmera da boca de volta ao rosto inteiro, em arco longo
  if (!menu && st && st.i === 5) alvo.perto = 1 - sobe(THREE.MathUtils.clamp((window.__rostoQ || 0) / 0.8, 0, 1));
  const kc = calmo ? 1 : 1 - Math.exp(-dt * 2.6);
  for (const n of Object.keys(plano)) plano[n] += (planoAlvo[n] - plano[n]) * kc;
  const fovParada = posicaoDoPlano(plano);
  // o plano está no espaço do modelo: acompanha a cabeça (que gira com o mouse e respira), senão o dente sai do quadro
  modelo.updateWorldMatrix(true, false);
  pPlano.applyMatrix4(modelo.matrixWorld); aPlano.applyMatrix4(modelo.matrixWorld);
  // do rosto inteiro (hero) até o plano da parada, num arco: no meio do caminho a câmera passa um pouco mais alta e para fora
  const c = atual.perto, arco = Math.sin(c * Math.PI);
  cam.position.lerpVectors(CAM.hero.p, pPlano, sobe(c));
  cam.position.y += 0.02 * arco; cam.position.x += 0.03 * arco;
  tmpP.lerpVectors(CAM.hero.a, aPlano, sobe(c));
  cam.lookAt(tmpP);
  // só onde a câmera olha um dente (implante, canal, siso): ao marcar dentes, no protocolo e na ATM a arcada inteira precisa aparecer
  const umDente = !menu && !flags.marcar && !flags.arcada && alvo.atm < 0.5;
  FOCO.value = cam.position.distanceTo(tmpP); FADE.value += ((umDente ? sobe(THREE.MathUtils.clamp((c - 0.5) / 0.5, 0, 1)) : 0) - FADE.value) * k;
  // na primeira tela o rosto aparece um pouco maior; perto da boca vale a lente da parada
  // abertura: avança a forma e a câmera assenta (começa 7% mais aberta e fecha devagar, sem parar de repente)
  if (window.__formaConferir != null) formado = window.__formaConferir;   // só para conferência: congela a abertura num ponto
  if (fixo.classList.contains("escuro")) formaUni.cor.value.setHex(0xa9c6de); else formaUni.cor.value.setHex(0xf3dcc0);
  if (formado < 1) { if (window.__formaConferir == null && !segura) formado = Math.min(1, formado + relogio.getDelta() / 2.2); FORMA.value = formado < 0.5 ? 2 * formado * formado : 1 - Math.pow(-2 * formado + 2, 2) / 2; }
  const assenta = 1 + 0.07 * Math.pow(1 - formado, 3);
  const fovAlvo = lerp(fovBase / 1.12, fovParada, sobe(c)) * (menu ? 1.22 : 1) * assenta / (window.__zoomConferir || 1); // no menu o quadro é estreito: rosto inteiro. __zoomConferir: só para conferência
  if (Math.abs(cam.fov - fovAlvo) > 1e-3) { cam.fov = fovAlvo; cam.updateProjectionMatrix(); }
  andaQuadro(calmo ? 1 : 1 - Math.exp(-dt * 6));

  // cabeça segue o mouse (menos quando está perto) e respira
  // (no celular não há mouse, e o dedo rolando não deve mexer a cabeça; a respiração também sai: com a cabeça parada o 3D descansa)
  const amp = calmo || CEL || menu || flags.marcar ? 0 : 1 - 0.7 * c;   // no menu e ao marcar dentes a cabeça fica parada
  rx += (my * 0.05 * amp - rx) * k; ry += (mx * 0.11 * amp - ry) * k;
  pivo.rotation.set(rx + (calmo || CEL ? 0 : Math.sin(tempo * 0.6) * 0.008), ry, 0);

  // rebordo no lugar de cada dente que sumiu (fora do raio-X e fora da página das crianças, onde o germe ocupa o lugar)
  {
    const pode = atual.raiox < 0.5 && atual.crianca < 0.5;
    for (const [nome, r] of Object.entries(rebordos)) r.visible = pode && malhas[nome].material === matSome;
    const gs = GENGIVA["Gengiva_Sup"], gi = GENGIVA["Gengiva_Inf"];
    if (gs) matRebordo.color.copy(gs.color);
    if (gi) matRebordoInf.color.copy(gi.color);
  }
  // desenha só se algo mudou desde o último quadro (câmera, números suaves, marcação, tamanho) ou se há efeito que pisca;
  // parado, o celular não redesenha a mesma imagem 60 vezes por segundo (era o que esquentava e travava a rolagem)
  const xr = atual.raiox, lenteAberta = atual.lente;
  const pisca = aquecendo || formado < 1 || cicloATM || atual.dor > 0.02 || atual.planoV > 0.02 || arrasto
    || ["placa", "coroa", "protese", "ponte"].some((n) => clique[n] && tempo - clique[n] < 1.5) || (cliqueATM && tempo - cliqueATM < 1.5)
    || (!CEL && (xr > 0.02 || lenteAberta > 0.02));   // grão de filme do raio-X: no computador muda a cada quadro; no celular fica parado
  const assin = [cam.position.x, cam.position.y, cam.position.z, tmpP.x, tmpP.y, tmpP.z, cam.fov, quadroAtual.livre, quadroAtual.topo, pivo.rotation.x, pivo.rotation.y,
    FADE.value, corLente.r + corLente.g + corLente.b, brilhoLente, mudou, sobre, marcados.size, menu ? menu.regiao : "",
    flags.braquete, flags.fio, flags.falta, flags.marcar, flags.um, flags.arcada, canalDor, alvoImp, ...Object.values(atual)];
  let igual = !pisca && assin.length === assinAnt.length;
  for (let j = 0; igual && j < assin.length; j++) { const a1 = assin[j], a0 = assinAnt[j]; if (typeof a1 === "number" ? Math.abs(a1 - a0) > 2e-6 : a1 !== a0) igual = false; }
  assinAnt = assin;
  desenhou = !igual || t - ultDesenho > 2000;   // de 2 em 2 s desenha mesmo parado (o navegador pode ter descartado o desenho)
  if (!desenhou) return;
  ultDesenho = t;
  // aquecimento em duas passadas por estado: primeiro só compila em paralelo o que este estado usa (sem travar o jogo);
  // quando ficar pronto, desenha de verdade
  if (aquecendo && aquece >= 0 && aquece < AQUECE.length && !pulaAquece && aqueceFase === 0) promessas = [];
  renderer.clear(true, true, true);
  cam.layers.set(0);
  if (xr < 0.98) renderer.render(cena, cam);
  if (xr > 0.02 || lenteAberta > 0.02) {
    const w = camMascara.right * 2, h = camMascara.top * 2;
    let lx = parseFloat(corpo.style.getPropertyValue("--lx")) || 46, ly = parseFloat(corpo.style.getPropertyValue("--ly")) || 69;
    if (!menu && cam.view && cam.view.enabled) {
      // celular (rosto de fundo): a lente abre na boca, onde quer que ela esteja na tela
      modelo.updateWorldMatrix(true, false);
      tmpP.copy(BOCA).applyMatrix4(modelo.matrixWorld).project(cam);
      lx = (tmpP.x + 1) * 50; ly = (1 - tmpP.y) * 50;
    }
    if (menu && REGIAO[menu.regiao]) {
      // no menu a lente fica presa na região do grupo, onde quer que ela esteja na tela
      modelo.updateWorldMatrix(true, false);
      tmpP.copy(REGIAO[menu.regiao].c).applyMatrix4(modelo.matrixWorld).project(cam);
      lx = (tmpP.x + 1) * 50; ly = (1 - tmpP.y) * 50;
    }
    const rLente = Math.min(130, Math.max(70, innerWidth * 0.09)) * lenteAberta;
    raioLente = Math.max(rLente, Math.hypot(w, h) * xr);
    const cx = lx / 100 * w - w / 2, cy = h / 2 - ly / 100 * h;
    disco.position.set(cx * (1 - xr), cy * (1 - xr), 0); disco.scale.setScalar(Math.max(0.001, raioLente));
    disco.material.opacity = Math.max(0.94 * lenteAberta, xr); // na parada de raio-X o disco cobre tudo com a cor do fundo da página
    renderer.clearDepth();
    renderer.render(cenaMascara, camMascara);
    cam.layers.set(1);
    renderer.render(cena, cam);
    grao.material.uniforms.t.value = calmo || CEL ? 0 : (tempo * 24) % 97;   // grão muda a cada quadro, como filme (no celular fica parado)
    grao.material.uniforms.forca.value = 0.07 * Math.max(xr, lenteAberta * 0.6);
    renderer.render(cenaGrao, camMascara);
  }
  if (formado < 1) {
    renderer.getDrawingBufferSize(formaUni.res.value);
    // a forma nasce na boca (posição da boca na tela)
    modelo.updateWorldMatrix(true, false);
    tmpP.copy(BOCA).applyMatrix4(modelo.matrixWorld).project(cam);
    formaUni.centro.value.set((tmpP.x + 1) / 2, (tmpP.y + 1) / 2);
    // o contador some exatamente no ponto de onde o rosto nasce
    if (linha.isConnected) { linha.style.left = ((tmpP.x + 1) * 50).toFixed(2) + "%"; linha.style.top = ((1 - tmpP.y) * 50).toFixed(2) + "%"; }
    formaBorda.visible = xr < 0.5;   // no raio-X o fundo inteiro é desenhado: a borda viraria riscos soltos no escuro
    renderer.render(cenaForma, camMascara);
  }
  if (promessas) {
    promessas = null; aqueceFase = 1;
  } else if (aquecendo && aquece >= 0) { aquece++; aqueceFase = 0; }
}
requestAnimationFrame(quadro);
window.__rosto3d = { cena, cam, atual, alvo, dentes, renderer, faixa: LEVE ? "leve" : FRACO ? "fraco" : "normal" };
