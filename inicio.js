// Tela de escolha: desenha os dois tabuleiros e mostra até onde você já chegou em cada jogo.
{
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`, $ = id => document.getElementById(id);

  $('waffle').innerHTML = ['47205', '9.8.1', '36174', '2.5.8', '60913'].map((l, y) => [...l].map((d, x) => {
    const X = 80 + x * 44, Y = 62 + y * 44, vazio = d === '.';
    return `<rect x="${X}" y="${Y}" width="40" height="40" rx="9" fill="${vazio ? '#c27e30' : (x + y) % 3 ? '#fffdf8' : '#ffd3de'}"/>` + (vazio ? '' : `<text x="${X + 20}" y="${Y + 30}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="28" fill="#4d0f24">${d}</text>`);
  }).join('')).join('');

  const pecas = { 2: 'bq', 7: 'bn', 8: 'wb', 13: 'wr', 15: 'wk' };
  // Um canto do tabuleiro de verdade, com as peças recortadas da mesma folha usada no jogo.
  $('tabuleiro').innerHTML = '<svg x="222" y="60" width="220" height="220" viewBox="33 33 300 300"><image href="xadrez/arte/tabuleiro-azulejo-666.webp" width="666" height="666"/></svg>' + Object.entries(pecas).map(([i, p]) =>
    `<svg x="${221 + (i % 4) * 55}" y="${56 + (i >> 2) * 55}" width="58" height="58" viewBox="${'prnbqk'.indexOf(p[1]) * 128} ${p[0] === 'w' ? 0 : 128} 128 128"><image href="xadrez/arte/pecas-azulejo-128.webp" width="768" height="256"/></svg>`).join('');

  const c = ler('cruzanumeros.progresso'), jogados = ler('cruzanumeros.historico')?.length || 0;
  $('p-cruza').textContent = c && (jogados || c.liberado > 1) ? `Você está na fase ${c.liberado}, com ${n(jogados, 'jogo vencido', 'jogos vencidos')}.` : 'Números de 3 a 10 dígitos.';

  const x = ler('professor-cavalo.v1'), partidas = (x?.jogos || []).filter(j => j.nivel), v = partidas.filter(j => j.res === 'v').length;
  $('p-xadrez').textContent = partidas.length ? `Você está no nível ${x.nivel}, com ${n(v, 'vitória', 'vitórias')} em ${n(partidas.length, 'partida', 'partidas')}.` : '10 adversários, do distraído ao imbatível.';
  if (x?.emCurso) $('b-xadrez').textContent = 'Continuar partida';
}
