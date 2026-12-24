import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "./vendor/three/addons/environments/RoomEnvironment.js";
import { mergeVertices } from "./vendor/three/addons/utils/BufferGeometryUtils.js";
const fixo = document.getElementById("palcoFixo");
const corpo = document.querySelector(".rosto3d-corpo");
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const canvas = document.createElement("canvas");
canvas.className = "r-canvas";
canvas.setAttribute("aria-hidden", "true");
corpo.prepend(canvas);
const { GPU, LEVE, FRACO, NIVEL } = window.__nivel3d;
let renderer;
try {
renderer = new THREE.WebGLRenderer({ canvas, antialias: !LEVE, alpha: true, stencil: true, powerPreference: matchMedia("(pointer: coarse)").matches ? "default" : "high-performance" });
} catch (err) { canvas.remove(); document.documentElement.classList.remove("tem3d"); throw err; }
const CEL = matchMedia("(pointer: coarse)").matches;
const LENTO = CEL && FRACO;
const VERSAO = ["", "-medio", "-leve"][NIVEL];
let jaDesceu = false;
const desceNivel = () => { if (jaDesceu || NIVEL >= 2) return; jaDesceu = true; try { localStorage.setItem("raiz-3d", JSON.stringify({ nivel: NIVEL + 1, quando: Date.now() })); } catch (e) {} };
if (CEL) for (const p of ["clearcoat", "sheen", "iridescence"]) {
Object.defineProperty(THREE.MeshPhysicalMaterial.prototype, p, { get() { return 0; }, set() {}, configurable: true });
}
const SALA = "1.0421 + 0.0773 * w.x + 0.5198 * w.y + 0.4830 * w.z + 0.0501 * w.x * w.y + 0.2877 * w.y * w.z + 0.0990 * (3.0 * q.z - 1.0) - 0.0928 * w.x * w.z - 0.0813 * (q.x - q.y) + 0.0061 * w.x * (q.x - 3.0 * q.y) + 0.0376 * w.y * (3.0 * q.x - q.y) - 0.0487 * w.z * (q.x - q.y) - 0.0901 * w.x * w.y * w.z - 0.0150 * w.x * (5.0 * q.z - 1.0) + 0.0633 * w.y * (5.0 * q.z - 1.0) + 0.0551 * w.z * (5.0 * q.z - 3.0)";
if (CEL) {
const C = THREE.ShaderChunk, troca = (n, a, b) => { if (C[n].includes(a)) C[n] = C[n].replace(a, b); else console.warn("luz do celular: trecho não achado em", n); };
troca("envmap_physical_pars_fragment", "vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );",
`vec3 w = envMapRotation * worldNormal, q = w * w;
			float sala = ${SALA};
			vec4 envMapColor = vec4( vec3( max( sala, 0.0 ) ), 1.0 );`);
troca("cube_uv_reflection_fragment", "return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;", "return textureLod( envMap, uv, 0.0 ).rgb;");
troca("cube_uv_reflection_fragment", "float mipInt = floor( mip );", "float mipInt = floor( mip );\n\t\tmipF = smoothstep( 0.3, 0.7, mipF );\n\t\tif ( mipF >= 1.0 ) { mipInt += 1.0; mipF = 0.0; }");
}
const TETO_PX = LEVE ? 300000 : FRACO ? 1100000 : 2400000;
let mudou = 0;
let escala = 1;
const ESCALA_MIN = CEL ? 0.7 : 0.3;
const TETO_PR = CEL ? (NIVEL ? 1.75 : 1.5) : FRACO ? 1.25 : innerWidth < 760 ? 1.4 : 1.75;
const razao = (w, h) => Math.max(CEL ? 1 : 0.3, Math.min(Math.min(devicePixelRatio, TETO_PR), Math.sqrt(TETO_PX / (w * h))) * escala);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.autoClear = false;
renderer.debug.checkShaderErrors = /[?&]erros\b/.test(location.search);
const cena = new THREE.Scene();
const pm = new THREE.PMREMGenerator(renderer);
cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
cena.environmentIntensity = 0.32;
const cam = new THREE.PerspectiveCamera(16, 1080 / 1350, 0.01, 10);
fixo.classList.add("carregando");
const linha = document.createElement("div");
linha.className = "r-carga"; linha.setAttribute("aria-hidden", "true");
linha.innerHTML = '<span class="r-carga-n">0</span><span class="r-carga-b"></span>';
corpo.append(linha);
const numCarga = linha.firstChild;
const comTela = !!document.querySelector(".tela-carga");
const avisa = (p) => document.dispatchEvent(new CustomEvent("carga", { detail: p }));
let segura = comTela;
let pulaAquece = false;
if (comTela) {
linha.style.display = "none";
document.addEventListener("carga-fechou", () => { segura = false; pulaAquece = true; }, { once: true });
}
const cedeModulo = () => (comTela ? new Promise((r) => setTimeout(r, 0)) : Promise.resolve());
try { if (MeshoptDecoder.useWorkers) MeshoptDecoder.useWorkers(Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))); } catch (e) {}
const texPele = (arq, cor) => new THREE.TextureLoader().loadAsync(arq).then((t) => {
t.wrapS = THREE.RepeatWrapping; t.colorSpace = cor ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = CEL ? 2 : 4; return t;
}).catch(() => null);
const V_PELE = "20261224k";
const AO_PELE = fetch("modelo/pele-ao" + VERSAO + ".bin?v=" + V_PELE).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
const [dados, gltf, PELE_COR, PELE_DADOS] = await Promise.all([
fetch("modelo/rosto.json?v=" + V_PELE).then((r) => r.json()),
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("modelo/rosto" + VERSAO + ".glb?v=" + V_PELE,
(ev) => { if (ev.total) { const p = Math.max(0.03, ev.loaded / ev.total); linha.style.setProperty("--p", p.toFixed(3)); numCarga.textContent = Math.round(p * 100); avisa(0.1 + p * 0.7); } }),
texPele("img/pele-cor-1k.webp?v=" + V_PELE, true),
texPele("img/pele-dados.webp?v=" + V_PELE, false),
]);
const U_PELE_COR = { value: PELE_COR }, U_PELE_DADOS = { value: PELE_DADOS };
const U_PELE_K = { value: 1 };
if (PELE_COR) {
const troca = (u, t) => { if (!t) return; const velha = u.value; u.value = t; mudou++; if (velha && velha !== t) velha.dispose(); };
const webp2k = () => { if (!CEL && !FRACO) return texPele("img/pele-cor.webp?v=" + V_PELE, true).then((t) => troca(U_PELE_COR, t)); };
document.addEventListener("rosto-pronto", () => (window.requestIdleCallback || setTimeout)(() => { webp2k(); }, { timeout: 3000 }), { once: true });
}
linha.style.setProperty("--p", 1); numCarga.textContent = "100"; avisa(0.82);
const lente = 12 / Math.tan((dados.fov_v * Math.PI) / 360);
cam.fov = (2 * Math.atan(18 / lente) * 180) / Math.PI; cam.updateProjectionMatrix();
const AFASTA = 2.15;
const fovBase = (2 * Math.atan(Math.tan((cam.fov * Math.PI) / 360) / AFASTA) * 180) / Math.PI;
const L = dados.luzes, v3 = (a) => new THREE.Vector3(...a);
const chave = new THREE.DirectionalLight(0xfff6ec, 1.7); chave.position.copy(v3(L.Luz_Principal.pos));
const preenche = new THREE.DirectionalLight(0xe8eef6, 0.35); preenche.position.copy(v3(L.Luz_Preenche.pos));
const recorte = new THREE.DirectionalLight(0xffffff, 1.1); recorte.position.copy(v3(L.Luz_Recorte.pos));
const boca = new THREE.PointLight(0xfff1e0, 0.02, 0.09, 2); boca.position.copy(v3(L.Luz_Boca.pos));
cena.add(chave, preenche, recorte); if (!CEL && NIVEL < 1) cena.add(boca);
const QUENTE = new THREE.Color(0xfff1e2), FRIA = new THREE.Color(0xeef3fb), TARDE = new THREE.Color(0xffdcb8);
const pivo = new THREE.Group(); pivo.position.set(0, 1.42, -0.02); cena.add(pivo);
const modelo = gltf.scene; modelo.position.set(0, -1.42, 0.02); pivo.add(modelo);
const no = (n) => modelo.getObjectByName(n);
modelo.traverse((m) => { const g = m.geometry; if (g && g.attributes.color_1) { g.setAttribute("color", g.attributes.color_1); g.deleteAttribute("color_1"); } });
await cedeModulo();
const PELE = lin(0.70, 0.66, 0.60), ESCURO = lin(0.13, 0.035, 0.04), MUCOSA = lin(0.37, 0.112, 0.120), MUCOSA_FUNDA = lin(0.24, 0.07, 0.075);
const pele = no("Pele");
const malhasPele = [];
const COM_TEX = !!(PELE_COR && PELE_DADOS);
if (COM_TEX) PELE.setRGB(1, 1, 1);
const U_SORRI = { value: 0 };
function peleReal(sh, esc) {
sh.uniforms.uSorri = U_SORRI;
sh.uniforms.tPeleCor = U_PELE_COR;
sh.uniforms.tPeleDados = U_PELE_DADOS;
sh.uniforms.uPeleK = U_PELE_K;
sh.vertexShader = "attribute vec2 uvPele;\nattribute float pPele;\nattribute float aoPele;\nvarying vec2 vUvPi;\nvarying vec2 vDirP;\nvarying vec3 vPosM;\nvarying float vPP;\nvarying float vAO;\n" + sh.vertexShader.replace("#include <begin_vertex>",
"#include <begin_vertex>\n vUvPi = uvPele; vDirP = vec2(sin((uvPele.x - 0.5) * 6.2831853), cos((uvPele.x - 0.5) * 6.2831853));\n vPP = pPele;\n vAO = aoPele;\n vPosM = transformed * " + esc.toFixed(6) + ";");
sh.fragmentShader = (CEL ? "#define PELE_LEVE\n" : "") +
"uniform sampler2D tPeleCor;\nuniform sampler2D tPeleDados;\nuniform float uPeleK;\nuniform float uSorri;\nvarying vec2 vUvPi;\nvarying vec2 vDirP;\nvec2 vUvP;\nvarying vec3 vPosM;\nvarying float vPP;\nvarying float vAO;\n" +
"float pH3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n" +
"float pRn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);\n" +
" return mix(mix(mix(pH3(i), pH3(i + vec3(1,0,0)), f.x), mix(pH3(i + vec3(0,1,0)), pH3(i + vec3(1,1,0)), f.x), f.y),\n" +
"            mix(mix(pH3(i + vec3(0,0,1)), pH3(i + vec3(1,0,1)), f.x), mix(pH3(i + vec3(0,1,1)), pH3(i + vec3(1,1,1)), f.x), f.y), f.z); }\n" +
"vec3 gPd; float gPoro, gH, gPelo, gLab;\n" +
sh.fragmentShader
.replace("#include <color_fragment>", "#include <color_fragment>\n" +
" { float uA = atan(vDirP.x, vDirP.y) * 0.15915494 + 0.5, uB = fract(uA + 0.5) + 0.5; vUvP = vec2(fwidth(uA) <= fwidth(uB) + 1e-4 ? uA : uB, vUvPi.y); }\n" +
" float aB = abs(vUvP.x - 0.5) * 360.0, hB = vUvP.y * 480.0 - 311.0, sombraB = 0.0;\n" +
" { float kB = uSorri * (1.0 - smoothstep(12.0, 15.6, aB)), lim = hB > 0.0 ? 2.7 - 1.1 * smoothstep(3.0, 14.0, aB) : 1.9 - 0.5 * smoothstep(3.0, 14.0, aB), dB = max(0.0, lim - abs(hB)) * step(0.0, 5.0 - abs(hB));\n" +
"   vUvP.y += sign(hB) * dB * 1.75 * kB / 480.0; sombraB = uSorri * (hB > 0.0 ? 0.42 * smoothstep(3.4, 0.2, hB) : 0.20 * smoothstep(1.6, 0.0, -hB)); }\n" +
" vec4 pd4 = texture2D(tPeleDados, vUvP); gPd = pd4.rgb;\n" +
" float pele1 = 1.0 - vMuc;\n" +
" { float hC = (vUvP.y * 0.48 + 1.2 - 1.378) / 0.027; if (hC < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > hC) discard; }\n" +
" float zBoca = (1.0 - step(0.06, abs(vUvP.x - 0.5))) * (1.0 - step(0.7083, vUvP.y));\n" +
" gLab = pd4.a * zBoca * pele1;\n" +
" vec4 pc4 = texture2D(tPeleCor, vUvP);\n" +
" float hL = abs(vUvPi.y * 480.0 - 311.0), bocaX = 1.0 - smoothstep(14.5, 17.0, abs(vUvP.x - 0.5) * 360.0);\n" +
" pc4.rgb *= 1.0 - sombraB * (1.0 - smoothstep(15.0, 17.5, aB)) * vec3(0.85, 1.0, 0.97);\n" +
" float junta = (1.0 - uSorri) * bocaX * (1.0 - smoothstep(0.3, 1.3, hL));\n" +
" gPelo = clamp((1.0 - pc4.a) / 0.95, 0.0, 1.0) * pele1 * uPeleK;\n" +
" diffuseColor.rgb += vPP * (mix(vec3(0.70, 0.66, 0.60), pc4.rgb, uPeleK) - 1.0);\n" +
" { float filt = smoothstep(0.6620, 0.6720, vUvP.y) * (1.0 - smoothstep(0.6860, 0.6960, vUvP.y)) * (1.0 - smoothstep(0.012, 0.034, abs(vUvP.x - 0.5)));\n" +
"   diffuseColor.rgb *= mix(vec3(1.0), vec3(1.20, 1.26, 1.30), filt * uSorri * pele1 * (1.0 - gLab)); }\n" +
" vec3 qP = vPosM * 1800.0;\n" +
" float fw = length(fwidth(qP));\n" +
" float fadeP = 1.0 - smoothstep(0.6, 1.45, fw), fadeM = 1.0 - smoothstep(0.12, 0.35, fw);\n" +
" float gCab = pd4.a * (1.0 - zBoca) * pele1 * uPeleK;\n" +
" vec3 qS = vPosM * 2900.0; float fadeS = 1.0 - smoothstep(0.4, 1.0, length(fwidth(qS)));\n" +
" float fioC = 0.32 * gCab; if (gCab > 0.0 && fadeS > 0.0) fioC = mix(fioC, smoothstep(0.78 - 0.26 * gCab, 0.95 - 0.17 * gCab, pRn(qS)), fadeS);\n" +
" gCab = smoothstep(0.0, 0.35, gCab);\n" +
" diffuseColor.rgb *= 1.0 - gCab * 0.22 * fioC * vec3(1.0, 1.0, 0.85);\n" +
" gPoro = 0.0; if (fadeP > 0.0) gPoro = smoothstep(0.56, 0.92, pRn(qP)) * fadeP * gPd.b * pele1 * (1.0 - gPelo);\n" +
" float largo = pRn(vPosM * 260.0) - 0.5;\n" +
" gH = -0.000020 * gPoro + 0.000004 * largo * pele1;\n" +
"#ifndef PELE_LEVE\n" +
" float d1 = pRn(vec3((vPosM.x + vPosM.y) * 5200.0, (vPosM.x - vPosM.y) * 900.0, vPosM.z * 900.0));\n" +
" float d2 = pRn(vec3((vPosM.x - vPosM.y) * 5200.0 + 7.0, (vPosM.x + vPosM.y) * 900.0, vPosM.z * 900.0 + 3.0));\n" +
" gH += -0.0000030 * (smoothstep(0.55, 0.9, d1) + smoothstep(0.55, 0.9, d2)) * fadeM * pele1 * (1.0 - gLab) * (1.0 - gPelo);\n" +
" float fis = pRn(vec3(vPosM.x * 2600.0, vPosM.y * 260.0, vPosM.z * 2600.0));\n" +
" gH += -0.000042 * smoothstep(0.45, 0.95, fis) * gLab * (1.0 - smoothstep(0.3, 0.8, fw * 1.4));\n" +
"#endif\n" +
" gH += 0.00004 * gPelo + 0.000008 * gCab * fioC * fadeS;\n" +
" diffuseColor.rgb *= 1.0 - 0.05 * gPoro - 0.01 * (1.0 - fadeP) * gPd.b * pele1;\n" +
" float fadeP2 = 1.0 - smoothstep(0.5, 1.2, fw * 0.39);\n" +
" float grao = 0.0; if (fadeP < 1.0 && fadeP2 > 0.0) grao = smoothstep(0.55, 0.92, pRn(vPosM * 700.0)) * fadeP2 * (1.0 - fadeP) * gPd.b * pele1 * (1.0 - gPelo) * (1.0 - gLab);\n" +
" diffuseColor.rgb *= 1.0 - 0.015 * grao * vec3(1.0, 1.1, 1.1);\n" +
" gH += -0.000006 * grao;\n" +
" diffuseColor.rgb *= 1.0 - 0.6 * junta;\n" +
" { float mi = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb += (mi < 0.04 ? sqrt(0.16 * max(mi, 0.0)) - mi : 0.04) * pele1 * uPeleK; }\n" +
"")
.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" +
" { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);\n" +
"   float dhx = dFdx(gH), dhy = dFdy(gH);\n" +
"   vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);\n" +
"   float det = dot(dpx, r1);\n" +
"   vec3 grad = sign(det) * (dhx * r1 + dhy * r2);\n" +
"   normal = normalize(abs(det) * normal - grad); }")
.replace("#include <clearcoat_normal_fragment_maps>", "#include <clearcoat_normal_fragment_maps>\n" +
"#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.85));\n#endif")
.replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n" +
" float rgPele = mix(0.56, 0.45, gPd.r) + 0.06 * gPoro;\n" +
" float labC = smoothstep(0.02, 0.4, gLab) * smoothstep(0.6474, 0.6496, vUvP.y);\n" +
" rgPele = mix(rgPele, mix(0.50, 0.66, labC), smoothstep(0.0, 0.5, gLab));\n" +
" rgPele = mix(rgPele, 0.65, gPelo);\n" +
" material.roughness = mix(material.roughness, rgPele, 1.0 - vMuc);\n" +
" float oleo = smoothstep(0.15, 0.85, gPd.r) * (1.0 - gPelo) * pele1;\n" +
" float bordaS = 1.0 - 0.8 * uSorri * smoothstep(6.0, 10.0, aB) * (1.0 - smoothstep(18.0, 24.0, aB)) * smoothstep(1.0, 4.0, hB) * (1.0 - smoothstep(13.0, 20.0, hB)) * (1.0 - gLab);\n material.specularColor *= bordaS;\n" +
" material.specularColor *= (1.0 - 0.9 * junta) * (1.0 - 0.55 * labC) * (1.0 - 0.55 * gPoro) * (1.0 - 0.5 * gPelo) * (1.0 + 0.9 * oleo);\n" +
"#ifdef USE_CLEARCOAT\n" +
" material.clearcoat *= min(1.8, max(gLab * 0.17 * (1.0 - 0.8 * labC), 0.07 + 0.34 * oleo * (1.0 - smoothstep(0.0, 0.4, gLab))));\n" +
" material.clearcoat *= (1.0 - 0.9 * junta) * bordaS;\n" +
" material.clearcoatRoughness = mix(mix(0.42, 0.26, oleo) + 0.30 * gPoro, 0.40, gLab);\n" +
"#endif\n" +
"#ifdef USE_SHEEN\n material.sheenColor *= 1.0 - gPelo;\n#endif")
.replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n" +
"#if defined( RE_IndirectSpecular ) && defined( USE_CLEARCOAT )\n" +
" clearcoatRadiance *= 1.0 + 1.6 * oleo * (1.0 - gLab) + 0.5 * gLab;\n" +
" radiance *= 1.0 + 0.5 * oleo * (1.0 - gLab);\n" +
"#endif")
.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" +
" { float ao = mix(1.0, smoothstep(0.0, 1.0, vAO), mix(0.60, 0.36, uSorri) * pele1);\n" +
"   reflectedLight.indirectDiffuse *= ao * mix(1.0, 1.75, pele1); reflectedLight.indirectSpecular *= ao * ao;\n" +
"   reflectedLight.directDiffuse *= mix(1.0, ao, 0.25); reflectedLight.directSpecular *= mix(1.0, ao, 0.6); }\n" +
" { vec3 difT = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float macia = 0.62 * pele1 * uPeleK;\n" +
"   reflectedLight.directDiffuse = mix(difT, diffuseColor.rgb * 0.95, macia); reflectedLight.indirectDiffuse = vec3(0.0); }\n" +
" { vec2 cB = vec2((abs(vUvP.x - 0.5) - 0.0430) / 0.0065, (vUvP.y - 0.6477) / 0.0070); float semB = 1.0 - 0.92 * exp(-dot(cB, cB)) * pele1;\n" +
"   reflectedLight.directSpecular *= semB; reflectedLight.indirectSpecular *= semB;\n" +
"#ifdef USE_CLEARCOAT\n   clearcoatSpecularDirect *= semB; clearcoatSpecularIndirect *= semB;\n#endif\n" +
"#ifdef USE_SHEEN\n   sheenSpecularDirect *= semB; sheenSpecularIndirect *= semB;\n#endif\n }\n" +
"#if NUM_DIR_LIGHTS > 0\n" +
" { vec3 sssCor = vec3(0.12, 0.045, 0.03) * (0.35 + 0.65 * gPd.g) * (1.0 - vMuc) * (1.0 - gPelo);\n" +
"   for (int i = 0; i < NUM_DIR_LIGHTS; i++) {\n" +
"     float nl = dot(normal, directionalLights[i].direction);\n" +
"     float emb = max(0.0, (nl + 0.5) / 1.5) - max(nl, 0.0);\n" +
"     reflectedLight.directDiffuse += emb * directionalLights[i].color * diffuseColor.rgb * sssCor;\n" +
"     float atras = pow(clamp(dot(-geometryViewDir, directionalLights[i].direction), 0.0, 1.0), 3.0);\n" +
"     reflectedLight.directDiffuse += atras * gPd.g * gPd.g * (1.0 - max(nl, 0.0)) * directionalLights[i].color * diffuseColor.rgb * vec3(0.50, 0.15, 0.07) * (1.0 - vMuc) * (1.0 - gPelo);\n" +
"   } }\n#endif");
}
const PELE_BARATA = NIVEL >= 1;
function peleBarata(sh, esc) {
const alt = cena.environment.image.height, mip = Math.log2(alt) - 2, C = THREE.ShaderChunk;
const cubo = C.cube_uv_reflection_fragment.replace(/#ifdef texture2DGradEXT[\s\S]*?#endif/, "return textureLod( envMap, uv, 0.0 ).rgb;").replace("texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) )", "textureLod( envMap, uv, 0.0 )");
Object.assign(sh.uniforms, { uSorri: U_SORRI, tPeleCor: U_PELE_COR, tPeleDados: U_PELE_DADOS, uPeleK: U_PELE_K });
sh.vertexShader = "#define ENVMAP_TYPE_CUBE_UV\n#define CUBEUV_TEXEL_WIDTH " + (1 / (3 * Math.max(2 ** mip, 112))) + "\n#define CUBEUV_TEXEL_HEIGHT " + (1 / alt) + "\n#define CUBEUV_MAX_MIP " + mip.toFixed(1) + "\n" +
"#include <common>\n#include <color_pars_vertex>\n#include <morphtarget_pars_vertex>\n" + JAN_F.replace("varying vec3 vJanP;", "vec3 vJanP;") + `
attribute vec2 uvPele; attribute float pPele, aoPele, muc;
uniform sampler2D tPeleDados, envMap; uniform float uPeleK, uSorri, envMapIntensity;
#if NUM_DIR_LIGHTS > 0
struct LuzD { vec3 direction; vec3 color; };
uniform LuzD directionalLights[ NUM_DIR_LIGHTS ];
#endif
varying vec2 vUvPi, vDirP; varying mediump vec3 vDif, vEspD, vEspI; varying mediump vec4 vM;
` + cubo + `
void main() {
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  gl_Position = projectionMatrix * mv;
  vJanP = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vUvPi = uvPele; vDirP = vec2(sin((uvPele.x - 0.5) * 6.2831853), cos((uvPele.x - 0.5) * 6.2831853));
  float mu = muc, pele1 = 1.0 - mu;
  vec4 pd = textureLod(tPeleDados, uvPele, 1.0);
  float aB = abs(uvPele.x - 0.5) * 360.0, hB = uvPele.y * 480.0 - 311.0;
  float lab = pd.a * (1.0 - step(0.06, abs(uvPele.x - 0.5))) * (1.0 - step(0.7083, uvPele.y)) * pele1;
  float labC = smoothstep(0.02, 0.4, lab) * smoothstep(0.6474, 0.6496, uvPele.y);
  float rg = mix(mix(0.56, 0.45, pd.r), mix(0.50, 0.66, labC), smoothstep(0.0, 0.5, lab));
  rg = clamp(mix(rg, 0.50, mu), 0.0525, 1.0);
  vec3 N = normalize(transformedNormal), V = normalize(-mv.xyz);
  float nv = clamp(dot(N, V), 0.0, 1.0), a2 = rg * rg; a2 *= a2;
  float aoB = smoothstep(0.0, 1.0, aoPele), ao = mix(1.0, aoB, mix(0.60, 0.36, uSorri) * pele1);
  float bordaS = 1.0 - 0.8 * uSorri * smoothstep(6.0, 10.0, aB) * (1.0 - smoothstep(18.0, 24.0, aB)) * smoothstep(1.0, 4.0, hB) * (1.0 - smoothstep(13.0, 20.0, hB)) * (1.0 - lab);
  vec2 cB = vec2((abs(uvPele.x - 0.5) - 0.0430) / 0.0065, (uvPele.y - 0.6477) / 0.0070);
  float semB = 1.0 - 0.92 * exp(-dot(cB, cB)) * pele1;
  vec3 dif = vec3(0.0), esp = vec3(0.0), sss = vec3(0.0), sssCor = vec3(0.12, 0.045, 0.03) * (0.35 + 0.65 * pd.g) * pele1;
  #if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    vec3 Ld = directionalLights[i].direction, Lc = directionalLights[i].color, H = normalize(Ld + V);
    float nl = dot(N, Ld), n1 = clamp(nl, 0.0, 1.0), nh = clamp(dot(N, H), 0.0, 1.0), q = nh * nh * (a2 - 1.0) + 1.0;
    float gv = n1 * sqrt(a2 + (1.0 - a2) * nv * nv), gl = nv * sqrt(a2 + (1.0 - a2) * n1 * n1);
    dif += n1 * Lc * 0.31830989;
    esp += n1 * Lc * (0.5 / max(gv + gl, 1e-6)) * (0.31830989 * a2 / (q * q));   // o Fresnel (quase constante) entra na cor do reflexo
    sss += (max(0.0, (nl + 0.5) / 1.5) - max(nl, 0.0)) * Lc * sssCor;
    sss += pow(clamp(dot(-V, Ld), 0.0, 1.0), 3.0) * pd.g * pd.g * (1.0 - max(nl, 0.0)) * Lc * vec3(0.50, 0.15, 0.07) * pele1;
  }
  #endif
  vec3 w = inverseTransformDirection(N, viewMatrix), qw = w * w;
  #define q qw
  float sala = max(${SALA}, 0.0) * envMapIntensity;
  #undef q
  vec3 Rf = inverseTransformDirection(normalize(mix(reflect(-V, N), N, rg * rg * rg * rg)), viewMatrix);
  vec3 rad = textureCubeUV(envMap, Rf, rg).rgb * envMapIntensity;
  vec4 r = rg * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);   // tabela do reflexo (Karis 2014)
  float a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
  dif = dif * mix(1.0, ao, 0.25) + sala * 0.96 * ao * mix(1.0, 1.75, pele1);
  vDif = mix(dif, vec3(0.95), 0.62 * pele1 * uPeleK) + sss;
  vEspD = esp * mix(1.0, ao, 0.6) * semB * bordaS + rad * ab.x * ao * ao * semB * bordaS;   // vezes o F0
  vEspI = rad * ab.y * ao * ao * semB;
  vM = vec4(mu, pPele, veBoca(), labC);
}`.replace("${SALA}", () => SALA.replace(/\bq\./g, "qw."));
sh.fragmentShader = `#include <common>
#include <color_pars_fragment>
uniform vec3 diffuse; uniform float opacity, uPeleK, uSorri; uniform sampler2D tPeleCor, tPeleDados;
varying vec2 vUvPi, vDirP; varying mediump vec3 vDif, vEspD, vEspI; varying mediump vec4 vM;
void main() {
  // atrás da cabeça o ângulo dá a volta (1 -> 0): só ali ele é calculado por pixel
  vec2 uvP = vUvPi;
  if (vDirP.y < -0.5) { float uA = atan(vDirP.x, vDirP.y) * 0.15915494 + 0.5, uB = fract(uA + 0.5) + 0.5; uvP.x = fwidth(uA) <= fwidth(uB) + 1e-4 ? uA : uB; }
  float aB = abs(uvP.x - 0.5) * 360.0, hB = uvP.y * 480.0 - 311.0;
  mediump float sombraB = 0.0, junta = 0.0, pele1 = 1.0 - vM.x;
  if (aB < 20.0 && abs(hB) < 6.0) {   // lábios: a parte que só aparece sorrindo e a linha entre eles (ver peleReal)
    float kB = uSorri * (1.0 - smoothstep(12.0, 15.6, aB)), lim = hB > 0.0 ? 2.7 - 1.1 * smoothstep(3.0, 14.0, aB) : 1.9 - 0.5 * smoothstep(3.0, 14.0, aB), dB = max(0.0, lim - abs(hB)) * step(0.0, 5.0 - abs(hB));
    uvP.y += sign(hB) * dB * 1.75 * kB / 480.0;
    sombraB = uSorri * (hB > 0.0 ? 0.42 * smoothstep(3.4, 0.2, hB) : 0.20 * smoothstep(1.6, 0.0, -hB)) * (1.0 - smoothstep(15.0, 17.5, aB));
    junta = (1.0 - uSorri) * (1.0 - smoothstep(14.5, 17.0, aB)) * (1.0 - smoothstep(0.3, 1.3, abs(hB)));
  }
  mediump vec4 pd = texture2D(tPeleDados, uvP), pc = texture2D(tPeleCor, uvP);
  mediump float zB = (1.0 - step(0.06, abs(uvP.x - 0.5))) * (1.0 - step(0.7083, uvP.y)), lab = pd.a * zB * pele1;
  pc.rgb *= 1.0 - sombraB * vec3(0.85, 1.0, 0.97);
  mediump float pelo = clamp((1.0 - pc.a) / 0.95, 0.0, 1.0) * pele1 * uPeleK, cab = pd.a * (1.0 - zB) * pele1 * uPeleK;
  vec3 cor = diffuse * vColor.rgb + vM.y * (mix(vec3(0.70, 0.66, 0.60), pc.rgb, uPeleK) - 1.0);
  if (uSorri > 0.0) { float filt = smoothstep(0.6620, 0.6720, uvP.y) * (1.0 - smoothstep(0.6860, 0.6960, uvP.y)) * (1.0 - smoothstep(0.012, 0.034, abs(uvP.x - 0.5)));
    cor *= mix(vec3(1.0), vec3(1.20, 1.26, 1.30), filt * uSorri * pele1 * (1.0 - lab)); }
  cor *= 1.0 - smoothstep(0.0, 0.35, cab) * 0.22 * 0.32 * cab * vec3(1.0, 1.0, 0.85);
  cor *= (1.0 - 0.01 * pd.b * pele1) * (1.0 - 0.6 * junta);
  { float mi = min(cor.r, min(cor.g, cor.b)); cor += (mi < 0.04 ? sqrt(0.16 * max(mi, 0.0)) - mi : 0.04) * pele1 * uPeleK; }
  mediump float oleo = smoothstep(0.15, 0.85, pd.r) * (1.0 - pelo) * pele1;
  mediump float f0 = 0.0278 * (1.0 - 0.9 * junta) * (1.0 - 0.55 * vM.w) * (1.0 - 0.5 * pelo) * (1.0 + 0.9 * oleo);
  gl_FragColor = vec4(cor * vDif + vEspD * f0 + vEspI, opacity);
  { float mE = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b)); gl_FragColor.rgb += (mE < 0.04 ? sqrt(0.16 * max(mE, 0.0)) - mE : 0.04) * min(1.0, vM.x * 4.0) * vec3(1.0, 0.88, 0.88); }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float borda = smoothstep(0.0, 1.0, (uvP.y * 0.48 + 1.2 - 1.378) / 0.027);
  #ifdef OPAQUE
  gl_FragColor = vec4(gl_FragColor.rgb * borda, borda);
  #else
  gl_FragColor.a = mix(1.0, opacity, vM.z) * borda;
  #endif
}`;
}
const FRENTE_PELE = [], MAT_FRENTE = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
const U_FECHA = { value: 1 };
let INTERNO = null;
const RE_INTERNO = /^(Web_(Sup|Inf)_|Gengiva_|Lingua|Palato|Uvula|Amigdala|Arco_Posterior|Canal_|Osso_|Rebordo_|Implante_|Lente_|Placa_|Fio_|Tubo_)/;
const MAT_PELOS = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: true });
const PELOS = [];
function pelos3d(m) {
const g = m.geometry, pos = g.attributes.position, nrm = g.attributes.normal, n = pos.count;
modelo.updateMatrixWorld(true);
const Mr = new THREE.Matrix4().copy(modelo.matrixWorld).invert().multiply(m.matrixWorld), Mi = Mr.clone().invert();
const Nm = new THREE.Matrix3().getNormalMatrix(Mr);
const RR = 0.09, ZC = 0.02, ax = (gr) => (gr * Math.PI / 180) * RR;
const P = new Float32Array(n * 3), N = new Float32Array(n * 3), grade = new Map(), C = 0.002;
const p = new THREE.Vector3(), q = new THREE.Vector3();
for (let k = 0; k < n; k++) {
p.fromBufferAttribute(pos, k).applyMatrix4(Mr); q.fromBufferAttribute(nrm, k).applyMatrix3(Nm).normalize();
P.set([p.x, p.y, p.z], k * 3); N.set([q.x, q.y, q.z], k * 3);
const th = Math.atan2(p.x, p.z - ZC);
if (Math.abs(th) > 1.0 || p.y < 1.54 || p.y > 1.62) continue;
if (q.x * Math.sin(th) + q.z * Math.cos(th) < 0.25) continue;
const X = th * RR, ch = Math.round(X / C) + "," + Math.round(p.y / C);
(grade.get(ch) || grade.set(ch, []).get(ch)).push(k);
}
const perto = (X, Z) => {
let best = -1, bd = Infinity;
const cx = Math.round(X / C), cz = Math.round(Z / C);
for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of grade.get(cx + i + "," + (cz + j)) || []) {
const th = Math.atan2(P[k * 3], P[k * 3 + 2] - ZC), d = (th * RR - X) ** 2 + (P[k * 3 + 1] - Z) ** 2;
if (d < bd) { bd = d; best = k; }
}
return best;
};
let semente = 20261221;
const rnd = () => ((semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296);
const normal = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return u - 3; };
const vs = [], cs = [], idx = [], raizes = [];
const K = 4, V = new THREE.Vector3(), Nn = new THREE.Vector3(), Th = new THREE.Vector3(), Up = new THREE.Vector3(0, 1, 0);
const D = new THREE.Vector3(), B = new THREE.Vector3(), raiz = new THREE.Vector3(), pt = new THREE.Vector3(), cor = new THREE.Color();
const fio = (X, Z, dx, dz, L, ergue, curva, enrola, corRGB, a0, a1) => {
const k = perto(X, Z); if (k < 0) return;
V.fromArray(P, k * 3); Nn.fromArray(N, k * 3);
const th = Math.atan2(V.x, V.z - ZC), r = Math.hypot(V.x, V.z - ZC);
Th.set(Math.cos(th), 0, -Math.sin(th));
raiz.copy(V).addScaledVector(Th, (X - th * RR) * r / RR).addScaledVector(Up, Z - V.y);
raiz.addScaledVector(Nn, -raiz.clone().sub(V).dot(Nn) + 0.00012);
D.copy(Th).multiplyScalar(dx).addScaledVector(Up, dz); D.addScaledVector(Nn, -D.dot(Nn)).normalize();
B.crossVectors(Nn, D).normalize();
cor.setRGB(corRGB[0], corRGB[1], corRGB[2], THREE.SRGBColorSpace);
const base = vs.length / 3;
for (let i = 0; i <= K; i++) {
const t = i / K;
pt.copy(raiz).addScaledVector(D, Math.cos(ergue) * L * t).addScaledVector(Nn, (Math.sin(ergue) * t + enrola * t * t) * L).addScaledVector(B, curva * L * t * t);
pt.applyMatrix4(Mi); vs.push(pt.x, pt.y, pt.z);
cs.push(cor.r, cor.g, cor.b, a0 + (a1 - a0) * t);
if (i) idx.push(base + i - 1, base + i);
}
raizes.push(k, K + 1);
};
for (const lado of [-1, 1]) {
const dz0 = lado > 0 ? 0.0004 : 0;
const pts = [[ax(8.5), 1.5890], [ax(16.0), 1.5912], [ax(26.0), 1.5944], [ax(33.0), 1.5933], [ax(40.5), 1.5906]];
const alt = [0.0040, 0.0050, 0.0040, 0.0028, 0.0010];
const falhas = [rnd(), rnd(), rnd()].map((v) => 0.15 + 0.8 * v);
for (let f = 0; f < (CEL ? 160 : 280); f++) {
const s = rnd() ** 0.9;
if (Math.min(...falhas.map((v) => Math.abs(s - v))) < 0.03 && rnd() < 0.3) continue;
const kk = Math.min(Math.floor(s * 4), 3), fr = s * 4 - kk;
const cx = pts[kk][0] * (1 - fr) + pts[kk + 1][0] * fr;
let cz = pts[kk][1] * (1 - fr) + pts[kk + 1][1] * fr + dz0;
const h = alt[kk] * (1 - fr) + alt[kk + 1] * fr;
cz += Math.max(-0.6, Math.min(0.6, normal() * 0.45)) * h;
const tab = [[0, 72], [0.12, 55], [0.35, 32], [0.65, 8], [1.0, -26]];
let j = 0; while (j < tab.length - 2 && s > tab[j + 1][0]) j++;
const ga = tab[j][1] + (tab[j + 1][1] - tab[j][1]) * Math.min(1, (s - tab[j][0]) / (tab[j + 1][0] - tab[j][0])) + normal() * 11;
const a = (ga * Math.PI) / 180;
const L = (0.0036 + rnd() * 0.0028) * (1 - 0.35 * s);
const escuro = rnd() < 0.6 + 0.25 * Math.min(1, s * 2.5);
const op = (0.10 + rnd() * 0.11) * (0.40 + 0.60 * Math.min(1, s * 3));
fio(lado * cx, cz, lado * Math.cos(a), Math.sin(a), L, 0.18 + rnd() * 0.18, normal() * 0.14, -0.16,
escuro ? [0.37, 0.31, 0.285] : [0.47, 0.395, 0.355], op * 0.75, op * 0.2);
}
}
const OLHO_X = ax(24.7), OLHO_Z = 1.5698, OLHO_MEIA = ax(12.9);
for (const lado of [-1, 1]) {
const tufos = Array.from({ length: 26 }, () => 0.04 + rnd() * 0.94).sort((x, y) => x - y);
for (let f = 0; f < (CEL ? 45 : 70); f++) {
const s = rnd();
const x = OLHO_X - OLHO_MEIA * 0.95 + s * OLHO_MEIA * 1.88;
const dx = (x - OLHO_X) / OLHO_MEIA, z = OLHO_Z + 0.0009 * dx + 0.0024 * dx * dx;
const t = tufos.reduce((b, v) => (Math.abs(v - s) < Math.abs(b - s) ? v : b), tufos[0]);
const a = ((-95 + 46 * (t - 0.35) + 0.4 * 46 * (s - t) + normal() * 5) * Math.PI) / 180;
const L = (0.0018 + rnd() * 0.0010) * (0.55 + 0.6 * Math.min(1, s * 1.25)) * (s < 0.12 ? 0.6 : 1);
fio(lado * x, z + 0.0001, lado * Math.cos(a), Math.sin(a), L, 0.5 + rnd() * 0.15, normal() * 0.08, 0.55,
[0.23, 0.215, 0.21], 0.27, 0.05);
}
}
if (!vs.length) return;
const geo = new THREE.BufferGeometry();
geo.setAttribute("position", new THREE.Float32BufferAttribute(vs, 3));
geo.setAttribute("color", new THREE.Float32BufferAttribute(cs, 4));
geo.setIndex(idx);
const morf = g.morphAttributes.position;
if (morf && morf.length) {
geo.morphAttributes.position = morf.map((ma) => {
const arr = new Float32Array(vs.length);
let v = 0;
for (let i = 0; i < raizes.length; i += 2) {
const k = raizes[i], dx = ma.getX(k), dy = ma.getY(k), dz = ma.getZ(k);
for (let j = 0; j < raizes[i + 1]; j++, v += 3) { arr[v] = dx; arr[v + 1] = dy; arr[v + 2] = dz; }
}
return new THREE.Float32BufferAttribute(arr, 3);
});
geo.morphTargetsRelative = g.morphTargetsRelative;
}
const linhas = new THREE.LineSegments(geo, MAT_PELOS);
linhas.name = "Pelos3D"; linhas.frustumCulled = false; linhas.renderOrder = 1;
m.add(linhas);
PELOS.push(linhas);
}
const AO_BUF = await AO_PELE;
pele.traverse((m) => {
if (!m.isMesh) return;
malhasPele.push(m);
const nome = m.material.name;
if (nome.startsWith("Marfim")) {
const g = m.geometry, c = g.attributes.color, n = g.attributes.position.count;
const cor = new Float32Array(n * 3), muc = new Float32Array(n), pp = new Float32Array(n), tmp = new THREE.Color();
modelo.updateMatrixWorld(true);
const Mb = new THREE.Matrix4().copy(modelo.matrixWorld).invert().multiply(m.matrixWorld), pb = new THREE.Vector3(), sb = new THREE.Vector3(), so = g.morphAttributes.position && g.morphAttributes.position[0];
for (let k = 0; k < n; k++) {
const e = c ? c.getX(k) : 0, mu = c ? c.getY(k) : 0, fd = c ? c.getZ(k) : 0;
tmp.copy(PELE).lerp(MUCOSA, mu).lerp(MUCOSA_FUNDA, fd * 0.85).lerp(ESCURO, e * 0.8);
if (so && mu > 0.05) {
pb.fromBufferAttribute(g.attributes.position, k); sb.fromBufferAttribute(so, k); if (g.morphTargetsRelative) sb.add(pb); pb.applyMatrix4(Mb); sb.applyMatrix4(Mb);
const naBorda = 1 - Math.min(1, Math.abs(pb.y - 1.5115) / 0.006), arco = pb.z + 0.9 * pb.x * pb.x / 0.024;
if (naBorda > 0) { const dentro = THREE.MathUtils.smoothstep(0.1245 - arco, 0, 0.0095), cima = sb.y - pb.y > -0.0025; tmp.multiplyScalar(1 - Math.min(1, naBorda * 2) * mu * (cima ? 0.22 + 0.5 * dentro : 0.08 + 0.45 * dentro)); }
}
cor[k * 3] = tmp.r; cor[k * 3 + 1] = tmp.g; cor[k * 3 + 2] = tmp.b; muc[k] = Math.max(mu, e);
pp[k] = (1 - mu) * (1 - fd * 0.85) * (1 - e * 0.8);
}
g.setAttribute("color", new THREE.BufferAttribute(cor, 3));
g.setAttribute("muc", new THREE.BufferAttribute(muc, 1));
g.setAttribute("pPele", new THREE.BufferAttribute(pp, 1));
const real = !!(PELE_COR && PELE_DADOS);
if (real) {
modelo.updateMatrixWorld(true);
const Mr = new THREE.Matrix4().copy(modelo.matrixWorld).invert().multiply(m.matrixWorld), p = new THREE.Vector3();
const pos = g.attributes.position, uvp = new Float32Array(n * 2);
for (let k = 0; k < n; k++) {
p.fromBufferAttribute(pos, k).applyMatrix4(Mr);
uvp[k * 2] = Math.atan2(p.x, -0.02 + p.z) / (2 * Math.PI) + 0.5;
uvp[k * 2 + 1] = (p.y - 1.2) / 0.48;
}
g.setAttribute("uvPele", new THREE.BufferAttribute(uvp, 2));
const ao = new Float32Array(n).fill(1);
if (AO_BUF && AO_BUF.byteLength === n) { const b = new Uint8Array(AO_BUF); for (let k = 0; k < n; k++) ao[k] = b[k] / 255; }
g.setAttribute("aoPele", new THREE.BufferAttribute(ao, 1));
m.userData.escPele = new THREE.Vector3().setFromMatrixScale(Mr).x;
}
m.material = real
? new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.58, ior: 1.4, clearcoat: 0.55, clearcoatRoughness: 0.42,
sheen: 0.12, sheenColor: lin(0.95, 0.72, 0.62), sheenRoughness: 0.75 })
: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.2, sheenColor: 0xffffff, sheenRoughness: 0.6 });
const escPele = m.userData.escPele || 1;
m.material.onBeforeCompile = (sh) => {
sh.vertexShader = "attribute float muc;\nvarying float vMuc;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vMuc = muc;");
sh.fragmentShader = "varying float vMuc;\n" + sh.fragmentShader.replace("#include <lights_physical_fragment>",
"#include <lights_physical_fragment>\n" +
"#ifdef USE_SHEEN\n material.sheenColor *= 1.0 - vMuc;\n#endif\n" +
"#ifdef USE_CLEARCOAT\n material.clearcoat *= 1.0 - 0.75 * vMuc;\n#endif\n" +
" material.roughness = mix(material.roughness, 0.50, vMuc);")
.replace("#include <tonemapping_fragment>", "{ float mE = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b)); gl_FragColor.rgb += (mE < 0.04 ? sqrt(0.16 * max(mE, 0.0)) - mE : 0.04) * min(1.0, vMuc * 4.0) * vec3(1.0, 0.88, 0.88); }\n#include <tonemapping_fragment>")
.replace("#include <dithering_fragment>", "gl_FragColor.a = mix(1.0, gl_FragColor.a, veBoca());\n" +
"#include <dithering_fragment>");
comJanela(sh);
if (real) (PELE_BARATA ? peleBarata : peleReal)(sh, escPele);
};
m.material.customProgramCacheKey = () => (real ? (PELE_BARATA ? "peleBarata1" : "peleReal6") : "peleMucosa");
if (real) pelos3d(m);
} else {
const g = m.geometry, c = g.attributes.color;
if (c) {
const n = g.attributes.position.count, cor = new Float32Array(n * 3), tmp = new THREE.Color();
for (let k = 0; k < n; k++) {
tmp.copy(MUCOSA).lerp(MUCOSA_FUNDA, c.getZ(k) * 0.85).lerp(ESCURO, c.getX(k) * 0.8);
cor[k * 3] = tmp.r; cor[k * 3 + 1] = tmp.g; cor[k * 3 + 2] = tmp.b;
}
g.setAttribute("color", new THREE.BufferAttribute(cor, 3));
}
m.material = new THREE.MeshPhysicalMaterial({ color: c ? 0xffffff : MUCOSA, vertexColors: !!c, roughness: 0.62, clearcoat: 0.14, clearcoatRoughness: 0.42 });
m.material.userData.boca = true;
}
});
const fundo = no("Boca_Fundo_w"); if (fundo) fundo.traverse((m) => { if (m.isMesh) m.material = new THREE.MeshBasicMaterial({ color: 0x1c0708 }); });
const matsPele = [];
const OSSO_GENGIVA = {}, CORTE_OSSO = { Sup: new THREE.Plane(), Inf: new THREE.Plane() }, caixaGengiva = new THREE.Box3();
const CIMA = new THREE.Vector3(0, 1, 0), BAIXO = new THREE.Vector3(0, -1, 0);
const RAIZ_CORTE = [new THREE.Plane(), new THREE.Plane()];
malhasPele.forEach((m) => { if (!m.material.userData.boca && (m.material.vertexColors || !m.material.color || m.material.color.r > 0.1)) matsPele.push(m.material); });
const matsBoca = [...new Set(malhasPele.map((m) => m.material).filter((mt) => !matsPele.includes(mt)))];
const matFundo = []; if (fundo) fundo.traverse((m) => { if (m.isMesh) matFundo.push(m.material); });
const FUNDO_ESCURO = new THREE.Color(0x1c0708), FUNDO_MUCOSA = lin(0.24, 0.07, 0.08);
const DENTE_MARFIM = lin(0.95, 0.91, 0.82), DENTE_MARFIM_E = lin(0.95, 0.91, 0.82).multiplyScalar(0.035);
const DENTE_BRANCO = lin(0.87, 0.78, 0.68),DENTE_AMARELO = lin(0.87, 0.70, 0.49);
const matDente = new THREE.MeshPhysicalMaterial({ color: DENTE_BRANCO.clone(), roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.15, sheen: 0.3, sheenColor: 0xfff8ee,
envMap: cena.environment, envMapIntensity: 0.46 });
const matGengiva = new THREE.MeshPhysicalMaterial({ envMap: cena.environment, envMapIntensity: 0.55, color: lin(0.52, 0.27, 0.26), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.45, sheenColor: lin(1.0, 0.45, 0.42), sheenRoughness: 0.55 });
if (NIVEL >= 1) { matDente.sheen = 0; matGengiva.sheen = 0; }
const matMetal = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.28 });
const corteFio = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
const matFio = matMetal.clone(); matFio.clippingPlanes = [corteFio];
const matPlaca = new THREE.MeshPhysicalMaterial({ color: lin(0.86, 0.92, 0.98), roughness: 0.05, transparent: true, opacity: 0.34, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, depthWrite: false, side: THREE.DoubleSide });
const matLente = new THREE.MeshPhysicalMaterial({ color: lin(0.94, 0.93, 0.89), roughness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.06, sheen: 0.4, sheenColor: 0xffffff, transparent: true, opacity: 1, envMap: cena.environment, envMapIntensity: 0.46 });
const rimPlaca = { value: 0.35 };
matPlaca.onBeforeCompile = (sh) => {
sh.uniforms.uRim = rimPlaca;
sh.fragmentShader = "uniform float uRim;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
"float fr = pow(1.0 - abs(dot(normalize(-vViewPosition), normal)), 3.0);\n gl_FragColor.rgb += vec3(0.75, 0.88, 1.0) * fr * uRim;\n gl_FragColor.a = max(gl_FragColor.a, fr * uRim * 0.6);\n#include <dithering_fragment>");
};
const matPlacaB = matPlaca.clone(); matPlacaB.onBeforeCompile = matPlaca.onBeforeCompile;
const matCoroa = matDente.clone();
const matTitanio =new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.32 });
const matSome = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const INCHA = { value: 0 };
const JAN = { uJanC: { value: new THREE.Vector3() }, uJanR: { value: new THREE.Vector2(0.03, 0.02) }, uCorK: { value: 0 },
uVeR: { value: new THREE.Vector2(0.045, 0.034) } };
const JAN_V = "varying vec3 vJanP;\n", JAN_VP = "\n vJanP = (modelMatrix * vec4(transformed, 1.0)).xyz;";
const JAN_F = "uniform vec3 uJanC;\nuniform vec2 uJanR;\nuniform float uCorK;\nuniform vec2 uVeR;\nvarying vec3 vJanP;\n" +
"float veBoca() { vec2 d = (vJanP.xy - uJanC.xy) / uVeR; d.y *= d.y < 0.0 ? 0.8 : 1.0; return 1.0 - smoothstep(0.75, 1.0, length(d)); }\n" +
"vec3 corredor() { return mix(vec3(1.0), vec3(0.36, 0.24, 0.20), uCorK * smoothstep(0.45, 0.9, abs(vJanP.x - uJanC.x) / uJanR.x)); }\n";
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
mat.transparent = true;
mat.onBeforeCompile = (sh) => {
Object.assign(sh.uniforms, u);
sh.vertexShader = "attribute float aMargem;\nattribute float aBorda;\nvarying float vBorda;\nuniform float uInch;\nuniform vec3 uCoroa;\nuniform float uEsc;\nvarying float vMargem;\nvarying vec3 vPosG;\nvarying float vAltG;\n" + sh.vertexShader.replace("#include <begin_vertex>",
"#include <begin_vertex>\n vBorda = aBorda;\n vPosG = position * uEsc;\n vAltG = (modelMatrix * vec4(transformed, 1.0)).y;\n float mS = aMargem * aMargem * (3.0 - 2.0 * aMargem);\n float inchaM = uInch * mS;\n vMargem = mS;\n" +
" float rola = uInch * smoothstep(0.1, 0.55, aMargem) * (1.0 - 0.65 * smoothstep(0.7, 1.0, aMargem));\n" +
" transformed += (normalize(objectNormal) * 0.00015 * rola) / uEsc;");
sh.fragmentShader = "varying float vBorda;\nuniform float uInch;\nuniform vec3 uCorM;\nuniform float uVest;\nuniform float uVBorda;\nuniform float uVDir;\nvarying float vMargem;\nvarying vec3 vPosG;\nvarying float vAltG;\n" +
"float hs3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n" +
"float pontilha(vec3 p) { vec3 q = p * 2600.0, i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);\n" +
"  float a = mix(mix(hs3(i), hs3(i + vec3(1,0,0)), f.x), mix(hs3(i + vec3(0,1,0)), hs3(i + vec3(1,1,0)), f.x), f.y);\n" +
"  float b = mix(mix(hs3(i + vec3(0,0,1)), hs3(i + vec3(1,0,1)), f.x), mix(hs3(i + vec3(0,1,1)), hs3(i + vec3(1,1,1)), f.x), f.y);\n" +
"  float n = mix(a, b, f.z); return -n * n; }\n" +
"float vn3(vec3 q) { vec3 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);\n" +
"  float a = mix(mix(hs3(i), hs3(i + vec3(1,0,0)), f.x), mix(hs3(i + vec3(0,1,0)), hs3(i + vec3(1,1,0)), f.x), f.y);\n" +
"  float b = mix(mix(hs3(i + vec3(0,0,1)), hs3(i + vec3(1,0,1)), f.x), mix(hs3(i + vec3(0,1,1)), hs3(i + vec3(1,1,1)), f.x), f.y);\n" +
"  return mix(a, b, f.z); }\n" +
sh.fragmentShader
.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" +
" { float esc = length(fwidth(vPosG)) * 2600.0;\n" +
"   float amp = 0.000035 * (1.0 - smoothstep(0.35, 1.1, esc)) * (1.0 - uInch) * (1.0 - smoothstep(0.55, 0.9, vMargem));\n" +
"   if (amp > 0.0) { float h = pontilha(vPosG) * amp;\n" +
"     vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);\n" +
"     float det = dot(sx, r1) * faceDirection; vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);\n" +
"     normal = normalize(abs(det) * normal - gr); } }")
.replace("#include <color_fragment>", "#include <color_fragment>\n" +
(NIVEL >= 2 ? "" : " { float t = vn3(vPosG * 330.0) * 0.6 + vn3(vPosG * 110.0 + 7.0) * 0.4; diffuseColor.rgb *= 0.94 + 0.12 * t; }\n") +
" diffuseColor.rgb = mix(diffuseColor.rgb, uCorM, uInch * smoothstep(0.15, 0.95, vMargem) * 0.75);\n" +
" if (uInch > 0.45) { float sg = smoothstep(0.72, 0.86, vn3(vPosG * 900.0)) * smoothstep(0.5, 0.95, vBorda) * smoothstep(0.45, 0.85, uInch);\n" +
"   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.012, 0.022), sg * 0.75); }")
.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.22, uInch * smoothstep(0.1, 0.8, vMargem));")
.replace("#include <dithering_fragment>", " if (uVest > 0.0) { float dv = (vAltG - uVBorda) * uVDir + (vn3(vPosG * 70.0) - 0.5) * 0.0028;\n" +
"   gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.90, 0.64, 0.70), uVest * smoothstep(0.0075, 0.011, dv));\n" +
"   gl_FragColor.a *= 1.0 - uVest * smoothstep(0.0095, 0.0145, dv); }\n" +
" gl_FragColor.rgb *= corredor();\n#include <dithering_fragment>");
comJanela(sh);
};
return mat;
}
function assa(g, M) {
for (const nome of ["position", "normal"]) {
const a = g.attributes[nome]; if (!a || a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue;
const f = new Float32Array(a.count * 3);
for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
g.setAttribute(nome, new THREE.BufferAttribute(f, 3));
}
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
const m = n.isMesh ? n : n.children.find((c) => c.isMesh && c.name === "Web_" + nome);
if (!m) continue;
malhas[nome] = m;
if (nome.startsWith("Gengiva")) m.material = GENGIVA[nome] = incha(matGengiva.clone(), m);
else if (nome.startsWith("Osso")) { m.material = matSome; ossos.push(m); }
else if (nome.startsWith("Placa")) { m.material = nome.endsWith("antes") ? matPlaca : matPlacaB; m.renderOrder = 2; n.visible = false; placas[nome] = n; }
else if (INTERIOR.has(nome)) { m.material = matInterior(nome); m.renderOrder = -1; }
else m.material = matDente;
}
const MAT_PONTA = new THREE.Matrix4(), pontaP = new THREE.Vector3();
for (const [nome, m] of Object.entries(malhas)) {
if (m.material !== matDente) continue;
const pos = m.geometry.attributes.position, n = pos.count, ys = new Float32Array(n);
const M = dados.mats.depois_neutro[nome]; MAT_PONTA.fromArray(M || new THREE.Matrix4().toArray());
let y0 = Infinity, y1 = -Infinity;
for (let k = 0; k < n; k++) { const y = pontaP.fromBufferAttribute(pos, k).applyMatrix4(MAT_PONTA).y; ys[k] = y; if (y < y0) y0 = y; if (y > y1) y1 = y; }
const cima = nome.startsWith("Sup"), coroa = (dados.corte && dados.corte[nome]) || (y1 - y0) * 0.43;
const a = new Float32Array(n);
for (let k = 0; k < n; k++) a[k] = THREE.MathUtils.clamp(cima ? (y0 + coroa - ys[k]) / coroa : (ys[k] - (y1 - coroa)) / coroa, 0, 1);
m.geometry.setAttribute("aCoroa", new THREE.BufferAttribute(a, 1));
const [, arc, lado, num] = nome.match(/^(Sup|Inf)_([DE])(\d)/) || [];
const centro = (nn) => { const mm = malhas[nn], M2 = dados.mats.depois_neutro[nn]; if (!mm || !M2) return null; if (!mm.geometry.boundingBox) mm.geometry.computeBoundingBox(); return mm.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(MAT_PONTA.fromArray(M2)); };
const c0 = num && centro(nome), antes = num && centro(+num > 1 ? `${arc}_${lado}${num - 1}` : `${arc}_${lado === "D" ? "E" : "D"}1`), dep = num && centro(`${arc}_${lado}${+num + 1}`), l = new Float32Array(n);
if (c0 && antes) {
const dir = (dep || c0).clone().sub(antes).setY(0).normalize(); MAT_PONTA.fromArray(M); let lo = 0, hi = 0;
for (let k = 0; k < n; k++) { l[k] = pontaP.fromBufferAttribute(pos, k).applyMatrix4(MAT_PONTA).sub(c0).dot(dir); if (a[k] > 0.05) { lo = Math.min(lo, l[k]); hi = Math.max(hi, l[k]); } }
for (let k = 0; k < n; k++) l[k] = Math.min(1, l[k] < 0 ? l[k] / (lo || -1) : l[k] / (hi || 1));
}
m.geometry.setAttribute("aLado", new THREE.BufferAttribute(l, 1));
}
matDente.onBeforeCompile = (sh) => {
sh.uniforms.uFecha = U_FECHA;
sh.vertexShader = "attribute float aCoroa;\nattribute float aLado;\nvarying float vCoroa;\nvarying float vLado;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vCoroa = aCoroa; vLado = aLado;");
sh.fragmentShader = "uniform float uFecha;\nvarying float vCoroa;\nvarying float vLado;\n" + sh.fragmentShader
.replace("#include <color_fragment>", "#include <color_fragment>\n" +
" float colo = 1.0 - smoothstep(0.0, 0.38, vCoroa), ponta = smoothstep(0.6, 0.97, vCoroa);\n" +
" diffuseColor.rgb *= mix(vec3(1.0), vec3(0.95, 0.88, 0.74), colo * 0.6);\n" +
" diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.85, 0.92), ponta * 0.5);\n" +
" diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 0.09, vCoroa));\n" +
" diffuseColor.rgb *= 1.0 + 0.007 * sin(vCoroa * 95.0) * (1.0 - ponta);\n" +
" diffuseColor.rgb *= 1.0 - vec3(0.42, 0.50, 0.56) * smoothstep(0.72, 1.0, vLado);\n" +
" diffuseColor.rgb *= 1.0 - vec3(0.24, 0.30, 0.33) * uCorK * (1.0 - smoothstep(0.12, 0.62, vCoroa));")
.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor *= mix(1.0, 0.75, smoothstep(0.6, 0.97, vCoroa));")
.replace("#include <dithering_fragment>", " gl_FragColor.rgb += vec3(0.05, 0.055, 0.06) * smoothstep(0.95, 1.0, vCoroa);\n gl_FragColor.rgb *= corredor() * (1.0 - 0.8 * uFecha);\n#include <dithering_fragment>");
comJanela(sh);
};
const matRebordo = new THREE.MeshPhysicalMaterial({ color: matGengiva.color.clone(), roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.4, sheen: 0.4, sheenColor: lin(1.0, 0.45, 0.42), sheenRoughness: 0.55 });
const matRebordoInf = matRebordo.clone();
const rebordos = {};
{
const esc = new THREE.Vector3(), M = new THREE.Matrix4(), p = new THREE.Vector3();
for (const [nome, m] of Object.entries(malhas)) {
if (!/^(Sup|Inf)_[DE]\d$/.test(nome) || !dados.corte || !dados.corte[nome] || !dados.mats.depois_neutro[nome]) continue;
esc.setFromMatrixScale(M.fromArray(dados.mats.depois_neutro[nome]));
const colo = dados.corte[nome] / esc.y, pos = m.geometry.attributes.position;
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (let k = 0; k < pos.count; k++) {
p.fromBufferAttribute(pos, k);
if (Math.abs(p.y - colo) > 0.0006) continue;
x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
}
if (!(x1 > x0)) continue;
const geo = new THREE.SphereGeometry(1, 20, 12);
geo.scale((x1 - x0) * 0.62, 0.0032, (z1 - z0) * 0.6);
geo.translate((x0 + x1) / 2, colo + 0.0026, (z0 + z1) / 2);
const r = new THREE.Mesh(geo, nome.startsWith("Inf") ? matRebordoInf : matRebordo);
r.name = "Rebordo_" + nome; r.visible = false;
(dentes[nome] || m).add(r);
rebordos[nome] = r;
}
}
const acessorios = { braquetes: [], fios: { antes: [], depois: [] } };
const canais = {}, lentes = [], imp = {};
modelo.traverse((o) => {
if (/^(Braquete|Tubo)_/.test(o.name)) {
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
const CANAL_DOR = "Sup_D1";
let canalDor = CANAL_DOR;
const TONS = [lin(0.905, 0.83, 0.67), lin(0.94, 0.93, 0.89), lin(1, 1, 1)], BRILHO_TOM = [0, 0, 0.09];
const COR_PROVA = lin(0.80, 0.82, 0.84);
const corLente = TONS[1].clone();
let brilhoLente = 0;
let tomAlvo = 1;
await cedeModulo();
function matcap(centro, borda) {
const cv = document.createElement("canvas"); cv.width = cv.height = 256;
const x = cv.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
g.addColorStop(0, centro); g.addColorStop(0.62, centro); g.addColorStop(1, borda);
x.fillStyle = g; x.fillRect(0, 0, 256, 256);
const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const raiox = (tex, op = 1) => new THREE.MeshMatcapMaterial({ matcap: tex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false,
stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
const RX = {
pele: raiox(matcap("#020202", "#262626"), 0.55),
dente: raiox(matcap("#4c4c4c", "#d8d8d8"), 0.72),
gengiva: raiox(matcap("#050505", "#161616"), 0.5),
osso: raiox(matcap("#3a3a3a", "#2a2a2a"), 0.85),
metal: raiox(matcap("#ffffff", "#ffffff")),
canal: raiox(matcap("#ff3b26", "#ff8d6a")),
canalOk: raiox(matcap("#ffffff", "#ffffff")),
plano: raiox(matcap("#1e7fd6", "#9fd6ff"), 0),
sobre: raiox(matcap("#3d6f99", "#e6f5ff"), 1),
marcado: raiox(matcap("#3a0d08", "#ff6a4d"), 0.85),
};
const RX_POLPA = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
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
const SIMPLES = CEL || NIVEL >= 1;
function texturaRuido(n, f, filtro) {
const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = Math.max(0, Math.min(255, Math.round(f(x, y) * 255))), k = (y * n + x) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; }
const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = filtro; t.minFilter = filtro === THREE.LinearFilter ? THREE.LinearMipmapLinearFilter : filtro; t.generateMipmaps = filtro === THREE.LinearFilter; t.needsUpdate = true; return { value: t };
}
const sorteio = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
const TEX_OSSO = SIMPLES && (() => {
const r = sorteio(7), a = Array.from({ length: 1024 }, r), b = Array.from({ length: 9216 }, r);
const vn = (g, c, u, v) => { const x = Math.floor(u), y = Math.floor(v); let p = u - x, q = v - y; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q); const G = (i, j) => g[((j + c) % c) * c + (i + c) % c]; return (G(x, y) * (1 - p) + G(x + 1, y) * p) * (1 - q) + (G(x, y + 1) * (1 - p) + G(x + 1, y + 1) * p) * q; };
return texturaRuido(256, (x, y) => { const t = Math.min(1, Math.abs(vn(a, 32, x / 8, y / 8) - 0.5) / 0.22); return 0.55 * (1 - t * t * (3 - 2 * t)) + 0.45 * vn(b, 96, x * 0.375, y * 0.375); }, THREE.LinearFilter);
})();
RX.osso.onBeforeCompile = (sh) => {
if (SIMPLES) {
Object.assign(sh.uniforms, { uFoco: FOCO, uFade: FADE, tOsso: TEX_OSSO });
sh.vertexShader = "varying float vProf;\nvarying vec2 vOsso;\n" + sh.vertexShader.replace("#include <project_vertex>",
"#include <project_vertex>\n vProf = -mvPosition.z; { vec3 q = (modelMatrix * vec4(transformed, 1.0)).xyz * 900.0; vOsso = (q.xy + q.z * vec2(0.37, 0.61)) / 32.0; }");
sh.fragmentShader = "uniform float uFoco;\nuniform float uFade;\nuniform sampler2D tOsso;\nvarying float vProf;\nvarying vec2 vOsso;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
"#include <dithering_fragment>\n gl_FragColor.rgb *= 0.8 + 0.4 * texture2D(tOsso, vOsso).r;\n gl_FragColor.a *= 1.0 - uFade * smoothstep(0.010, 0.040, vProf - uFoco);");
return;
}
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
if (nome.startsWith("Placa") || INTERIOR.has(nome)) continue;
rxDente[nome] = clonaRX(n, nome.startsWith("Gengiva") ? RX.gengiva : nome.startsWith("Osso") ? RX.osso : RX.dente, nome.startsWith("Osso") ? 4 : 5);
}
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
const w = THREE.MathUtils.smoothstep(p.y, colo + 0.001, colo + 0.0025);
p.addScaledVector(nv, d * w); out.set([p.x, p.y, p.z], k * 3);
}
c.setAttribute("position", new THREE.BufferAttribute(out, 3)); c.setAttribute("normal", nor); c.setIndex(g.index);
return c;
};
for (const [nome, m] of Object.entries(malhas)) {
if (!/^(Sup|Inf)_[DE]\d$/.test(nome) || !rxDente[nome] || !dados.corte || !dados.corte[nome] || !dados.mats.depois_neutro[nome]) continue;
esc.setFromMatrixScale(M.fromArray(dados.mats.depois_neutro[nome]));
const colo = dados.corte[nome] / esc.y;
if (!(CEL && FRACO)) {
const lig = new THREE.Mesh(casca(m.geometry, colo, 0.0002), RX_LIGA);
lig.layers.set(1); lig.renderOrder = 4.6; rxDente[nome].add(lig);
}
if (!CEL) {
const lam = new THREE.Mesh(casca(m.geometry, colo, 0.00036), RX.lamina);
lam.layers.set(1); lam.renderOrder = 4.3; rxDente[nome].add(lam);
}
}
}
await cedeModulo();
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
const local = p7.clone().add(p7.clone().sub(p6).multiplyScalar(0.92)).applyMatrix4(M7.clone().invert());
const g8 = m.geometry.clone();
{
const esc = new THREE.Vector3().setFromMatrixScale(M7), colo = (dados.corte && dados.corte[n7] ? dados.corte[n7] : 0.007) / esc.y;
const pos = g8.attributes.position, v = new THREE.Vector3(), cen = new THREE.Vector3(); let nc = 0;
for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k); if (v.y > colo + 0.002) { cen.add(v); nc++; } }
if (nc) cen.multiplyScalar(1 / nc);
let ponta = colo; for (let k = 0; k < pos.count; k++) ponta = Math.max(ponta, pos.getY(k));
for (let k = 0; k < pos.count; k++) {
v.fromBufferAttribute(pos, k);
const u = THREE.MathUtils.smoothstep(v.y, colo + 0.0015, colo + 0.009);
if (u <= 0) continue;
const u2 = THREE.MathUtils.smoothstep(v.y, colo + 0.3 * (ponta - colo), ponta - 0.0015);
v.x = cen.x + (v.x - cen.x) * (1 - 0.55 * u - 0.26 * u2); v.z = cen.z + (v.z - cen.z) * (1 - 0.45 * u - 0.34 * u2);
if (v.y > ponta - 0.0015) v.y -= (v.y - (ponta - 0.0015)) * 0.6 * u2;
v.y = colo + (v.y - colo) * 0.82;
pos.setXYZ(k, v.x, v.y, v.z);
}
g8.computeVertexNormals(); g8.computeBoundingBox();
}
const c = new THREE.Mesh(g8, matSiso);
c.scale.setScalar(0.9); c.position.copy(local);
const tras = local.clone().setY(0).normalize();
if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
const piv = m.geometry.boundingBox.getCenter(new THREE.Vector3()).multiplyScalar(0.9);
c.userData = { base: local.clone(), piv, eixo: new THREE.Vector3(0, 1, 0).cross(tras).normalize() };
c.visible = false; nd.add(c); clonaRX(c, RX.dente, 5);
sisos[s] = c;
}
await cedeModulo();
const NASCE = { 6: 0.12, 1: 0.24, 2: 0.38, 4: 0.55, 3: 0.66, 5: 0.76, 7: 0.92 };
const matLeite = matDente.clone(); matLeite.color.copy(lin(0.95, 0.94, 0.90)); matLeite.roughness = 0.3;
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
await cedeModulo();
const ATM_P = new THREE.Vector3(0, 1.535, 0.036), ATM_X = 0.048, ATM_ANG = 0.34;
const ATM_DESLIZA = new THREE.Vector3(0, -0.004, 0.009);
const H_ATM = new THREE.Matrix4(), _rATM = new THREE.Matrix4(), _tATM = new THREE.Matrix4();
function matrizATM(f, H) {
return H.makeTranslation(ATM_P.x + ATM_DESLIZA.x * f, ATM_P.y + ATM_DESLIZA.y * f, ATM_P.z + ATM_DESLIZA.z * f)
.multiply(_rATM.makeRotationX(ATM_ANG * f)).multiply(_tATM.makeTranslation(-ATM_P.x, -ATM_P.y, -ATM_P.z));
}
const INFERIOR = new Set(Object.keys(dentes).filter((n) => /(^|_)Inf(_|$)/.test(n) || n === "Lingua"));
const paiATM = dentes.Inf_D1 ? dentes.Inf_D1.parent : modelo;
{
modelo.updateMatrixWorld(true);
const paiInv = paiATM.matrixWorld.clone().invert();
const H1 = matrizATM(1, new THREE.Matrix4()), v = new THREE.Vector3(), w = new THREE.Vector3(), r = new THREE.Vector3();
const ss = THREE.MathUtils.smoothstep;
const curva = (v, xs, ys) => { if (v <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (v <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (v - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[ys.length - 1]; };
const afastaEm = (b, s) => {
const frente = ss(b.z * 1e3, 78, 92), zs = s.y * 1e3; if (frente <= 0 || zs < 1470 || zs > 1536) return 0;
const ax = Math.abs(s.x) * 1e3, c = Math.min(1, ax / 28), lado = 1 - c * c * (3 - 2 * c), meio = curva(ax, [0, 6, 12, 18, 24, 28], [1508, 1508.2, 1509, 1510.6, 1512.4, 1513.2]);
return 1e-3 * frente * lado * (zs > meio ? 2.6 * (1 - ss(zs, 1518, 1535)) : -2.9 * ss(zs, 1472, 1494));
};
for (const m of malhasPele) {
const g = m.geometry, pos = g.attributes.position; if (!g.morphAttributes.position) continue;
const M = paiInv.clone().multiply(m.matrixWorld), inv = M.clone().invert(), d = new Float32Array(pos.count * 3), fc = new Float32Array(pos.count * 3), so = g.morphAttributes.position[0];
const nor = g.attributes.normal, NM = new THREE.Matrix3().getNormalMatrix(M), nv = new THREE.Vector3();
for (let k = 0; k < pos.count; k++) {
v.fromBufferAttribute(pos, k); w.copy(v).applyMatrix4(M);
r.fromBufferAttribute(so, k); if (g.morphTargetsRelative) r.add(v); r.applyMatrix4(M); const df = afastaEm(w, r);
if (df) { r.copy(w); r.y += df; r.applyMatrix4(inv).sub(v); fc[k * 3] = r.x; fc[k * 3 + 1] = r.y; fc[k * 3 + 2] = r.z; }
const yl = 1.5065 + Math.max(0, 0.1 - w.z) * 0.45;
let lado = w.y < yl - 0.006 ? 1 : w.y > yl + 0.006 ? 0 : -1;
if (lado < 0) { nv.fromBufferAttribute(nor, k).applyMatrix3(NM).normalize(); lado = ss(nv.y, -0.2, 0.2) * (1 - ss(w.y, yl + 0.002, yl + 0.006)) + (1 - ss(w.y, yl - 0.006, yl - 0.002)) * (1 - ss(nv.y, -0.2, 0.2)); }
const peso = lado * ss(w.z, ATM_P.z - 0.012, ATM_P.z + 0.012) * ss(w.y, 1.405, 1.45);
if (peso <= 0) continue;
r.copy(w).applyMatrix4(H1).sub(w).multiplyScalar(peso).add(w).applyMatrix4(inv).sub(v);
d[k * 3] = r.x; d[k * 3 + 1] = r.y; d[k * 3 + 2] = r.z;
}
g.morphAttributes.position.push(new THREE.BufferAttribute(d, 3), new THREE.BufferAttribute(fc, 3));
if (g.morphAttributes.normal) for (let q = 0; q < 2; q++) g.morphAttributes.normal.push(new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
m.updateMorphTargets();
}
for (const [, c] of clonesPele) c.updateMorphTargets();
}
await cedeModulo();
const mandibula = new THREE.Group(); mandibula.matrixAutoUpdate = false; paiATM.add(mandibula);
const RX_DISCO = raiox(matcap("#5a1a10", "#ff8a6a"), 0.95), RX_RAMO = raiox(matcap("#3a3a3a", "#8a8a8a"), 0.7);
const pecaRX = (g, mat, ordem, pai) => { const m = new THREE.Mesh(g, mat); m.layers.set(1); m.renderOrder = ordem; pai.add(m); return m; };
function pecaDeContorno(pts, larg, s, x0, afina = 0, liso = false) {
if (liso) pts = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), true, "centripetal").getPoints(160).map((v) => [v.x, v.y]);
const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) sh.lineTo(p[0], p[1]);
const g = new THREE.ExtrudeGeometry(sh, { depth: larg, bevelEnabled: true, bevelThickness: 0.0011, bevelSize: 0.0011, bevelSegments: 3, curveSegments: 4 });
const a = g.attributes.position;
for (let k = 0; k < a.count; k++) { const u = a.getX(k), y = a.getY(k), e = a.getZ(k) - larg / 2; a.setXYZ(k, s * (x0 - Math.max(0, u - 0.035) * afina) + s * e, y, u); }
g.computeVertexNormals(); return g;
}
const RAMO = [[0.0335, 1.531], [0.031, 1.51], [0.0295, 1.49], [0.031, 1.474], [0.037, 1.4665], [0.055, 1.4648], [0.075, 1.4652], [0.09, 1.4665], [0.098, 1.4695], [0.1065, 1.478], [0.1045, 1.4885], [0.1075, 1.4975], [0.098, 1.4968], [0.082, 1.4962], [0.067, 1.4962], [0.0625, 1.505], [0.059, 1.5255], [0.0545, 1.5215], [0.049, 1.5175], [0.0415, 1.527]];
const FOSSA_C = [[0.0255, 1.5325], [0.029, 1.5385], [0.033, 1.5415], [0.037, 1.5422], [0.041, 1.5412], [0.045, 1.5388], [0.049, 1.5372], [0.053, 1.5376], [0.057, 1.5395], [0.061, 1.542]];
const FOSSA = FOSSA_C.concat(FOSSA_C.slice().reverse().map(([z, y]) => [z, y + 0.0016]));
const juntas = [];
for (const s of [1]) {
const ramo = pecaRX(pecaDeContorno(RAMO, 0.0032, s, 0.0465, 0.576, true), RX_RAMO, 4, mandibula);
const cond = pecaRX(new THREE.SphereGeometry(0.0045, 24, 16), RX.dente, 5, mandibula);
cond.position.set(s * ATM_X, ATM_P.y, ATM_P.z); cond.scale.set(1.9, 1, 1.15);
const fossa = pecaRX(pecaDeContorno(FOSSA, 0.016, s, ATM_X), RX.dente, 5, paiATM);
const disco = pecaRX(new THREE.SphereGeometry(1, 24, 12), RX_DISCO, 6, paiATM);
juntas.push({ s, ramo, cond, fossa, disco, assenta: 1, alvo: 1 });
}
let cicloATM = false, cliqueATM = 0;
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
m.computeBoundingBox(); const cx = (m.boundingBox.min.x + m.boundingBox.max.x) / 2, cz = (m.boundingBox.min.z + m.boundingBox.max.z) / 2;
for (let v = 0; v < n; v++) { P[v * 3] = cx + (P[v * 3] - cx) * ENCOLHE; P[v * 3 + 2] = cz + (P[v * 3 + 2] - cz) * ENCOLHE; }
p.needsUpdate = true; m.computeVertexNormals(); m.computeBoundingBox(); m.computeBoundingSphere(); return m;
}
const ENCOLHE = 1;
const cede = () => new Promise((r) => setTimeout(r, 0));
const alisa = (a) => { const o = malhas["Osso_" + a]; if (o && !o.userData.geoOriginal) { o.userData.geoOriginal = o.geometry; OSSO_LISO[a] = ossoLiso(o.geometry); } };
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
function mucosa(mat) {
const u = { uBorda: { value: 0 }, uDir: { value: 1 } };
mat.userData.u = u;
mat.onBeforeCompile = (sh) => {
Object.assign(sh.uniforms, u);
sh.vertexShader = "varying float vAltura;\n" + sh.vertexShader.replace("#include <project_vertex>",
"#include <project_vertex>\n vAltura = (modelMatrix * vec4(transformed, 1.0)).y;");
sh.fragmentShader = "uniform float uBorda;\nuniform float uDir;\nvarying float vAltura;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
"float dBorda = (vAltura - uBorda) * uDir;\n" +
" gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.92, 0.58, 0.64), smoothstep(0.006, 0.012, dBorda));\n" +
" gl_FragColor.a *= 1.0 - smoothstep(0.010, 0.017, dBorda);\n" +
" if (gl_FragColor.a < 0.01) discard;\n" +
"#include <dithering_fragment>");
comJanela(sh);
};
return mat;
}
const rxCanal = {};
for (const [nome, c] of Object.entries(canais)) rxCanal[nome] = clonaRX(c, RX_POLPA, 6);
const rxDor = clonaRX(canais[CANAL_DOR], RX.canal, 7), rxObtura = clonaRX(canais[CANAL_DOR], RX.canalOk, 8);
const corteCoroa = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
RX.restaura = raiox(matcap("#d6d6d6", "#ffffff"), 0);
RX.restaura.clippingPlanes = [corteCoroa];
const rxRestaura = new THREE.Mesh(malhas[CANAL_DOR].geometry, RX.restaura);
rxRestaura.layers.set(1); rxRestaura.renderOrder = 9; rxRestaura.visible = false; malhas[CANAL_DOR].add(rxRestaura);
function poeCanal(nome) {
if (!canais[nome] || nome === canalDor) return;
canalDor = nome;
for (const o of [rxDor, rxObtura]) { o.geometry = canais[nome].geometry; canais[nome].add(o); }
if (malhas[nome]) { rxRestaura.geometry = malhas[nome].geometry; malhas[nome].add(rxRestaura); }
}
const rxImp = {};
for (const [k, o] of Object.entries(imp)) rxImp[k] = clonaRX(o, k === "Coroa" ? RX.dente : RX.metal, 7);
let rxPlano = null;
if (imp.Pino) {
rxPlano = new THREE.Mesh(imp.Pino.geometry, RX.plano); rxPlano.layers.set(1); rxPlano.renderOrder = 9;
rxPlano.position.copy(imp.Pino.userData.base); rxPlano.quaternion.copy(imp.Pino.quaternion); rxPlano.scale.copy(imp.Pino.scale);
imp.Pino.parent.add(rxPlano); rxPlano.visible = false;
}
const PINOS_ARCO = { Sup: ["Sup_D2", "Sup_E2", "Sup_D5", "Sup_E5"], Inf: ["Inf_D2", "Inf_E2", "Inf_D5", "Inf_E5"] };
const pinosArco = { Sup: [], Inf: [] };
if (imp.Pino && imp.Pilar) for (const [arco, nomes] of Object.entries(PINOS_ARCO)) nomes.forEach((nome) => {
const nd = dentes[nome]; if (!nd) return;
const p = imp.Pino.clone(), pl = imp.Pilar.clone();
p.userData = { base: imp.Pino.userData.base.clone() }; pl.userData = { base: imp.Pilar.userData.base.clone() };
p.visible = pl.visible = false; nd.add(p, pl); pinosArco[arco].push([p, pl]);
});
const matProtese = matDente.clone(); matProtese.transparent = true;
const COR_ACRILICO = lin(0.74, 0.30, 0.36), COR_CERA = lin(0.82, 0.52, 0.50), COR_INFLAMADA = lin(0.64, 0.13, 0.12), COR_SAUDAVEL = lin(0.84, 0.47, 0.47), COR_CORAL = lin(0.87, 0.55, 0.52)    , corBase = new THREE.Color();
const noArco = (n, arco) => arco === "ambos" ? true : !!arco && n.startsWith(arco);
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
clonaRX(coroaDente, RX.dente, 7);
}
}
const PONTE_VAO = "Sup_D4", PONTE_PILARES = ["Sup_D3", "Sup_D5"];
const matPonte = matCoroa.clone(); matPonte.transparent = true;
const matPreparo = matDente.clone();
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
const grao = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
uniforms: { t: { value: 0 }, forca: { value: 0 }, tGrao: SIMPLES ? texturaRuido(128, (() => { const r = sorteio(11); return () => r() * 0.6 + r() * 0.4; })(), THREE.NearestFilter) : { value: null } },
vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
fragmentShader: SIMPLES ? "uniform float forca; uniform sampler2D tGrao; void main(){ gl_FragColor = vec4(texture2D(tGrao, gl_FragCoord.xy / 192.0).rgb, 1.0) * forca; }" : `uniform float t; uniform float forca;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
    void main(){ vec2 p = floor(gl_FragCoord.xy / 1.5); float n = h(p) * 0.6 + h(p * 0.5 + 3.1) * 0.4; gl_FragColor = vec4(vec3(n), 1.0) * forca; }`,
transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
grao.frustumCulled = false;
const cenaGrao = new THREE.Scene(); cenaGrao.add(grao);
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
blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
formaApaga.frustumCulled = formaBorda.frustumCulled = false; formaBorda.renderOrder = 1;
const cenaForma = new THREE.Scene(); cenaForma.add(formaApaga, formaBorda);
let formado = calmo ? 1 : 0;
const cenaMascara = new THREE.Scene();
const camMascara = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
const disco = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({
color: 0x121314, transparent: true, opacity: 0.94, depthTest: false, depthWrite: false, toneMapped: false,
stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
cenaMascara.add(disco);
const decomp = (arr) => { const m = new THREE.Matrix4().fromArray(arr), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return { p, q, s }; };
const POSES = {};
for (const k of Object.keys(dados.mats)) { POSES[k] = {}; for (const [n, a] of Object.entries(dados.mats[k])) POSES[k][n] = decomp(a); }
const CAM = { hero: { p: v3(dados.cam.hero.pos), a: v3(dados.cam.hero.alvo) }, perto: { p: v3(dados.cam.perto.pos), a: v3(dados.cam.perto.alvo) } };
CAM.hero.p.sub(CAM.hero.a).multiplyScalar(AFASTA).add(CAM.hero.a);
if (innerWidth > 760) {
CAM.hero.p.sub(CAM.hero.a).multiplyScalar(1.5).add(CAM.hero.a);
const sobeY = 1.566 - CAM.hero.a.y; CAM.hero.p.y += sobeY; CAM.hero.a.y += sobeY;
} else CAM.hero.p.sub(CAM.hero.a).multiplyScalar(1.17).add(CAM.hero.a);
const alvo = { sorriso: 0, perto: 0, alinhado: 1, amarelo: 0, raiox: 0, lente: 0, pino: 0, coroa: 0, placa: 0, facetas: 0, obtura: 0, dor: 0, frio: 0, bq: 0, fio: 0, tarde: 0, planoV: 0, prova: 0, restaura: 0, pinos: 0, protese: 0, base: 0, cera: 0, inflama: 0, vepele: 0, vest: 0, vao: 0, prepara: 0, ponte: 0, siso: 0, inclui: 0, extrai: 0, crianca: 0, idade: 0, atm: 0, abre: 0, preso: 0 };
const atual = { ...alvo };
let flags = { braquete: false, fio: false, falta: false, marcar: false, um: false, arcada: null };
let sobre = null;
const marcados = new Set();
function aplicaEstado() {
const st = window.__rosto; if (!st) return;
const { i, e } = st, N = 5, parada = i >= 1 && i < N;
alvo.sorriso = parada ? (e.labios === "contido" ? 0.35 : e.recua ? 0.72 : 1) : i === N && e.labios === "sorriso" ? 0.65 : 0;
alvo.perto = parada ? 1 : 0;
alvo.tarde = i === N ? 1 : 0;
alvo.alinhado = e.alinha != null ? e.alinha : e.torto ? 0 : 1;
alvo.amarelo = typeof e.amarelo === "number" ? Math.max(-0.4, Math.min(1, e.amarelo)) : e.amarelo ? 1 : 0;
alvo.prova = e.prova ? 1 : 0;
alvo.restaura = e.restaura ? 1 : 0;
if (e.tom != null) tomAlvo = e.tom;
alvo.raiox = parada && e.raiox ? 1 : 0;
alvo.lente = 0;
alvo.pino = e.implante ? 1 : 0;
alvo.coroa = e.coroa ? 1 : 0;
alvo.placa = e.placa ? 1 : 0;
alvo.facetas = e.facetas ? 1 : 0;
alvo.dor = i === 4 && !e.canal && !e.marcar ? (e.limpa ? 0.3 : 1) : 0;
alvo.obtura = i === 4 && e.canal ? 1 : 0;
alvo.frio = parada && i !== 3 && !e.recua ? 1 : 0;
flags = { braquete: !!e.braquete, fio: !!e.fio, falta: !!e.falta, marcar: !!e.marcar, um: e.marcar === 2, arcada: e.arcada || null };
alvo.pinos = e.pinos ? 1 : 0;
alvo.protese = e.protese ? 1 : 0;
alvo.base = e.base ? 1 : 0;
alvo.cera = e.cera ? 1 : 0;
alvo.vao = e.vao ? 1 : 0;
alvo.prepara = e.prepara ? 1 : 0;
alvo.ponte = e.ponte ? 1 : 0;
alvo.siso = e.siso ? 1 : 0;
alvo.inclui = e.incluso ? 1 : 0;
alvo.extrai = e.extrai ? 1 : 0;
alvo.crianca = e.crianca ? 1 : 0;
alvo.idade = typeof e.idade === "number" ? e.idade : 0;
alvo.atm = e.atm ? 1 : 0;
cicloATM = e.abre === "ciclo";
alvo.abre = typeof e.abre === "number" ? e.abre : e.abre && !cicloATM ? 1 : 0;
alvo.preso = e.preso ? 1 : 0;
alvo.vepele = e.vepele ? 1 : 0;
alvo.vest = e.vepele && !e.arcada ? 1 : 0;
alvo.inflama = typeof e.inflama === "number" ? e.inflama : e.inflama ? 1 : 0;
alvo.bq = e.braquete ? 1 : 0;
alvo.fio = e.fio ? 1 : 0;
alvo.planoV = e.plano ? 1 : 0;
if (!e.marcar) sobre = null;
}
document.addEventListener("rosto", aplicaEstado);
aplicaEstado();
const CENTRO = Object.fromEntries(Object.entries(dados.dente_centro || {}).map(([k, v]) => [k, v3(v)]));
const BOCA = CAM.perto.a.clone();
const GRAUS = Math.PI / 180;
const lerp = THREE.MathUtils.lerp, sobe = (t) => t * t * (3 - 2 * t);
function planoDaParada(i, e, q) {
const p = { x: BOCA.x, y: BOCA.y, z: BOCA.z, az: 10, el: 2, h: 0.085, mm: 85 };
if (e.marcar) {
Object.assign(p, { az: giroMarcar.az, el: 14 + giroMarcar.el, h: innerWidth < 761 ? 0.064 : 0.082, mm: 100 });
} else if (i === 1 && (e.arcada || e.vepele)) {
const baixo = e.arcada === "Inf", ambos = e.arcada === "ambos" || !e.arcada;
const raiz = e.pinos && !e.protese ? 1 : 0;
const dy = ambos ? 0 : (baixo ? -1 : 1) * (0.008 * raiz - 0.009 * (1 - raiz));
Object.assign(p, { y: BOCA.y + dy, az: e.protese ? 20 : 0, el: baixo ? 12 : 6, h: (0.088 + 0.014 * raiz) * (innerWidth < 761 && e.arcada ? 0.8 : 1), mm: 100 });
} else if (i === 1 && e.atm) {
if (e.raiox) Object.assign(p, { x: 0, y: 1.501, z: 0.07, az: 88, el: 1, h: innerWidth < 761 ? 0.1 : 0.118, mm: 200 });
else Object.assign(p, { y: BOCA.y - 0.002, az: 18, el: 4, h: 0.062, mm: 100 });
} else if (i === 1 && e.crianca) {
const d = CENTRO.Inf_D5 || BOCA, lado = d.x < 0 ? -1 : 1;
if (e.raiox) Object.assign(p, { x: d.x, y: d.y + 0.009, z: d.z, az: lado * 72, el: 2, h: 0.085, mm: 100 });
else Object.assign(p, { az: 8, el: 3, h: 0.06, mm: 100 });
} else if (i === 1 && e.siso) {
const d = CENTRO.Inf_D7 || BOCA, lado = d.x < 0 ? -1 : 1;
Object.assign(p, { x: d.x, y: d.y + 0.006, z: d.z - (innerWidth < 761 ? -0.006 : 0.004), az: lado * 78, el: 2, h: 0.062, mm: 100 });
} else if (i === 1 && e.vao) {
const d = CENTRO[PONTE_VAO] || BOCA, lado = d.x < 0 ? -1 : 1;
Object.assign(p, { x: d.x, y: d.y - 0.002, z: d.z, az: lado * 22, el: -2, h: 0.054, mm: 100 });
} else if (i === 1) {
const d = CENTRO[alvoImp] || BOCA, lado = d.x < 0 ? -1 : 1, baixo = alvoImp.startsWith("Inf");
const pino = e.implante && !e.coroa ? 1 : 0;
const num = +alvoImp.slice(-1), tras = THREE.MathUtils.clamp((num - 2) / 5, 0, 1);
const giro = num === 1 ? 0.35 : 1 - 0.55 * tras;
const az = lado * (32 + 30 * pino) * giro;
if (!baixo) Object.assign(p, { x: d.x, y: d.y + 0.006 * pino, z: d.z, az, el: 4, h: 0.058 + 0.012 * pino, mm: 100 });
else Object.assign(p, { x: d.x, y: d.y - 0.004 - 0.006 * pino, z: d.z, az, el: 10, h: 0.058 + 0.012 * pino, mm: 100 });
if (e.coroa) Object.assign(p, { az: lado * 38 * giro, y: d.y + (baixo ? 0.002 : -0.003), h: 0.05 });
if (innerWidth < 761 && pino) p.z -= 0.013 * (1 - tras);
} else if (i === 2) {
Object.assign(p, { az: lerp(-20, 20, sobe(q)), el: 1, h: 0.066, mm: 100 });
} else if (i === 3) {
Object.assign(p, { az: lerp(32, 4, sobe(THREE.MathUtils.clamp((q - 0.35) / 0.6, 0, 1))), el: 3, h: 0.05, mm: 120 });
} else if (i === 4) {
const d = CENTRO[canalDor] || BOCA, lado = d.x < 0 ? -1 : 1, num = +canalDor.slice(-1);
const tras = THREE.MathUtils.clamp((num - 2) / 5, 0, 1);
Object.assign(p, { x: d.x, y: d.y + 0.001, z: d.z, az: lado * (14 + 46 * tras), el: canalDor.startsWith("Inf") ? 6 : 0, h: lerp(0.04, 0.034, sobe(q)), mm: 120 });
}
if (i === 5) {
Object.assign(p, { az: 18, el: 3, h: 0.07, mm: 120 });
}
if (e.recua) {
Object.assign(p, { x: BOCA.x, y: BOCA.y + 0.016, z: BOCA.z, az: 22, el: 3, h: 0.115, mm: 85 });
}
p.h *= cam.aspect < 0.9 ? 1.3 : 1 + 0.3 * THREE.MathUtils.clamp((1.3 - cam.aspect) / 0.4, 0, 1);
return p;
}
const DENTES = NOMES.filter((n) => /^(Sup|Inf)_[DE]\d$/.test(n) && malhas[n]);
const malhaParaNome = new Map(DENTES.map((n) => [malhas[n], n]));
const raio = new THREE.Raycaster(), ptr = new THREE.Vector2();
function denteEm(ev) {
const r = corpo.getBoundingClientRect();
ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
raio.setFromCamera(ptr, cam);
const hit = raio.intersectObjects([...malhaParaNome.keys()], false)[0];
if (hit) return malhaParaNome.get(hit.object);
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
const d = Math.hypot(px - (x0 + x1) / 2, (py - (y0 + y1) / 2) * 0.5);
if (d < dMin) { dMin = d; melhor = n; }
}
return melhor;
}
const tmpCentro = new THREE.Vector3();
const margemPronta = {};
let margemPendente = false;
function calculaMargem(a) {
margemPronta[a] = true;
const g = malhas["Gengiva_" + a]; if (!g || !g.geometry.attributes.aMargem) return;
modelo.updateMatrixWorld(true);
const caixa = new THREE.Box3().setFromObject(g), sup = a === "Sup", pts = [];
for (const n of DENTES) {
if (!n.startsWith(a)) continue;
const m = malhas[n], pos = m.geometry.attributes.position, ac = m.geometry.attributes.aCoroa, passo = Math.max(1, Math.floor(pos.count / 400));
for (let k = 0; k < pos.count; k += passo) {
const c = ac ? ac.getX(k) : 0;
if (ac ? c > 0 && c < 0.45 : false) pts.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld));
else if (!ac) { const p = new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld); if (sup ? p.y < caixa.min.y + 0.004 : p.y > caixa.max.y - 0.004) pts.push(p); }
}
}
if (!pts.length) return;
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
attr.setX(k, d2 === Infinity ? 0 : 1 - THREE.MathUtils.smoothstep(Math.sqrt(d2), 0.0008, 0.0036));
borda.setX(k, d2 === Infinity ? 0 : 1 - THREE.MathUtils.smoothstep(Math.sqrt(d2), 0.0004, 0.0011));
}
attr.needsUpdate = true; borda.needsUpdate = true;
const u = GENGIVA["Gengiva_" + a].userData.incha;
u.uEsc.value = g.matrixWorld.getMaxScaleOnAxis();
u.uCoroa.value.set(0, sup ? -1 : 1, 0).transformDirection(new THREE.Matrix4().copy(g.matrixWorld).invert());
}
function avisaDentes() { document.dispatchEvent(new CustomEvent("dentes", { detail: [...marcados] })); }
const podeMarcar = () => flags.marcar && alvo.atm < 0.5 && atual.atm < 0.5;
function trocaDente(n) {
if (!n || !podeMarcar()) return;
if (flags.um) {
const tinha = marcados.has(n); marcados.clear(); if (!tinha) marcados.add(n);
poeCanal(marcados.size ? n : CANAL_DOR);
} else {
marcados.has(n) ? marcados.delete(n) : marcados.add(n);
poeImplante(marcados.size ? [...marcados][0] : "Sup_D2");
}
avisaDentes();
}
corpo.addEventListener("pointermove", (ev) => {
if (!podeMarcar()) return;
const n = denteEm(ev);
if (n !== sobre) { sobre = n; corpo.style.cursor = n ? "pointer" : ""; document.dispatchEvent(new CustomEvent("dente-sobre", { detail: n })); }
});
corpo.addEventListener("pointerleave", () => { if (sobre) { sobre = null; document.dispatchEvent(new CustomEvent("dente-sobre", { detail: null })); } });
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
if (!arrastou && Math.hypot(dx, dy) < 8) return;
if (!arrastou) { arrastou = true; corpo.classList.add("girando"); document.body.classList.add("girou"); }
giroMarcar.az = THREE.MathUtils.clamp(arrasto.az - dx * 0.32, -75, 75);
giroMarcar.el = THREE.MathUtils.clamp(arrasto.el + dy * 0.22, -12, 36);
}, { passive: true });
const soltaArrasto = () => { arrasto = null; corpo.classList.remove("girando"); };
addEventListener("pointerup", soltaArrasto); addEventListener("pointercancel", soltaArrasto);
corpo.addEventListener("click", (ev) => {
if (arrastou) { arrastou = false; return; }
if (podeMarcar()) trocaDente(denteEm(ev));
});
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
let mx = 0, my = 0, rx = 0, ry = 0;
addEventListener("pointermove", (ev) => { mx = (ev.clientX / innerWidth) * 2 - 1; my = (ev.clientY / innerHeight) * 2 - 1; }, { passive: true });
const textoPalco = fixo.querySelector(".texto-palco"), barraTopo = document.querySelector(".barra");
const emFundo = () => innerWidth <= 760 && !!textoPalco && getComputedStyle(textoPalco).position === "absolute";
let tamAnt = "", noFundo = false;
const quadroAlvo = { livre: 0, topo: 0, w: 1, h: 1 }, quadroAtual = { livre: 0, topo: 0, w: 1, h: 1 };
function aplicaQuadro() {
const { livre, topo, w, h } = quadroAtual, centro = topo + livre / 2;
cam.aspect = w / livre;
cam.setViewOffset(w, livre, 0, -(centro - livre / 2), w, h);
}
function andaQuadro(k) {
if (!quadroAtual.livre || !noFundo) return false;
const d = quadroAlvo.livre - quadroAtual.livre, dt = quadroAlvo.topo - quadroAtual.topo;
if (Math.abs(d) < 0.5 && Math.abs(dt) < 0.5) {
if (d || dt) { quadroAtual.livre = quadroAlvo.livre; quadroAtual.topo = quadroAlvo.topo; aplicaQuadro(); cam.updateProjectionMatrix(); }
return false;
}
quadroAtual.livre += d * k; quadroAtual.topo += dt * k; aplicaQuadro(); cam.updateProjectionMatrix(); return true;
}
let fRes = 1, fMov = 1;
function poeRes(f) {
if (f === fRes) return;
fRes = f;
const W = canvas.width, H = canvas.height, pr = renderer.getPixelRatio(), w = Math.round(W * f), h = Math.round(H * f), sx = W / w, sy = H / h;
renderer.setViewport(0, 0, w / pr, h / pr);
canvas.style.transform = f === 1 ? "" : `translate(${50 * (sx - 1)}%, ${-50 * (sy - 1)}%) scale(${sx}, ${sy})`;
}
let ultRolagem = -1e4;
addEventListener("scroll", () => { ultRolagem = performance.now(); }, { passive: true });
const gl2 = renderer.getContext(), cercas = [], FILA = 5, CADENCIA = 30;
function ajusta() {
const r = corpo.getBoundingClientRect();
const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
const pr = razao(w, h), chave = w + "x" + h + "@" + pr.toFixed(2);
if (chave !== tamAnt) { tamAnt = chave; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); fRes = 1; canvas.style.transform = ""; }
noFundo = emFundo();
if (noFundo) {
const topo = Math.max(56, barraTopo ? barraTopo.getBoundingClientRect().bottom - r.top : 64);
const ativo = textoPalco.querySelector(".bloco.on") || textoPalco;
const baseTexto = textoPalco.getBoundingClientRect().bottom - (ativo === textoPalco ? 0 : ativo.offsetHeight) - r.top, deitado = innerWidth > innerHeight;
fixo.style.setProperty("--texto-h", Math.round(h - baseTexto) + "px");
const livreMax = deitado ? Math.max(80, Math.min(h, innerHeight) - topo - 10) : Math.max(h * 0.3, baseTexto - topo - 6),
livre = Math.min(livreMax, w * (ativo.matches(".fim, .palco:not(.trat-palco) .hero") ? 1.1 : 1.05));
quadroAlvo.livre = livre; quadroAlvo.topo = topo + (livreMax - livre) * 0.45; quadroAlvo.w = w; quadroAlvo.h = h;
if (!quadroAtual.livre || quadroAtual.w !== w || quadroAtual.h !== h) Object.assign(quadroAtual, quadroAlvo);
aplicaQuadro();
} else {
quadroAtual.livre = 0;
cam.clearViewOffset();
cam.aspect = w / h;
}
cam.updateProjectionMatrix();
camMascara.left = -w / 2; camMascara.right = w / 2; camMascara.top = h / 2; camMascara.bottom = -h / 2; camMascara.updateProjectionMatrix();
mudou++;
}
new ResizeObserver(ajusta).observe(corpo);
if (textoPalco) new ResizeObserver(() => { if (emFundo()) ajusta(); }).observe(textoPalco);
if (textoPalco) new MutationObserver(() => { if (emFundo()) ajusta(); }).observe(textoPalco, { subtree: true, attributes: true, attributeFilter: ["class"] });
ajusta();
let visivel = true;
new IntersectionObserver(([en]) => { visivel = en.isIntersecting; }).observe(corpo);
let tAnt = performance.now(), tempo = 0;
const relogio = { update(t) { this.d = Math.max(0, (t - tAnt) / 1000); tAnt = t; tempo += this.d; }, getDelta() { return this.d || 0; }, getElapsed() { return tempo; } };
const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();
const pA = new THREE.Vector3(), pB = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
let raioLente = 0;
const caixaFio = new THREE.Box3(), clique = { placa: 0, coroa: 0, protese: 0 };
fixo.classList.add("vivo"); fixo.classList.remove("carregando");
setTimeout(() => linha.remove(), 1500);
const ritmo = { soma: 0, n: 0, ult: 0, limite: LEVE ? 30 : 0, folga: 0 };
const PULSA = !(CEL && FRACO);
let qGuardado = 0, qParada = -1;
const qCamera = () => {
const q = window.__rostoQ || 0, st = window.__rosto;
if (!(CEL && FRACO) || !st) return q;
if (st.i !== qParada) { qParada = st.i; qGuardado = st.i === 0 || st.i === 5 ? Math.round(q * 2) / 2 : 0.5; }
else if (st.i === 5) qGuardado = q > 0.2 ? 1 : 0;
return qGuardado;
};
const V_PLANO = { x: 0.004, y: 0.004, z: 0.004, az: 5, el: 3, h: 0.006, mm: 10 };
const anda = (de, ate, k, vMin, dt) => { const d = ate - de; if (!CEL) return de + d * k; const passo = Math.abs(d) * k + vMin * dt; return passo >= Math.abs(d) ? ate : de + Math.sign(d) * passo; };
let fadeAnt = -1; const FADE_PARADO = () => { const v = FADE.value + brilhoLente + corLente.r + corLente.g + corLente.b, ok = Math.abs(v - fadeAnt) < 1e-4; fadeAnt = v; return ok; };
let descanso = null;
const retrato = () => [window.__rosto, qCamera(), mudou, tomAlvo, canalDor, alvoImp, sobre, marcados.size, flags];
let assinAnt = [], desenhou = false, ultDesenho = 0;
const AQUECE = comTela && !calmo ? [0, 0.5, 1] : [];
let avisouPronto = false;
const avisaPronto = () => { if (avisouPronto) return; avisouPronto = true; avisa(1); document.dispatchEvent(new Event("rosto-pronto")); };
let aquece = comTela ? -1 : AQUECE.length;
if (comTela) compilado.then(() => { avisa(0.88); aquece = -2; });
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
const gasto = performance.now() - t0;
porQuadro = gasto < 6 ? Math.min(16, porQuadro + 2) : Math.max(1, porQuadro - 2);
avisa(0.88 + 0.07 * (1 - filaSobe.length / totalSobe));
if (!filaSobe.length) { grupoSobe.clear(); cena.remove(grupoSobe); aquece = 0; }
}
function aquecimento() {
if (aquece < AQUECE.length && !pulaAquece) {
const v = AQUECE[aquece];
if (aquece > 0 && !(CEL && FRACO)) avisaPronto();
for (const c of Object.keys(atual)) atual[c] = v;
flags = { braquete: v > 0, fio: v > 0, falta: v > 0, marcar: v > 0, um: false, arcada: null };
if (!avisouPronto) avisa(0.96);
return;
}
flags = { braquete: false, fio: false, falta: false, marcar: false, um: false, arcada: null };
aplicaEstado();
Object.assign(atual, alvo);
aquece = Infinity;
margemPendente = true;
avisaPronto();
}
if (!comTela) { aquece = Infinity; setTimeout(() => document.dispatchEvent(new Event("rosto-pronto")), 0); }
function ordena(g, usa) {
const ix = g.index; if (!ix || g.userData.frente) return;
const a = ix.array, n = a.length, dentro = [], fora = [];
for (let k = 0; k < n; k += 3) (usa(a[k]) || usa(a[k + 1]) || usa(a[k + 2]) ? dentro : fora).push(a[k], a[k + 1], a[k + 2]);
g.setIndex(new THREE.BufferAttribute(new a.constructor(dentro.concat(fora)), 1));
g.userData.frente = dentro.length;
}
const COROAS = [];
for (const [nome, m] of Object.entries(malhas)) {
if (!/^(Sup|Inf)_[DE]\d$/.test(nome) || !dados.corte || !dados.corte[nome] || !dados.mats.depois_neutro[nome]) continue;
const pos = m.geometry.attributes.position, lim = dados.corte[nome] / new THREE.Vector3().setFromMatrixScale(new THREE.Matrix4().fromArray(dados.mats.depois_neutro[nome])).y + 0.003;
ordena(m.geometry, (k) => pos.getY(k) < lim); if (m.geometry.userData.frente) COROAS.push(m.geometry);
}
const FRENTES = [];
{
modelo.updateMatrixWorld(true);
const inv = new THREE.Matrix4().copy(modelo.matrixWorld).invert(), p = new THREE.Vector3();
for (const m of malhasPele) {
const pos = m.geometry.attributes.position, M = inv.clone().multiply(m.matrixWorld);
if (pos.count < 5000) continue;
ordena(m.geometry, (k) => p.fromBufferAttribute(pos, k).applyMatrix4(M).z > -0.01); if (m.geometry.userData.frente) FRENTES.push(m.geometry);
}
}
let OCULTAVEIS = null;
function preparaCena() {
if (!OCULTAVEIS) { OCULTAVEIS = []; cena.traverse((o) => { if (o.isMesh && (o.layers.mask & 1) && o !== disco) OCULTAVEIS.push(o); }); }
for (const o of OCULTAVEIS) if (o.material === matSome) o.layers.disable(0); else o.layers.enable(0);
const soCoroa = atual.vepele < 0.001 && atual.vest < 0.001 && atual.siso < 0.01 && atual.crianca < 0.01 && atual.abre < 0.001 && atual.vao < 0.01 && !flags.falta && !flags.arcada;
if (soCoroa) for (const g of COROAS) g.setDrawRange(0, g.userData.frente);
const lado = Math.abs(Math.atan2(cam.position.x - tmpP.x, cam.position.z - tmpP.z));
if (lado < 0.7 && atual.vepele < 0.001) for (const g of FRENTES) g.setDrawRange(0, g.userData.frente);
}
function inteira() { for (const g of COROAS) g.setDrawRange(0, Infinity); for (const g of FRENTES) g.setDrawRange(0, Infinity); }
document.addEventListener("rosto-pronto", () => setTimeout(() => {
if (!renderer.compileAsync) return;
renderer.compileAsync(cenaMascara, camMascara).then(() => renderer.compileAsync(cenaGrao, camMascara)).catch(() => {});
}, 300), { once: true });
function quadro(t) {
requestAnimationFrame(quadro);
if (ritmo.limite && t - ritmo.ult < ritmo.limite) return;
if (aquece === -1) return;
if (aquece === -2) { sobePedaco(); return; }
if (aqueceFase === 1) { compilaPedaco(); return; }
if (aqueceFase === 3) return;
while (cercas.length && gl2.getSyncParameter(cercas[0], gl2.SYNC_STATUS) === gl2.SIGNALED) gl2.deleteSync(cercas.shift());
if (LENTO && aquece === Infinity && t - ultDesenho < (cercas.length >= FILA ? 100 : CADENCIA)) return;
if (visivel && ritmo.ult && desenhou && aquece === Infinity && !segura && document.visibilityState === "visible") {
const gasto = t - ritmo.ult;
if (gasto < 500) { ritmo.soma += gasto; ritmo.q = (ritmo.q || 0) + gasto * gasto; ritmo.n++; }
if (LENTO) {
if (ritmo.n >= 15) { if (ritmo.soma / ritmo.n > 42) { if (fMov > 0.75) fMov -= 0.125; else desceNivel(); } ritmo.soma = 0; ritmo.n = 0; }
} else if (ritmo.n >= 30 && CEL) {
const media = ritmo.soma / ritmo.n, desvio = Math.sqrt(Math.max(0, ritmo.q / ritmo.n - media * media));
ritmo.q = 0;
const tetoDoSistema = media > 30 && media < 37 && desvio < 3;
if (tetoDoSistema) { ritmo.soma = 0; ritmo.n = 0; }
else if (media > 22 && escala > ESCALA_MIN + 0.01) { escala = ESCALA_MIN; ajusta(); ritmo.folga = 0; }
else if (media > 24 && !ritmo.limite) { ritmo.limite = 30; desceNivel(); }
ritmo.soma = 0; ritmo.n = 0;
} else if (ritmo.n >= 30) {
const media = ritmo.soma / ritmo.n;
if (media > (ritmo.limite ? 45 : 40)) {
if (escala <= ESCALA_MIN + 0.01) desceNivel();
if (CEL && !ritmo.limite) ritmo.limite = 30;
else if (escala > ESCALA_MIN + 0.01) { escala = Math.max(ESCALA_MIN, escala * 0.85); ajusta(); }
ritmo.folga = 0;
} else if (media < (ritmo.limite ? 36 : 20) && escala < 1 && ++ritmo.folga >= 3) { escala = Math.min(1, escala / 0.85); ajusta(); ritmo.folga = 0; }
ritmo.soma = 0; ritmo.n = 0;
}
}
ritmo.ult = t;
relogio.update(t);
if (!visivel && aquece === Infinity) { ritmo.ult = 0; return; }
const dt = Math.min(0.05, relogio.getDelta());
if (descanso && aquece === Infinity && !segura && t - ultDesenho < 6000) {
const r = retrato(); let igual = true;
for (let j = 0; igual && j < r.length; j++) if (r[j] !== descanso[j]) igual = false;
if (igual) for (const c in alvo) if (atual[c] !== alvo[c]) { igual = false; break; }
if (igual) { desenhou = false; return; }
}
descanso = null;
const k = calmo ? 1 : 1 - Math.exp(-dt * (CEL && FRACO ? 6 : 4.5) * (window.__lento ?? 1));
if (cicloATM) alvo.abre = 0.5 - 0.5 * Math.cos((t / 1000) * Math.PI * 2 / 3.6);
for (const c of Object.keys(alvo)) atual[c] = anda(atual[c], alvo[c], k, 0.12, dt);
const aquecendo = aquece < Infinity;
if (aquecendo) aquecimento();
if (aquece === Infinity && segura) { assinAnt = []; return; }
U_SORRI.value = atual.sorriso;
const afasta = atual.sorriso * Math.min(1, 0.55 * atual.perto + 0.45 * Math.min(1, Math.max(atual.vao, atual.ponte))) * (1 - Math.min(1, atual.abre));
for (const m of malhasPele) if (m.morphTargetInfluences) { m.morphTargetInfluences[0] = atual.sorriso; if (m.morphTargetInfluences.length > 1) { m.morphTargetInfluences[1] = atual.abre; m.morphTargetInfluences[2] = afasta; } }
for (const l of PELOS) if (l.morphTargetInfluences) l.morphTargetInfluences[0] = atual.sorriso;
for (const [m, c] of clonesPele) if (c.morphTargetInfluences) { c.morphTargetInfluences[0] = atual.sorriso; if (c.morphTargetInfluences.length > 1) { c.morphTargetInfluences[1] = atual.abre; c.morphTargetInfluences[2] = afasta; } }
const abreATM = atual.abre > 0.0005; if (abreATM) matrizATM(atual.abre, H_ATM);
const s = atual.sorriso, a = atual.alinhado;
for (const [nome, n] of Object.entries(dentes)) {
const an = POSES.antes_neutro[nome], as = POSES.antes_sorriso[nome], dn = POSES.depois_neutro[nome], ds = POSES.depois_sorriso[nome];
pA.lerpVectors(an.p, as.p, s); pB.lerpVectors(dn.p, ds.p, s); tmpP.lerpVectors(pA, pB, a);
qA.slerpQuaternions(an.q, as.q, s); qB.slerpQuaternions(dn.q, ds.q, s); tmpQ.slerpQuaternions(qA, qB, a);
tmpS.lerpVectors(an.s, dn.s, a);
if (nome.startsWith("Placa")) tmpP.y += (nome.startsWith("Placa_Sup") ? -1 : 1) * 0.007 * (1 - atual.placa) ** 2;
n.matrix.compose(tmpP, tmpQ, tmpS).multiply(n.userData.Q);
if (abreATM && INFERIOR.has(nome)) n.matrix.premultiply(H_ATM);
n.matrixWorldNeedsUpdate = true;
}
for (const a2 of ["Sup", "Inf"]) for (const m of [malhas["Gengiva_" + a2], rxDente["Gengiva_" + a2]]) if (m && m.morphTargetInfluences) {
m.morphTargetInfluences[0] = 1 - a;
if (m.morphTargetInfluences.length > 1) m.morphTargetInfluences[1] = atual.inflama;
}
matDente.color.copy(DENTE_BRANCO).lerp(DENTE_AMARELO, atual.amarelo);
matDente.roughness = 0.22 + 0.2 * Math.max(0, atual.amarelo);
matDente.emissive.setScalar(0);
matDente.color.lerp(DENTE_MARFIM, 0.45 * atual.vest);
matDente.emissive.lerp(DENTE_MARFIM_E, atual.vest);
matDente.clearcoat = 0.4 - 0.15 * atual.vest;
if (atual.facetas > 0.01) matDente.color.lerp(corLente, 0.7 * atual.facetas * (1 - atual.prova));
for (const o of acessorios.braquetes) {
const f = THREE.MathUtils.clamp(atual.bq * 1.9 - o.userData.atraso, 0, 1);
o.visible = f > 0.01;
if (!o.userData.base) continue;
const pousa = f < 1 ? 1 - Math.pow(1 - f, 3) : 1;
o.position.copy(o.userData.base); o.position.z += 0.003 * (1 - pousa) - 0.00012 * Math.sin(f * Math.PI);
o.scale.copy(o.userData.baseS).multiplyScalar(0.6 + 0.4 * pousa);
}
const fioVisto = flags.fio || atual.fio > 0.02;
acessorios.fios.antes.forEach((o) => (o.visible = fioVisto && a < 0.5));
acessorios.fios.depois.forEach((o) => (o.visible = fioVisto && a >= 0.5));
if (fioVisto) {
caixaFio.makeEmpty();
for (const o of [...acessorios.fios.antes, ...acessorios.fios.depois]) if (o.visible) caixaFio.expandByObject(o);
const u = sobe(THREE.MathUtils.clamp((atual.fio - 0.62) / 0.36, 0, 1));
corteFio.constant = lerp(caixaFio.min.x - 0.001, caixaFio.max.x + 0.001, u);
}
const vePlaca = atual.placa > 0.01;
const wPlaca = sobe(THREE.MathUtils.clamp((a - 0.35) / 0.3, 0, 1));
const opPlaca = 0.34 * Math.min(1, atual.placa * 1.5);
matPlaca.opacity = opPlaca * (1 - wPlaca); matPlacaB.opacity = opPlaca * wPlaca;
for (const [nome, p] of Object.entries(placas)) p.visible = vePlaca && (nome.endsWith("antes") ? wPlaca < 0.99 : wPlaca > 0.01);
if (atual.atm > 0.5) for (const [nome, p] of Object.entries(placas)) if (nome.startsWith("Placa_Inf")) p.visible = false;
if (atual.placa > 0.95 && !clique.placa) clique.placa = tempo; else if (atual.placa < 0.5) clique.placa = 0;
if (atual.coroa > 0.8 && !clique.coroa) clique.coroa = tempo; else if (atual.coroa < 0.5) clique.coroa = 0;
const brilho = (t0) => (t0 ? Math.exp(-(tempo - t0) * 4) : 0);
rimPlaca.value = 0.35 + 1.4 * brilho(clique.placa);
matCoroa.emissive.setScalar(0.35 * brilho(clique.coroa));
const fp = atual.pino, fc = atual.coroa, sumiu = flags.falta && fc < 0.97;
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
if (!sumiu) imp.Pino.visible = false;
imp.Coroa.visible = fc > 0.01 && sumiu && !coroaDente;
imp.Coroa.position.copy(imp.Coroa.userData.base); imp.Coroa.position.y += -0.009 * (1 - fc) ** 2;
if (coroaDente) {
coroaDente.visible = fc > 0.01 && sumiu;
matCoroaDente.opacity = Math.min(1, fc * 1.3);
matCoroaDente.emissive.copy(matCoroa.emissive);
matCoroaDente.color.copy(matDente.color);
}
}
{
const arco = flags.arcada, fpi = atual.pinos, fpr = atual.protese, semArco = !!arco && fpr < 0.97;
if (fpr > 0.8 && !clique.protese) clique.protese = tempo; else if (fpr < 0.5) clique.protese = 0;
for (const [a, lista] of Object.entries(pinosArco)) lista.forEach(([p, pl], j) => {
const u = noArco(a, arco) ? THREE.MathUtils.clamp(fpi * 1.7 - j * 0.22, 0, 1) : 0;
p.visible = u > 0.01;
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
if (rxDente[n]) rxDente[n].visible = false;
if (rxCanal[n]) rxCanal[n].visible = false;
}
matProtese.color.copy(matDente.color);
matProtese.opacity = Math.min(1, fpr * 1.3);
matProtese.emissive.setScalar(0.35 * brilho(clique.protese));
}
{
const ve = atual.atm > 0.5, f = atual.abre;
mandibula.visible = ve; mandibula.matrix.copy(abreATM ? H_ATM : mandibula.matrix.identity()); mandibula.matrixWorldNeedsUpdate = true;
const br = cliqueATM ? Math.exp(-(tempo - cliqueATM) * 5) : 0;
for (const j of juntas) {
j.fossa.visible = j.disco.visible = ve;
if (!ve) continue;
if (atual.preso < 0.5) j.alvo = 1; else if (f > 0.45) j.alvo = 1; else if (f < 0.18) j.alvo = 0;
const antes = j.assenta;
j.assenta += (j.alvo - j.assenta) * Math.min(1, dt * 22);
if (j.s === 1 && atual.preso > 0.5 && (antes - 0.5) * (j.assenta - 0.5) < 0) { cliqueATM = tempo; document.dispatchEvent(new Event("estalo")); }
const a = j.assenta;
j.disco.position.set(j.s * ATM_X, ATM_P.y + ATM_DESLIZA.y * f + lerp(0.0029, 0.0053, a), ATM_P.z + ATM_DESLIZA.z * f + lerp(0.0064, 0.0004, a));
j.disco.rotation.x = lerp(0.55, 0.22 * f, a);
const inc = 1 + 0.4 * br;
j.disco.scale.set(0.0082 * inc, 0.0009 * inc, 0.0058 * inc);
}
RX_DISCO.opacity = 0.8 + 0.2 * br;
}
{
const fc = atual.crianca, t = atual.idade, ligado = fc > 0.5;
const so1lado = ligado && atual.raiox > 0.3;
for (const d of infancia) {
const longe = so1lado && d.n.includes("_E");
const u = THREE.MathUtils.clamp((t - NASCE[d.num] + 0.2) / 0.2, 0, 1);
if (ligado) { malhas[d.n].material = matSome; if (rxDente[d.n]) rxDente[d.n].visible = false; }
d.germe.visible = ligado && u < 0.999 && !longe;
d.germe.material = u > 0.55 ? matDente : matSome;
d.germe.position.set(0, 0.013 * (1 - sobe(u)), 0);
if (ligado && u >= 0.999) malhas[d.n].material = matDente;
if (rxDente[d.n] && ligado && u >= 0.999 && !longe) rxDente[d.n].visible = true;
if (d.leite) {
const cai = THREE.MathUtils.clamp((u - 0.25) / 0.3, 0, 1);
d.leite.visible = ligado && cai < 0.98 && !longe;
d.leite.position.copy(d.leite.userData.base); d.leite.position.y -= 0.01 * cai * cai;
}
}
}
{
const fs = atual.siso, fi = atual.inclui, fx = atual.extrai;
for (const [s, c] of Object.entries(sisos)) {
const inc = s === SISO_INCLUSO ? fi : 0, sai = s === SISO_INCLUSO ? fx : 0;
c.visible = fs > 0.5 && sai < 0.97;
const raiz = 1;
c.quaternion.setFromAxisAngle(c.userData.eixo, 0.7 * inc * (1 - sai * 0.6));
c.position.copy(c.userData.piv).applyQuaternion(c.quaternion).multiplyScalar(-1).add(c.userData.piv).add(c.userData.base);
c.position.y += raiz * (0.0065 * inc - 0.018 * sai * sai);
}
}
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
{
const op = 1 - 0.86 * atual.vepele - 0.05 * atual.vest, tr = op < 0.995;
for (const m of matsPele) {
if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = true; m.needsUpdate = true; }
m.opacity = op;
}
for (const p of malhasPele) p.renderOrder = tr ? 6 : -2;
if (tr && !FRENTE_PELE.length) for (const p of malhasPele) {
if (!matsPele.includes(p.material)) continue;
const c = new THREE.Mesh(p.geometry, MAT_FRENTE); c.renderOrder = 5.9; c.frustumCulled = false; c.userData.de = p; p.add(c); FRENTE_PELE.push(c);
}
for (const c of FRENTE_PELE) { const p = c.userData.de; c.visible = tr; c.layers.mask = p.layers.mask; c.morphTargetInfluences = p.morphTargetInfluences; }
U_PELE_K.value = 1 - atual.vepele;
MAT_PELOS.opacity = (1 - atual.vepele) * (CEL ? 0.72 : 1);
U_FECHA.value = (1 - Math.min(1, atual.sorriso / 0.15)) * (1 - Math.min(1, atual.abre / 0.05)) * (1 - atual.vepele) * (1 - atual.vest);
for (const m of matsBoca) {
if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; }
m.opacity = 1 - atual.vepele;
}
for (const m of matFundo) m.color.copy(FUNDO_ESCURO).lerp(FUNDO_MUCOSA, atual.vepele);
if (fundo) fundo.visible = alvo.vest < 0.5;
VEST.value = atual.vest;
cena.environmentIntensity = 0.32 + 0.18 * atual.vest;
const mostra = Math.max(atual.vao, atual.pino, atual.coroa, atual.pinos, atual.protese, atual.siso, atual.raiox, atual.vepele, atual.obtura, atual.abre);
JAN.uCorK.value = Math.max(0.62 * atual.vest, atual.sorriso * (1 - 0.45 * atual.perto) * (1 - Math.min(1, mostra)));
if (JAN.uCorK.value > 0.001 || atual.vepele > 0.001) {
const esc = modelo.matrixWorld.getMaxScaleOnAxis();
JAN.uJanC.value.set(BOCA.x, BOCA.y - 0.002, BOCA.z).applyMatrix4(modelo.matrixWorld);
JAN.uVeR.value.set(0.045 * esc, 0.034 * esc);
JAN.uJanR.value.set(0.028 * esc, 0.0165 * esc);
}
for (const a of ["Sup", "Inf"]) {
const g = malhas["Gengiva_" + a], o = malhas["Osso_" + a], mg = GENGIVA["Gengiva_" + a];
if (!g || !o || !mg) continue;
if (atual.vepele > 0.01) {
const mo = OSSO_GENGIVA[a] || (OSSO_GENGIVA[a] = mucosa(Object.assign(mg.clone(), { clippingPlanes: [CORTE_OSSO[a]], transparent: true })));
mo.color.copy(mg.color); mo.roughness = mg.roughness; mo.clearcoat = mg.clearcoat;
caixaGengiva.setFromObject(g);
mo.userData.u.uBorda.value = a === "Sup" ? caixaGengiva.min.y : caixaGengiva.max.y;
mo.userData.u.uDir.value = a === "Sup" ? 1 : -1;
if (a === "Sup") CORTE_OSSO.Sup.set(CIMA, -caixaGengiva.min.y); else CORTE_OSSO.Inf.set(BAIXO, caixaGengiva.max.y);
const ui = mg.userData.incha; ui.uVBorda.value = mo.userData.u.uBorda.value; ui.uVDir.value = mo.userData.u.uDir.value;
o.material = alvo.vest > 0.5 ? matSome : mo;
if (!o.userData.geoOriginal) { o.userData.geoOriginal = o.geometry; OSSO_LISO[a] = ossoLiso(o.geometry); }
o.geometry = OSSO_LISO[a];
} else { o.material = matSome; if (o.userData.geoOriginal) o.geometry = o.userData.geoOriginal; }
}
const veRaiz = atual.vepele > 0.01 && OSSO_GENGIVA.Sup && OSSO_GENGIVA.Inf;
if (veRaiz) {
const fimRaiz = alvo.vest > 0.5 ? 0.0095 : 0.0105;
RAIZ_CORTE[0].set(BAIXO, OSSO_GENGIVA.Sup.userData.u.uBorda.value + fimRaiz);
RAIZ_CORTE[1].set(CIMA, -(OSSO_GENGIVA.Inf.userData.u.uBorda.value - fimRaiz));
}
const querCorte = veRaiz ? RAIZ_CORTE : null;
if (matDente.clippingPlanes !== querCorte) { matDente.clippingPlanes = querCorte; matDente.needsUpdate = true; }
}
if ((margemPendente && aquece === Infinity) || alvo.inflama > 0.001 || atual.inflama > 0.001) {
modelo.updateMatrixWorld(true);
for (const a of ["Sup", "Inf"]) if (!margemPronta[a]) calculaMargem(a);
margemPendente = false;
}
INCHA.value = atual.inflama;
for (const [nome, m] of Object.entries(GENGIVA)) {
const b = noArco(nome.endsWith("Sup") ? "Sup" : "Inf", flags.arcada) ? atual.base * atual.protese : 0;
corBase.copy(COR_ACRILICO).lerp(COR_CERA, atual.cera);
m.color.copy(matGengiva.color).lerp(COR_SAUDAVEL, atual.vepele).lerp(COR_CORAL, 0.7 * atual.vest).lerp(corBase, b).lerp(COR_INFLAMADA, atual.inflama * 0.35);
if (nome.endsWith("Inf")) { const k = atual.inflama; m.color.r *= 0.86 - 0.08 * k; m.color.g *= 0.78 - 0.18 * k; m.color.b *= 0.80 - 0.15 * k; }
m.roughness = 0.5 + b * (0.15 * atual.cera - 0.32 * (1 - atual.cera)) - 0.12 * atual.inflama;
m.clearcoat = 0.25 + b * 0.65 * (1 - atual.cera) + 0.3 * atual.inflama;
const fosca = atual.vest * (1 - atual.inflama);
m.clearcoat *= 1 - fosca;
m.roughness += 0.15 * fosca;
}
if (rxPlano) {
rxPlano.visible = atual.planoV > 0.02;
RX.plano.opacity = atual.planoV * (1 - fp) * (0.75 + 0.25 * Math.sin(PULSA ? tempo * 3 : 1.5));
}
for (const n of DENTES) {
const c = rxDente[n]; if (!c) continue;
c.material = flags.marcar ? (marcados.has(n) ? RX.marcado : n === sobre ? RX.sobre : RX.dente) : RX.dente;
}
for (const l of lentes) {
const f = THREE.MathUtils.clamp(atual.facetas * 1.6 - l.userData.ordem * 0.3, 0, 1);
l.visible = f > 0.01;
l.position.copy(l.userData.base); l.position.z += 0.006 * (1 - f) ** 2;
}
corLente.lerp(TONS[tomAlvo] || TONS[1], k);
matLente.color.copy(corLente).lerp(COR_PROVA, 0.85 * atual.prova);
brilhoLente += ((BRILHO_TOM[tomAlvo] || 0) - brilhoLente) * k;
matLente.emissive.setScalar(brilhoLente * (1 - atual.prova));
matLente.opacity = 1 - 0.18 * atual.prova;
matLente.roughness = 0.12 + 0.68 * atual.prova;
matLente.clearcoat = 0.02 + 0.88 * (1 - atual.prova);
matLente.sheen = 0.02 + 0.38 * (1 - atual.prova);
if (atual.prova > 0.01) for (const l of lentes) l.position.z += 0.0004 * atual.prova;
rxDor.visible = atual.dor > 0.02;
RX.canal.opacity = atual.dor * (0.65 + 0.35 * Math.sin(PULSA ? tempo * 2.4 : 1.5));
rxObtura.visible = atual.obtura > 0.02;
if (rxObtura.visible) {
const c = canais[canalDor], g = c.geometry;
if (!g.boundingBox) g.computeBoundingBox();
const baixo = canalDor.startsWith("Inf");
const y = baixo ? THREE.MathUtils.lerp(g.boundingBox.min.y, g.boundingBox.max.y, atual.obtura) : THREE.MathUtils.lerp(g.boundingBox.max.y, g.boundingBox.min.y, atual.obtura);
c.updateWorldMatrix(true, false);
tmpP.set(0, y, 0).applyMatrix4(c.matrixWorld);
const eixo = new THREE.Vector3(0, baixo ? -1 : 1, 0).transformDirection(c.matrixWorld);
corteCanal.normal.copy(eixo); corteCanal.constant = -eixo.dot(tmpP);
}
rxRestaura.visible = atual.restaura > 0.02;
if (rxRestaura.visible) {
const c = canais[canalDor], g = c.geometry;
if (!g.boundingBox) g.computeBoundingBox();
const baixo = canalDor.startsWith("Inf");
c.updateWorldMatrix(true, false);
const yc = baixo ? g.boundingBox.max.y - 0.0005 : g.boundingBox.min.y + 0.0005;
tmpP.set(0, yc, 0).applyMatrix4(c.matrixWorld);
const paraCoroa = new THREE.Vector3(0, baixo ? 1 : -1, 0).transformDirection(c.matrixWorld);
corteCoroa.normal.copy(paraCoroa); corteCoroa.constant = -paraCoroa.dot(tmpP);
RX.restaura.opacity = 0.9 * atual.restaura;
}
chave.color.copy(QUENTE).lerp(FRIA, atual.frio).lerp(TARDE, atual.tarde * 0.6);
preenche.intensity = 0.35 + 0.15 * atual.frio;
const st = window.__rosto;
if (st && st.i >= 1 && st.i <= 5) Object.assign(planoAlvo, planoDaParada(st.i, st.e, qCamera()));
if (st && st.i === 5) alvo.perto = 1 - sobe(THREE.MathUtils.clamp(qCamera() / 0.8, 0, 1));
const kc = calmo ? 1 : 1 - Math.exp(-dt * (CEL && FRACO ? 4 : 2.6));
for (const n of Object.keys(plano)) plano[n] = anda(plano[n], planoAlvo[n], kc, V_PLANO[n] ?? 0.004, dt);
const fovParada = posicaoDoPlano(plano);
modelo.updateWorldMatrix(true, false);
pPlano.applyMatrix4(modelo.matrixWorld); aPlano.applyMatrix4(modelo.matrixWorld);
const c = atual.perto, arco = Math.sin(c * Math.PI);
cam.position.lerpVectors(CAM.hero.p, pPlano, sobe(c));
cam.position.y += 0.02 * arco; cam.position.x += 0.03 * arco;
tmpP.lerpVectors(CAM.hero.a, aPlano, sobe(c));
cam.lookAt(tmpP);
const umDente = !flags.marcar && !flags.arcada && alvo.atm < 0.5;
FOCO.value = cam.position.distanceTo(tmpP); FADE.value += ((umDente ? sobe(THREE.MathUtils.clamp((c - 0.5) / 0.5, 0, 1)) : 0) - FADE.value) * k;
if (window.__formaConferir != null) formado = window.__formaConferir;
if (fixo.classList.contains("escuro") || fixo.classList.contains("noite")) formaUni.cor.value.setHex(0xa9c6de); else formaUni.cor.value.setHex(0xf3dcc0);
if (formado < 1) { if (window.__formaConferir == null && !segura) formado = Math.min(1, formado + relogio.getDelta() / 2.2); FORMA.value = formado < 0.5 ? 2 * formado * formado : 1 - Math.pow(-2 * formado + 2, 2) / 2; }
const assenta = 1 + 0.07 * Math.pow(1 - formado, 3);
const fovAlvo = lerp(fovBase / 1.12, fovParada, sobe(c)) * assenta / (window.__zoomConferir || 1);
if (Math.abs(cam.fov - fovAlvo) > 1e-3) { cam.fov = fovAlvo; cam.updateProjectionMatrix(); }
andaQuadro(calmo ? 1 : 1 - Math.exp(-dt * 6));
const amp = calmo || CEL || flags.marcar ? 0 : 1 - 0.7 * c;
rx += (my * 0.05 * amp - rx) * k; ry += (mx * 0.11 * amp - ry) * k;
pivo.rotation.set(rx + (calmo || CEL ? 0 : Math.sin(tempo * 0.6) * 0.008), ry, 0);
{
const pode = atual.raiox < 0.5 && atual.crianca < 0.5;
for (const [nome, r] of Object.entries(rebordos)) r.visible = pode && malhas[nome].material === matSome;
const gs = GENGIVA["Gengiva_Sup"], gi = GENGIVA["Gengiva_Inf"];
if (gs) matRebordo.color.copy(gs.color);
if (gi) matRebordoInf.color.copy(gi.color);
}
const xr = atual.raiox, lenteAberta = atual.lente;
const pisca = aquecendo || formado < 1 || cicloATM || (PULSA && (atual.dor > 0.02 || atual.planoV > 0.02)) || arrasto
|| ["placa", "coroa", "protese", "ponte"].some((n) => clique[n] && tempo - clique[n] < 1.5) || (cliqueATM && tempo - cliqueATM < 1.5)
|| (!CEL && (xr > 0.02 || lenteAberta > 0.02));
const assin = [cam.position.x, cam.position.y, cam.position.z, tmpP.x, tmpP.y, tmpP.z, cam.fov, quadroAtual.livre, quadroAtual.topo, pivo.rotation.x, pivo.rotation.y,
FADE.value, corLente.r + corLente.g + corLente.b, brilhoLente, mudou, sobre, marcados.size,
flags.braquete, flags.fio, flags.falta, flags.marcar, flags.um, flags.arcada, canalDor, alvoImp, ...Object.values(atual)];
let igual = !pisca && assin.length === assinAnt.length;
for (let j = 0; igual && j < assin.length; j++) { const a1 = assin[j], a0 = assinAnt[j]; if (typeof a1 === "number" ? Math.abs(a1 - a0) > (!CEL ? 2e-6 : j < 6 ? 3e-5 : j < 7 ? 0.004 : j < 9 ? 0.25 : 1.5e-3) : a1 !== a0) igual = false; }
if (!CEL || !igual) assinAnt = assin;
const solto = t - ultRolagem > 180, assenta1 = LENTO && igual && fRes < 1 && solto;
desenhou = !igual || assenta1 || t - ultDesenho > (CEL ? 6000 : 2000);
if (!desenhou) {
if (CEL && fRes === 1 && !aquecendo && Object.keys(alvo).every((c) => atual[c] === alvo[c]) && Object.keys(plano).every((n) => plano[n] === planoAlvo[n]) && FADE_PARADO()) descanso = retrato();
return;
}
ultDesenho = t;
if (aquecendo && aquece >= 0 && aquece < AQUECE.length && !pulaAquece && aqueceFase === 0) promessas = [];
if (LENTO) poeRes(aquecendo || (igual && solto) ? 1 : fMov);
renderer.clear(true, true, true);
cam.layers.set(0);
const fechada = U_FECHA.value > 0.999 && !aquecendo && formado >= 1;
if (fechada) {
if (!INTERNO) { INTERNO = []; cena.traverse((o) => { if ((o.isMesh || o.isLine) && RE_INTERNO.test(o.name || o.parent?.name || "")) INTERNO.push(o); }); }
for (const o of INTERNO) { o.userData.vAnt = o.visible; o.visible = false; }
}
const xrFim = LENTO ? 0.5 : CEL ? 0.8 : 0.98, xrTroca = LENTO && lenteAberta < 0.02;
if (xr < xrFim) { preparaCena(); renderer.render(cena, cam); inteira(); }
if (fechada) for (const o of INTERNO) o.visible = o.userData.vAnt;
if (xr > 0.02 || lenteAberta > 0.02) {
const w = camMascara.right * 2, h = camMascara.top * 2;
let lx = parseFloat(corpo.style.getPropertyValue("--lx")) || 46, ly = parseFloat(corpo.style.getPropertyValue("--ly")) || 69;
if (cam.view && cam.view.enabled) {
modelo.updateWorldMatrix(true, false);
tmpP.copy(BOCA).applyMatrix4(modelo.matrixWorld).project(cam);
lx = (tmpP.x + 1) * 50; ly = (1 - tmpP.y) * 50;
}
const rLente = Math.min(130, Math.max(70, innerWidth * 0.09)) * lenteAberta;
raioLente = Math.max(rLente, Math.hypot(w, h) * (xrTroca ? 1 : xr));
const cx = lx / 100 * w - w / 2, cy = h / 2 - ly / 100 * h;
disco.position.set(cx * (1 - xr), cy * (1 - xr), 0); disco.scale.setScalar(Math.max(0.001, raioLente));
disco.material.opacity = Math.max(0.94 * lenteAberta, xrTroca ? Math.min(1, xr * 2) : CEL ? Math.min(1, xr * 1.25) : xr);
renderer.clearDepth();
renderer.render(cenaMascara, camMascara);
if (!xrTroca || xr >= xrFim) {
cam.layers.set(1);
if (xr < xrFim) cena.matrixWorldAutoUpdate = false;
renderer.render(cena, cam);
cena.matrixWorldAutoUpdate = true;
grao.material.uniforms.t.value = calmo || CEL ? 0 : (tempo * 24) % 97;
grao.material.uniforms.forca.value = 0.07 * Math.max(xr, lenteAberta * 0.6);
renderer.render(cenaGrao, camMascara);
if (xrTroca && xr < 0.99) { disco.material.opacity = 1 - (xr - 0.5) * 2; renderer.render(cenaMascara, camMascara); }
}
}
if (formado < 1) {
renderer.getDrawingBufferSize(formaUni.res.value).multiplyScalar(fRes);
modelo.updateWorldMatrix(true, false);
tmpP.copy(BOCA).applyMatrix4(modelo.matrixWorld).project(cam);
formaUni.centro.value.set((tmpP.x + 1) / 2, (tmpP.y + 1) / 2);
if (linha.isConnected) { linha.style.left = ((tmpP.x + 1) * 50).toFixed(2) + "%"; linha.style.top = ((1 - tmpP.y) * 50).toFixed(2) + "%"; }
formaBorda.visible = xr < 0.5;
renderer.render(cenaForma, camMascara);
}
if (promessas) {
promessas = null; aqueceFase = 1;
} else if (aquecendo && aquece >= 0) { aquece++; aqueceFase = 0; }
if (LENTO && !aquecendo && gl2.fenceSync) { cercas.push(gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl2.flush(); }
}
requestAnimationFrame(quadro);
window.__rosto3d = { cena, cam, atual, alvo, dentes, renderer, pele: { cor: U_PELE_COR, dados: U_PELE_DADOS }, faixa: LEVE ? "leve" : FRACO ? "fraco" : "normal", nivel: NIVEL, placa: GPU };
