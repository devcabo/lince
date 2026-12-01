// --- Lotes e grade de fotos --------------------------------------------------------------------------------------------
async function carregarLotes() { S.lotes = await api('/api/lotes?modo=' + S.modo); }
const nomeLote = n => n.replace('lote_', 'Batch ');
// Anel de progresso do lote; cheio vira um ✓.
function anel(l) {
  const p = l.total ? Math.round(l.feitas / l.total * 100) : 0, a = el('span', {className: 'anel' + (p === 100 ? ' pronto' : '')});
  a.style.setProperty('--p', p); if (p === 100) a.append(ic('ok', 12)); return a;
}
// Lista de lotes: abre pelo seletor do topo e fecha ao escolher ou clicar fora.
function desenharLotes() {
  const atual = S.lotes.find(l => l.nome === S.lote);
  if (atual) atual.feitas = S.fotos.filter(rotulada).length;
  $('lista_lotes').replaceChildren(...S.lotes.map(l => {
    const d = el('div', {className: 'lote' + (l === atual ? ' atual' : '')});
    d.append(anel(l), nomeLote(l.nome));
    if (l.exportado != null) d.append(el('span', {className: 'selo', title: 'Already exported for training'}, 'exported'));
    d.append(el('small', {}, l.feitas + '/' + l.total));
    d.onclick = () => { $('lista_lotes').hidden = true; abrirLote(l.nome); };
    return d;
  }));
  if (!S.lotes.length) $('lista_lotes').append(el('div', {className: 'vazio'}, 'No batches yet. See the README to import photos.'));
}
document.addEventListener('click', e => { if (!e.target.closest('#lista_lotes, #seletor')) $('lista_lotes').hidden = true; });
async function abrirLote(nome) {
  const fotos = await api('/api/lote?modo=' + S.modo + '&nome=' + encodeURIComponent(nome));
  S.fotos = fotos.map(f => ({...f, url: '/foto/' + encodeURIComponent(nome) + '/' + encodeURIComponent(f.arquivo)}));
  S.lote = nome;
  mostrarGrade();
}
// Exportar ou baixar planilha: primeiro a janela para escolher os lotes (só os que têm foto rotulada no modo em uso)
// e, na planilha, as classes; depois a ação. Na exportação, lote já exportado vem desmarcado: só entra se marcar.
function escolherLotes(botao, paraPlanilha) {
  const comFotos = S.lotes.filter(l => l.feitas > 0);
  if (!comFotos.length) return alert('No labeled photo in ' + MODOS[S.modo] + ' mode yet.');
  const janela = $('escolha'), todos = $('escolha_todos'), marcas = [];
  $('escolha_titulo').textContent = paraPlanilha ? 'Download spreadsheet' : 'Export for training';
  $('escolha_texto').textContent = paraPlanilha ? 'Batches in the spreadsheet (one row per photo):' : 'Batches to export (each becomes a YOLO folder). Batches already exported start unchecked.';
  $('escolha_ok').textContent = paraPlanilha ? 'Download' : 'Export';
  $('escolha_bloco_classes').hidden = !paraPlanilha;
  const opcoes = [...classes().map(c => [c.nome, c.rotulo, true]), ...Object.entries(FOTO).map(([k, [nome]]) => [k, nome, false])];
  const escolhas = opcoes.map(([nome, , marcada]) => el('input', {type: 'checkbox', value: nome, checked: marcada}));
  $('escolha_classes').replaceChildren(...opcoes.map(([, rotulo], i) => { const l = el('label'); l.append(escolhas[i], ' ' + rotulo); return l; }));
  $('escolha_lotes').replaceChildren(...comFotos.map(l => {
    const ja = !paraPlanilha && l.exportado != null;
    const linha = el('label', {className: ja ? 'ja' : ''}), marca = el('input', {type: 'checkbox', value: l.nome, checked: !ja});
    marca.onchange = () => todos.checked = marcas.every(m => m.checked);
    marcas.push(marca);
    linha.append(marca, ' ' + nomeLote(l.nome), el('small', {}, ja ? 'exported' + (l.exportado ? ' ' + l.exportado.split('-').reverse().slice(0, 2).join('/') : '') : l.feitas + ' labeled'));
    return linha;
  }));
  todos.checked = marcas.every(m => m.checked); todos.onchange = () => marcas.forEach(m => m.checked = todos.checked);
  janela.onclose = () => {
    if (janela.returnValue !== 'salvar') return;
    const lotes = marcas.filter(m => m.checked).map(m => m.value);
    if (!lotes.length) return alert('No batch chosen; nothing was ' + (paraPlanilha ? 'downloaded.' : 'exported.'));
    paraPlanilha ? baixarPlanilha(botao, lotes, escolhas.filter(m => m.checked).map(m => m.value)) : exportar(botao, lotes);
  };
  janela.returnValue = ''; janela.showModal();
}
async function baixarPlanilha(botao, lotes, nomes) {
  if (!nomes.length) return alert('No class chosen; nothing was downloaded.');
  botao.disabled = true;
  try {
    const q = new URLSearchParams([['modo', S.modo], ...lotes.map(l => ['lote', l]), ...nomes.map(c => ['classe', c])]);
    const r = await fetch('/api/planilha?' + q);
    if (!r.ok) throw new Error((await r.json()).erro || 'Failed');
    const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString();  // hora local no nome
    const a = el('a', {href: URL.createObjectURL(await r.blob()), download: 'lince-' + S.modo + '-' + agora.slice(0, 16).replace(/[-:]/g, '').replace('T', '-') + '.csv'});
    a.click(); URL.revokeObjectURL(a.href);
  } catch (e) { alert('Not downloaded: ' + e.message); } finally { botao.disabled = false; }
}
async function exportar(botao, lotes) {
  botao.disabled = true;
  try {
    const d = await api('/api/exportar', {modo: S.modo, lotes}), f = d.fotos;
    alert(lotes.length + (lotes.length > 1 ? ' batches exported' : ' batch exported') + ': ' + (f.train + f.valid + f.test) + ' photos (train ' + f.train + ', valid ' + f.valid + ', test ' + f.test + ').\n\n' + d.pasta);
    await carregarLotes(); desenharLotes();  // os exportados passam a vir desmarcados
  } catch (e) { alert('Not exported: ' + e.message); } finally { botao.disabled = false; }
}
// Topo da grade: seletor de lote à esquerda; planilha e exportação à direita.
function topoDaGrade() {
  const i = S.lotes.findIndex(l => l.nome === S.lote);
  const seletor = botao('lotes', S.lote ? nomeLote(S.lote) : 'Choose a batch', () => { desenharLotes(); $('lista_lotes').hidden = !$('lista_lotes').hidden; });
  seletor.id = 'seletor';
  if (i >= 0) seletor.append(el('span', {className: 'suave'}, '· ' + (i + 1) + ' of ' + S.lotes.length));
  seletor.append(ic('baixo', 14));
  $('topo').replaceChildren(seletor);
  const planilha = botao('planilha', 'Spreadsheet', () => escolherLotes(planilha, true), {titulo: 'Spreadsheet (Excel) of the photos with the chosen classes, with the count of each'});
  const exportacao = botao('baixar', 'Export', () => escolherLotes(exportacao), {classe: 'principal', titulo: 'Writes (or rewrites) the training folder of each chosen batch'});
  $('acoes').replaceChildren(planilha, exportacao);
  $('t_grade').className = 'ligado';
}
function mostrarGrade() {
  $('anotador').hidden = true; $('grade').hidden = false;
  topoDaGrade(); desenharLotes();
  const grade = $('miniaturas'); grade.replaceChildren();
  if (!S.lote) {
    $('resumo').replaceChildren(); $('filtros').replaceChildren();
    return grade.append(el('div', {className: 'vazio'}, 'Choose a batch at the top left.'));
  }
  // Resumo: fotos rotuladas e, numa barra, quantos objetos de cada classe (e fotos sem objeto) há no lote.
  const contagem = classes().map(c => [c.cor, S.fotos.reduce((n, f) => n + (f.r?.caixas || []).filter(x => x.classe === c.nome).length, 0)]);
  contagem.push(['#3a3b42', S.fotos.filter(f => f.r?.foto === 'sem_objeto').length]);
  const num = el('div', {className: 'num'}); num.innerHTML = '<small>Labeled</small><b></b>';
  num.querySelector('b').append(String(S.fotos.filter(rotulada).length), el('span', {}, ' / ' + S.fotos.length));
  const barra = el('div', {className: 'barra-cl'}), pilha = el('div', {className: 'pilha'});
  barra.append(el('small', {}, 'Objects per class'), pilha);
  contagem.forEach(([cor, n]) => { if (n) { const i = el('i'); i.style.cssText = 'flex:' + n + ';background:' + cor; pilha.append(i); } });
  $('resumo').replaceChildren(num, barra);
  // Filtros em botões, com a cor da classe e quantas fotos; filtro vazio não aparece.
  const lista = filtros();
  if (!lista[S.filtro]) S.filtro = 'todas';
  $('filtros').replaceChildren(...Object.entries(lista).flatMap(([chave, [nome, teste]]) => {
    const n = S.fotos.filter(teste).length;
    if (!n && chave !== 'todas' && chave !== S.filtro) return [];
    const b = el('button', {className: 'chip' + (chave === S.filtro ? ' ligado' : '')}), c = classe(chave.slice(7));
    if (chave.startsWith('classe_') && c) { const i = el('i'); i.style.background = c.cor; b.append(i); }
    if (FOTO[chave]) b.append(ic(chave === 'sem_objeto' ? 'vazio' : 'ilegivel', 13));
    b.append(nome, el('small', {}, String(n)));
    b.onclick = () => { S.filtro = chave; mostrarGrade(); };
    return [b];
  }));
  S.fotos.forEach((f, i) => {
    if (!lista[S.filtro][1](f)) return;
    const m = el('div', {className: 'mini' + (f.r?.foto ? ' marcada' : ''), title: f.arquivo});
    m.append(el('img', {src: f.url, loading: 'lazy'}));
    if (f.r?.foto) { const s = el('span', {className: 'marca'}); s.append(ic(f.r.foto === 'sem_objeto' ? 'vazio' : 'ilegivel', 12), FOTO[f.r.foto][0]); m.append(s); }
    else if (f.r?.caixas?.length) {
      const p = el('span', {className: 'pontos'});
      f.r.caixas.forEach(c => { const i = el('i', {title: classe(c.classe)?.rotulo || ''}); i.style.background = classe(c.classe)?.cor || '#9ca3af'; p.append(i); });
      m.append(p);
    }
    m.onclick = () => abrirFoto(i); grade.append(m);
  });
  if (!grade.children.length) grade.append(el('div', {className: 'vazio'}, 'No photos in this filter.'));
}
