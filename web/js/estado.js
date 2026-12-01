// --- Estado e servidor -------------------------------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const FOTO = {sem_objeto: ['No object', 's'], ilegivel: ['Unreadable', 'i']};  // marcas da foto inteira: nome, tecla
const MODOS = {poligono: 'Polygon', bounding_box: 'Bounding box'};
// S.r é a cópia de trabalho do rótulo da foto aberta; S.v é o zoom e a posição da foto na tela.
const S = {classes: {}, modo: 'poligono', lotes: [], lote: '', fotos: [], filtro: 'todas', i: -1, r: null, sel: -1, sujo: false,
  img: null, v: {s: 1, x: 0, y: 0, base: 1}, sam: 'carregando', ocupado: false, arrasto: null};
// Classes do modo em uso, na ordem do classes.json: {nome, rotulo, cor}; a tecla é a posição + 1.
const classes = () => S.classes[S.modo];
const classe = nome => classes().find(c => c.nome === nome);
const unica = () => S.modo === 'poligono' && S.r.caixas.length === 1 ? 0 : -1;  // um objeto só: já fica selecionado

async function api(caminho, corpo) {
  const r = await fetch(caminho, corpo ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(corpo)} : undefined);
  const d = await r.json();
  if (!r.ok) throw new Error(d.erro || 'Failed');
  return d;
}
// Ícones de traço (desenho no estilo Lucide), em SVG direto na página.
const ICONES = {
  voltar: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', esq: '<path d="m15 18-6-6 6-6"/>', dir: '<path d="m9 18 6-6-6-6"/>',
  baixo: '<path d="m6 9 6 6 6-6"/>', proxima: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  baixar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  planilha: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  lotes: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  grade: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  poligono: '<path d="M12 3 20 8v8l-8 5-8-5V8z"/>', caixa: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
  lixo: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  ajuda: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  vazio: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
  ilegivel: '<path d="M9.9 4.2A9 9 0 0 1 12 4c7 0 10 8 10 8a13 13 0 0 1-1.7 2.7"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3 8 10 8a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>',
  ajustar: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
  menos: '<path d="M5 12h14"/>', mais: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="M20 6 9 17l-5-5"/>',
};
function ic(nome, t = 16) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  Object.entries({class: 'ic', width: t, height: t, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}).forEach(([k, v]) => s.setAttribute(k, v));
  s.innerHTML = ICONES[nome]; return s;
}
// Botão com ícone e texto (e tecla, se houver).
function botao(icone, texto, acao, {tecla, classe: cls = '', titulo = ''} = {}) {
  const b = el('button', {className: cls, title: titulo});
  if (icone) b.append(ic(icone, 15));
  if (texto) b.append(texto);
  if (tecla) b.append(el('kbd', {}, tecla));
  b.onclick = acao; return b;
}
function el(tag, attrs = {}, texto = '') { const e = document.createElement(tag); Object.assign(e, attrs); if (texto) e.textContent = texto; return e; }
let relogioAviso;
function aviso(texto) { const a = $('aviso'); a.textContent = texto; a.hidden = false; clearTimeout(relogioAviso); relogioAviso = setTimeout(() => a.hidden = true, 3500); }

const rotulada = f => !!(f.r && (f.r.foto || f.r.caixas?.length));
function filtros() {  // {chave: [nome, teste da foto]}
  const tem = nome => f => (f.r?.caixas || []).some(c => c.classe === nome);
  return {todas: ['All', () => true], a_rotular: ['To label', f => !rotulada(f)], rotulada: ['Labeled', rotulada],
    ...Object.fromEntries(classes().map(c => ['classe_' + c.nome, [c.rotulo, tem(c.nome)]])),
    ...Object.fromEntries(Object.entries(FOTO).map(([k, [nome]]) => [k, [nome, f => f.r?.foto === k]]))};
}
