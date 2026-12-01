// --- Foto aberta: desenho, barra de botões e gravação ------------------------------------------------------------------
const tela = $('tela'), ctx = tela.getContext('2d');
function abrirFoto(i) {
  const f = S.fotos[i];
  Object.assign(S, {i, sujo: false, img: null, arrasto: null, revisando: rotulada(f)});
  S.r = JSON.parse(JSON.stringify(f.r || {}));
  S.r.caixas ||= []; S.r.foto ||= '';
  S.sel = unica();
  $('grade').hidden = true; $('anotador').hidden = false;
  const img = new Image();
  img.onload = () => { if (S.i === i) { S.img = img; ajustar(); desenhar(); mostrarZoom(); } };
  img.src = f.url;
  if (S.modo === 'poligono') api('/api/preparar', {lote: S.lote, arquivos: [f.arquivo, S.fotos[i + 1]?.arquivo].filter(Boolean)}).catch(() => {});  // adianta a leitura do SAM
  desenharBarra(); desenhar();
}
function ajustar() {  // foto inteira, centralizada
  tela.width = tela.clientWidth; tela.height = tela.clientHeight;
  if (!S.img) return;
  const s = Math.min(tela.width / S.img.width, tela.height / S.img.height);
  S.v = {s, x: (tela.width - S.img.width * s) / 2, y: (tela.height - S.img.height * s) / 2, base: s};
}
// Redesenha no máximo uma vez por quadro da tela: arrastar não trava.
let quadro = 0;
function desenhar() { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; pintar(); }); }
function pintar() {
  ctx.clearRect(0, 0, tela.width, tela.height);
  if (!S.img) return;
  const W = S.img.width * S.v.s, H = S.img.height * S.v.s;
  ctx.drawImage(S.img, S.v.x, S.v.y, W, H);
  S.r.caixas.forEach((c, k) => {
    const cor = classe(c.classe)?.cor || '#9ca3af', x = S.v.x + c.x * W, y = S.v.y + c.y * H, w = c.w * W, h = c.h * H, selecionada = k === S.sel;
    const silhueta = pintada(c, cor);
    if (silhueta) { ctx.globalAlpha = selecionada ? 0.65 : 0.5; ctx.drawImage(silhueta, x, y, w, h); ctx.globalAlpha = 1; }
    if (!silhueta || selecionada) {  // com silhueta, o retângulo só aparece (fino, tracejado) no objeto selecionado
      ctx.lineWidth = silhueta ? 1 : (selecionada ? 3 : 2); ctx.strokeStyle = cor; ctx.setLineDash(c.classe && !silhueta ? [] : [6, 4]);
      ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
      if (!silhueta && selecionada) { ctx.fillStyle = cor + '33'; ctx.fillRect(x, y, w, h); }
    }
    const nome = classe(c.classe)?.rotulo || 'choose a class';
    ctx.font = '12px system-ui';
    ctx.fillStyle = cor; ctx.fillRect(x, y - 17, ctx.measureText(nome).width + 8, 17);
    ctx.fillStyle = '#fff'; ctx.fillText(nome, x + 4, y - 5);
    // Botão × no canto do quadrado; a posição fica em c._x para o clique saber onde ele está.
    const bx = Math.min(tela.width - 20, x + w - 10), by = Math.max(0, y - 10); c._x = [bx, by];
    ctx.fillStyle = '#111827'; ctx.fillRect(bx, by, 20, 20); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx + 6, by + 6); ctx.lineTo(bx + 14, by + 14); ctx.moveTo(bx + 14, by + 6); ctx.lineTo(bx + 6, by + 14); ctx.stroke();
  });
  if (S.arrasto) { const a = S.arrasto; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.strokeRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0); ctx.setLineDash([]); }
}
// Silhueta (PNG transparente vindo do SAM) pintada com a cor da classe; refeita só quando a cor muda.
function pintada(c, cor) {
  if (!c.mascara) return null;
  if (c._cor === cor) return c._pintada;
  if (!c._img) { c._img = new Image(); c._img.onload = desenhar; c._img.src = c.mascara; }
  if (!c._img.complete || !c._img.naturalWidth) return null;
  const t = el('canvas', {width: c._img.naturalWidth, height: c._img.naturalHeight}), g = t.getContext('2d');
  g.drawImage(c._img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = cor; g.fillRect(0, 0, t.width, t.height);
  c._cor = cor; c._pintada = t; return t;
}
// Topo, ferramentas e painel da direita (classe, objetos, foto inteira) da foto aberta.
function desenharBarra() {
  const f = S.fotos[S.i], voltar = botao('lotes', nomeLote(S.lote), mostrarGrade, {titulo: 'Back to the batch (Esc)'});
  voltar.style.cssText = 'border:0;background:transparent;color:var(--suave);padding:6px 4px';
  $('topo').replaceChildren(voltar, ic('dir', 13), el('b', {}, f.arquivo), el('span', {className: 'suave'}, (S.i + 1) + ' / ' + S.fotos.length));
  const anterior = botao('esq', '', () => vizinha(-1), {titulo: 'Previous (←)'}), seguinte = botao('dir', '', () => vizinha(1), {titulo: 'Next (→)'});
  anterior.disabled = S.i === 0; seguinte.disabled = S.i === S.fotos.length - 1;
  const proximaBt = botao('', 'Next to label', proxima, {classe: 'principal', titulo: 'Confirms this photo and opens the next unlabeled one (E)'});
  proximaBt.append(ic('proxima', 15));
  $('acoes').replaceChildren(anterior, seguinte, proximaBt);
  $('t_grade').className = '';
  $('ferramentas').replaceChildren(botao('ajustar', '', () => { ajustar(); desenhar(); }, {titulo: 'Fit the photo (Z)'}),
    ...(S.sel >= 0 ? [botao('lixo', '', () => apagar(), {titulo: 'Delete the selected object (Del)'})] : []));
  const p = $('inspetor'), atual = S.r.caixas[S.sel]?.classe;
  p.replaceChildren(el('h3', {}, 'Class'));
  classes().forEach((c, k) => {
    const b = botao('', '', () => classificar(c.nome), {tecla: String(k + 1), classe: 'linha' + (atual === c.nome ? ' ligado' : '')});
    const cor = el('i', {className: 'cor'}); cor.style.background = c.cor; b.prepend(cor, c.rotulo); p.append(b);
  });
  p.append(el('h3', {}, 'Objects · ' + S.r.caixas.length));
  if (!S.r.caixas.length) p.append(el('div', {className: 'nenhum'}, S.modo === 'bounding_box' ? 'Drag a rectangle on the photo.' : 'Click an object or drag a rectangle around it.'));
  S.r.caixas.forEach((c, k) => {
    const b = botao('', '', () => { S.sel = k; desenharBarra(); desenhar(); }, {classe: 'linha' + (k === S.sel ? ' ligado' : '')});
    const traco = el('i', {className: 'traco'}); traco.style.background = classe(c.classe)?.cor || '#9ca3af';
    b.append(traco, classe(c.classe)?.rotulo || 'No class yet');
    if (k === S.sel) b.append(el('small', {}, 'selected'));
    p.append(b);
  });
  p.append(el('h3', {}, 'Whole photo'));
  const marcas = el('div', {className: 'marcas'});
  for (const [c, [nome, tecla]] of Object.entries(FOTO)) marcas.append(botao(c === 'sem_objeto' ? 'vazio' : 'ilegivel', nome, () => marcarFoto(c), {tecla: tecla.toUpperCase(), classe: S.r.foto === c ? 'ligado' : ''}));
  p.append(marcas);
  const sam = el('div', {className: 'rodape'});
  sam.append(el('span', {className: 'ponto ' + S.sam}), {pronto: 'Click selection ready', carregando: 'Click selection loading…', indisponivel: 'Click selection unavailable'}[S.sam]);
  if (S.modo === 'poligono') p.append(sam);
  mostrarZoom();
}
function mostrarZoom() {
  if (!S.img) return $('zoom').replaceChildren();
  const menos = botao('menos', '', () => zoom(0.8), {titulo: 'Zoom out (mouse wheel)'}), mais = botao('mais', '', () => zoom(1.25), {titulo: 'Zoom in (mouse wheel)'});
  $('zoom').replaceChildren(menos, el('span', {}, Math.round(S.v.s / S.v.base * 100) + '%'), mais);
}
function zoom(fator, px = tela.width / 2, py = tela.height / 2) {  // em volta de um ponto da tela (o centro, nos botões)
  const s = Math.min(S.v.base * 12, Math.max(S.v.base * 0.6, S.v.s * fator)), r = s / S.v.s;
  S.v.x = px - (px - S.v.x) * r; S.v.y = py - (py - S.v.y) * r; S.v.s = s; desenhar(); mostrarZoom();
}

function mudou() { S.sujo = true; desenharBarra(); desenhar(); salvar(false); }  // toda mudança tenta salvar na hora
function classificar(nome) {
  if (S.sel < 0) S.sel = unica();
  if (S.sel < 0) return aviso(S.modo === 'bounding_box' ? 'Drag a rectangle first, or click a box to select it.' : 'Select an object first (click it or drag a rectangle).');
  S.r.caixas[S.sel].classe = nome; S.r.foto = '';
  if (S.modo === 'bounding_box') S.sel = -1;  // solta o quadrado: o próximo arrasto desenha outro, mesmo por cima deste
  mudou();
}
function marcarFoto(c) {  // sem objeto / ilegível: liga ou desliga; ligada, tira os quadrados
  S.r.foto = S.r.foto === c ? '' : c;
  if (S.r.foto) { S.r.caixas = []; S.sel = -1; }
  mudou();
}
function apagar(k = S.sel) { if (k < 0) return; S.r.caixas.splice(k, 1); S.sel = unica(); mudou(); }

// Grava o rótulo da foto aberta. avisar = dizer o que falta; no salvamento automático a foto incompleta só espera.
async function salvar(avisar = true) {
  const f = S.fotos[S.i], vazia = !S.r.caixas.length && !S.r.foto, arredondar = v => Math.round(v * 10000) / 10000;
  if (S.r.caixas.some(c => !c.classe)) { if (avisar) aviso('A box has no class: select the gray one and press the class number.'); return false; }
  if (vazia && avisar) { aviso('Mark an object, or S (no object), or I (unreadable).'); return false; }
  if (vazia && !f.r) return false;
  f.r = vazia ? null : {  // tirou tudo: a foto volta a ficar sem rótulo
    caixas: S.r.caixas.map(c => ({x: arredondar(c.x), y: arredondar(c.y), w: arredondar(c.w), h: arredondar(c.h), classe: c.classe, ...(c.mascara ? {mascara: c.mascara} : {})})),
    foto: S.r.foto, quando: new Date().toISOString()};
  try { await api('/api/rotulo', {modo: S.modo, lote: S.lote, arquivo: f.arquivo, r: f.r}); } catch (e) { aviso('Not saved: ' + e.message); return false; }
  S.sujo = false;
  if (!avisar && f.r) aviso('Saved');
  return true;
}
async function proxima() {  // confirma esta foto e abre a próxima que ainda não está rotulada
  if (S.revisando) {  // foto que já estava rotulada: revisão, segue na ordem do lote e só regrava se algo mudou
    if (S.sujo && !await salvar()) return;
    return S.i + 1 < S.fotos.length ? abrirFoto(S.i + 1) : mostrarGrade();
  }
  if (!await salvar()) return;
  const n = S.fotos.length;
  for (let k = 1; k <= n; k++) { const j = (S.i + k) % n; if (!rotulada(S.fotos[j])) return abrirFoto(j); }
  mostrarGrade(); alert('Batch done: every photo is labeled.');
}
async function vizinha(d) {  // setas: foto anterior ou seguinte, sem confirmar nada
  if (S.sujo && !await salvar(false)) return;
  const j = S.i + d; if (j >= 0 && j < S.fotos.length) abrirFoto(j);
}
async function trocarModo(m) {
  if (m === S.modo || (!$('anotador').hidden && S.sujo && !await salvar(false))) return;
  S.modo = m; S.filtro = 'todas';
  try { localStorage.setItem('modo', m); } catch {}  // só para lembrar o modo na próxima vez
  mostrarModo();
  await carregarLotes();
  if (S.lote) await abrirLote(S.lote); else mostrarGrade();  // mesmo lote, com os rótulos do outro modo
}
function mostrarModo() {
  for (const m of Object.keys(MODOS)) $('m_' + m).className = m === S.modo ? 'ligado' : '';
  const teclas = classes().map((c, k) => [String(k + 1), c.rotulo]);
  const lista = [
    ...(S.modo === 'bounding_box'
      ? [['Drag', 'Draw a box around the object'], ['Click', 'Select a box; selected, dragging moves it']]
      : [['Click', 'Select the object'], ['Shift+click', 'Add a point to the selected object'], ['Drag', 'Rectangle around the object; dragging a box moves it']]),
    ...teclas, ['S', 'No object'], ['I', 'Unreadable'], ['Del', 'Delete the selected object (or click its ×)'],
    ['E', 'Next photo to label'], ['← →', 'Previous / next photo'], ['Wheel', 'Zoom'], ['Right drag', 'Move the photo'],
    ['Z', 'Fit the photo'], ['T', 'Switch mode (Polygon / Bounding box)'], ['Esc', 'Cancel the drag, or back to the batch'], ['?', 'These shortcuts'],
  ];
  $('atalhos_lista').replaceChildren(...lista.flatMap(([k, t]) => [el('kbd', {}, k), el('span', {}, t)]));
}
