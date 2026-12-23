// Tela de escolha: desenha a grade do Cruzanúmeros e mostra até onde você já chegou em cada jogo.
{
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`, $ = id => document.getElementById(id);

  $('waffle').innerHTML = ['47205', '9.8.1', '36174', '2.5.8', '60913'].map((l, y) => [...l].map((d, x) => {
    const X = 80 + x * 44, Y = 62 + y * 44, vazio = d === '.';
    return `<rect x="${X}" y="${Y}" width="40" height="40" rx="9" fill="${vazio ? '#c27e30' : (x + y) % 3 ? '#fffdf8' : '#ffd3de'}"/>` + (vazio ? '' : `<text x="${X + 20}" y="${Y + 30}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="28" fill="#4d0f24">${d}</text>`);
  }).join('')).join('');

  const c = ler('cruzanumeros.progresso'), jogados = ler('cruzanumeros.historico')?.length || 0;
  $('p-cruza').textContent = c && (jogados || c.liberado > 1) ? `Você está na fase ${c.liberado}, com ${n(jogados, 'jogo vencido', 'jogos vencidos')}.` : 'Fases sem fim e um desafio novo por dia.';

  const x = ler('professor-cavalo.v1'), partidas = (x?.jogos || []).filter(j => j.nivel), v = partidas.filter(j => j.res === 'v').length;
  $('p-xadrez').textContent = partidas.length ? `Você está no nível ${x.nivel}, com ${n(v, 'vitória', 'vitórias')} em ${n(partidas.length, 'partida', 'partidas')}.` : '10 adversários, do distraído ao imbatível.';
  if (x?.emCurso) $('b-xadrez').textContent = 'Continuar partida';

  const k = ler('caxeta.numeros.v1'), mesa = ler('caxeta.partida.v1');
  $('p-caxeta').textContent = k?.partidas ? `${n(k.vitorias, 'vitória', 'vitórias')} em ${n(k.partidas, 'partida', 'partidas')} de caxeta.` : 'De 2 a 5 na mesa: você e até 4 bots.';
  if (mesa && mesa.campeao === null && mesa.jogadores?.[0]?.vivo && mesa.rodada) $('b-caxeta').textContent = 'Continuar partida';

  const t = ler('truco.numeros.v1'), truco = ler('truco.partida.v1');
  $('p-truco').textContent = t?.partidas ? `${n(t.vitorias, 'vitória', 'vitórias')} em ${n(t.partidas, 'partida', 'partidas')} de truco.` : 'Contra bots que pedem truco e blefam.';
  if (truco && truco.campeao === null && truco.mao) $('b-truco').textContent = 'Continuar partida';

  const pk = ler('poquer.numeros.v1'), poquer = ler('poquer.partida.v1');
  $('p-poquer').textContent = pk?.torneios ? `${n(pk.vitorias, 'torneio ganho', 'torneios ganhos')} de ${n(pk.torneios, 'jogado', 'jogados')}.`
    : pk?.maos ? `${n(pk.maos, 'mão jogada', 'mãos jogadas')} de pôquer.` : 'Nunca jogou? O jogo ensina enquanto você joga.';
  if (poquer && poquer.campeao === null && poquer.mao) $('b-poquer').textContent = 'Continuar partida';

  const pc = ler('paciencia.numeros.v2') || {}, paciencia = ler('paciencia.jogo.v2');
  const pcJogos = [1, 3].reduce((s, k) => s + (pc[k]?.jogos || 0), 0), pcVitorias = [1, 3].reduce((s, k) => s + (pc[k]?.vitorias || 0), 0);
  $('p-paciencia').textContent = pcJogos ? `${n(pcVitorias, 'vitória', 'vitórias')} em ${n(pcJogos, 'jogo', 'jogos')} de paciência.` : 'Arraste, clique, desfaça e peça dica.';
  if (paciencia && paciencia.comecou && !paciencia.fim) $('b-paciencia').textContent = 'Continuar jogo';

  const fc = ler('freecell.numeros.v1'), freecell = ler('freecell.jogo.v1');
  $('p-freecell').textContent = fc?.jogos ? `${n(fc.vitorias, 'vitória', 'vitórias')} em ${n(fc.jogos, 'jogo', 'jogos')} de FreeCell.` : 'Quase todos os jogos têm solução.';
  if (freecell && freecell.comecou && !freecell.fim) $('b-freecell').textContent = 'Continuar jogo';
}
