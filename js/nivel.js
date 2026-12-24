(function () {
let GPU = "";
try {
const c = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl");
const e = c && c.getExtension("WEBGL_debug_renderer_info");
GPU = (e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "") || "";
const perde = c && c.getExtension("WEBGL_lose_context"); if (perde) perde.loseContext();
} catch (e) {}
const q = location.search, toque = matchMedia("(pointer: coarse)").matches;
const LEVE = /[?&]leve\b/.test(q) || /SwiftShader|Basic Render|llvmpipe|softpipe|Software/i.test(GPU);
const FRACO = !LEVE && (/[?&]fraco\b/.test(q)
|| /Mali-(4|T|G3|G5[0-7]\b|G6[0-8]?\b|G7[0-2]\b)|Adreno[^0-9]*([3-5]\d\d|6[01]\d)\b|PowerVR|Rogue|GE8\d\d|Intel.*HD Graphics ([2-6]\d\d\d?|)\b/i.test(GPU)
|| !!(navigator.deviceMemory && navigator.deviceMemory <= 3)
|| !!(navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 && toque));
const TOPO = /Apple GPU|Adreno[^0-9]*[78]\d\d\b|Mali-G(6[1-9]5|7[1-9][05]|925)|Immortalis|Xclipse/i.test(GPU);
let nivel = LEVE || (toque && FRACO) ? 2 : FRACO || (toque && !TOPO) ? 1 : 0;
try { const g = JSON.parse(localStorage.getItem("raiz-3d") || "null"); if (g && Date.now() - g.quando < 2592e6) nivel = Math.max(nivel, Math.min(2, +g.nivel || 0)); } catch (e) {}
const m = /[?&]nivel=([012])\b/.exec(q); if (m) nivel = +m[1];
window.__nivel3d = { GPU: GPU, LEVE: LEVE, FRACO: FRACO, NIVEL: nivel };
const l = document.createElement("link"); l.rel = "preload"; l.as = "fetch"; l.crossOrigin = "anonymous"; l.href = "modelo/rosto" + ["", "-medio", "-leve"][nivel] + ".glb?v=20261224k"; document.head.append(l);
})();
