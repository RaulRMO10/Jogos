// O treinador: compara o lance jogado com a análise do motor e explica em português.
// Só regras puras aqui, sem tela, para poder ser testado à parte.
const Analise = (Chess => {
  const VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NOME = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' };
  const FEM = { r: 1, q: 1 };
  const LETRA = { K: 'R', Q: 'D', R: 'T', B: 'B', N: 'C' };
  // "Melhor lance" é só para a primeira escolha do motor. O resto diz qual era o melhor.
  const CLASSES = {
    teoria: { nome: 'Teoria', cor: '#6b4a8f', sinal: 'T' }, melhor: { nome: 'Melhor lance', cor: '#17804d', sinal: '★' },
    otimo: { nome: 'Muito bom', cor: '#3f7d2e', sinal: '✓' }, bom: { nome: 'Aceitável', cor: '#54678c', sinal: '=' }, unico: { nome: 'Forçado', cor: '#54678c', sinal: '1' },
    imprecisao: { nome: 'Imprecisão', cor: '#8f6200', sinal: '?!' }, erro: { nome: 'Erro', cor: '#b84e00', sinal: '?' }, grave: { nome: 'Erro grave', cor: '#c21f3a', sinal: '??' },
  };
  const outra = c => (c === 'w' ? 'b' : 'w');
  const pt = san => san.replace(/[KQRBN]/g, l => LETRA[l]);
  const o = (p, art = true) => (art ? (FEM[p] ? 'a ' : 'o ') : '') + NOME[p];
  const seu = p => (FEM[p] ? 'sua ' : 'seu ') + NOME[p];
  const do_ = p => (FEM[p] ? 'da ' : 'do ') + NOME[p];
  const junta = v => (v.length < 2 ? v[0] || '' : v.slice(0, -1).join(', ') + ' e ' + v.at(-1));
  const frase = t => t.charAt(0).toUpperCase() + t.slice(1);
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  // ---------- números ----------
  // Chance de vitória (0 a 100) a partir da avaliação, com a curva usada pelo Lichess.
  const chance = a => (a.mate != null ? (a.mate > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * a.cp)) - 1));
  const vira = a => (a.mate != null ? { mate: -a.mate, cp: null } : { cp: -a.cp, mate: null });
  const precisaoLance = perda => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * perda) - 3.1669));
  function precisao(perdas) {
    if (!perdas.length) return null;
    const v = perdas.map(precisaoLance), media = v.reduce((a, b) => a + b, 0) / v.length, harm = v.length / v.reduce((a, b) => a + 1 / Math.max(b, 1), 0);
    return Math.round((media + harm) / 2);
  }
  function classe(perda, melhor, livro) {
    if (livro && perda <= 3) return 'teoria';
    return melhor ? 'melhor' : perda <= 2 ? 'otimo' : perda <= 5 ? 'bom' : perda <= 10 ? 'imprecisao' : perda <= 20 ? 'erro' : 'grave';
  }
  // Avaliação em centésimos de peão, com o mate valendo 15 peões, para comparar tudo na mesma régua.
  const TETO = 1500;
  const regua = a => (a.mate != null ? (a.mate > 0 ? TETO : -TETO) : Math.max(-TETO, Math.min(TETO, a.cp)));
  const num = v => (Math.round(v * 10) / 10 === 0 ? '0,0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ','));
  // Em português: "+1,1", "−0,4", "mate em 3" (a favor) ou "leva mate em 3".
  const aval = a => (a.mate != null ? (a.mate > 0 ? `mate em ${a.mate}` : a.mate < 0 ? `leva mate em ${-a.mate}` : 'mate') : num(a.cp / 100));
  // Quanto o lance custou, em pontos de chance de vitória. Com a partida já decidida a chance quase não
  // se mexe, então quem joga fora vantagem de peões também paga, até o tamanho de uma imprecisão.
  function custo(topo, agora) {
    const cp = Math.max(0, regua(topo) - regua(agora));
    let p = Math.max(0, chance(topo) - chance(agora), Math.min(10, cp / 40));
    if (topo.mate > 0 && topo.mate <= 5 && !(agora.mate > 0)) p = Math.max(p, topo.mate === 1 ? 12 : 6); // tinha mate e deixou passar
    if (topo.mate > 0 && agora.mate > 0) p = Math.max(p, Math.min(5, 2 * (agora.mate - topo.mate + 1))); // mate mais demorado
    if (topo.mate < 0 && agora.mate < 0) p = Math.max(p, Math.min(5, 2 * (agora.mate - topo.mate))); // apressou o próprio mate
    return { perda: p, cp };
  }

  // ---------- leitura do tabuleiro ----------
  const joga = (fen, uci) => { const c = new Chess(fen); let m = null; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { /* linha cortada */ } return m && { c, m }; };
  // A mesma posição com a vez trocada, para perguntar "e se fosse a vez dele?"
  function passaVez(fen) {
    const p = fen.split(' ');
    p[1] = outra(p[1]); p[3] = '-';
    try { const c = new Chess(p.join(' ')); return c.isAttacked(reiDe(c, outra(p[1])), p[1]) ? null : c; } catch { return null; }
  }
  const todas = (c, cor) => c.board().flat().filter(x => x && (!cor || x.color === cor));
  const reiDe = (c, cor) => todas(c, cor).find(x => x.type === 'k').square;

  // As funções de lances "completas" da biblioteca montam texto e FEN de cada lance e são lentas.
  // Para as contas usamos a geração interna dela, que só devolve de onde, para onde e o que captura.
  const indice = casa => (8 - casa[1]) * 16 + casa.charCodeAt(0) - 97;
  const casaDe = i => String.fromCharCode(97 + (i & 15)) + (8 - (i >> 4));
  // Quanto quem joga ganha capturando em "casa", já contando as recapturas.
  function ganho(c, casa) {
    const alvo = typeof casa === 'number' ? casa : indice(casa);
    let v = null;
    for (const m of c._moves({ legal: true })) if (m.to === alvo && m.captured && (!v || VALOR[m.piece] < VALOR[v.piece])) v = m;
    if (!v) return 0;
    c._makeMove(v);
    const g = VALOR[v.captured] + (v.promotion ? VALOR[v.promotion] - 1 : 0) - Math.max(0, ganho(c, alvo));
    c._undoMove();
    return g;
  }
  // Peças que quem joga pode ganhar agora, da mais valiosa para a menos.
  function alvos(c) {
    const casas = new Map();
    for (const m of c._moves({ legal: true })) if (m.captured) casas.set(m.to, m.captured);
    return [...casas].map(([i, type]) => ({ square: casaDe(i), type, color: outra(c.turn()), ganho: ganho(c, i) })).filter(x => x.ganho > 0).sort((a, b) => b.ganho - a.ganho);
  }
  // Um lance que dá mate agora, se houver.
  function mateEmUm(c) {
    for (const m of c._moves({ legal: true })) {
      c._makeMove(m);
      const fim = c.isCheckmate();
      c._undoMove();
      if (fim) { const r = c.move({ from: casaDe(m.from), to: casaDe(m.to), promotion: m.promotion }); c.undo(); return r; }
    }
    return null;
  }
  const defendida = (c, casa, cor) => c.attackers(casa, cor).length > 0;

  // Peças valiosas que a peça em "casa" ataca ao mesmo tempo.
  function garfo(c, casa) {
    const p = c.get(casa), inim = outra(p.color);
    const v = todas(c, inim).filter(x => c.attackers(x.square, p.color).includes(casa) && (x.type === 'k' || VALOR[x.type] > VALOR[p.type] || (!defendida(c, x.square, inim) && VALOR[x.type] >= 3)));
    return v.length > 1 ? v.sort((a, b) => (b.type === 'k' ? 99 : VALOR[b.type]) - (a.type === 'k' ? 99 : VALOR[a.type])) : null;
  }
  // Cravada: uma peça inimiga entre a minha e outra mais valiosa dela.
  function cravada(c, casa) {
    const p = c.get(casa), dirs = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
    const ds = p.type === 'q' ? [...dirs.b, ...dirs.r] : dirs[p.type];
    if (!ds) return null;
    for (const [dx, dy] of ds) {
      let x = casa.charCodeAt(0) + dx, y = +casa[1] + dy, frente = null;
      while (x >= 97 && x <= 104 && y >= 1 && y <= 8) {
        const q = c.get(String.fromCharCode(x) + y);
        if (q) {
          if (q.color === p.color) break;
          if (!frente) { if (q.type === 'k' || q.type === 'p') break; frente = { ...q, square: String.fromCharCode(x) + y }; } else {
            if (q.type === 'k' || (q.type === 'q' && VALOR[frente.type] < 9 && VALOR[p.type] < 9)) return { frente, atras: q };
            break;
          }
        }
        x += dx; y += dy;
      }
    }
    return null;
  }
  const saldo = (c, cor) => todas(c).reduce((s, x) => s + VALOR[x.type] * (x.color === cor ? 1 : -1), 0);
  // Material no fim da linha do motor. Só conta posições em que a última captura não pode ser retomada com lucro.
  function saldoLinha(fen, pv, cor) {
    const c = new Chess(fen);
    let s = saldo(c, cor);
    for (const u of pv.slice(0, 9)) {
      let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
      if (ganho(c, m.to) <= 0) s = saldo(c, cor);
    }
    return s;
  }
  function etapa(fen) {
    const c = new Chess(fen), pecas = todas(c).filter(x => !'kp'.includes(x.type)), n = +fen.split(' ')[5];
    if (pecas.reduce((s, x) => s + VALOR[x.type], 0) <= 26) return 'final';
    return n <= 10 ? 'abertura' : 'meio-jogo';
  }
  const paradas = (c, cor) => todas(c, cor).filter(x => 'nb'.includes(x.type) && x.square[1] === (cor === 'w' ? '1' : '8')).length;
  const colunaAberta = (c, f, cor) => { const p = todas(c).filter(x => x.type === 'p' && x.square[0] === f); return !p.length ? 'aberta' : p.every(x => x.color !== cor) ? 'semiaberta' : ''; };
  function passado(c, casa, cor) {
    const f = casa.charCodeAt(0), r = +casa[1];
    return !todas(c, outra(cor)).some(x => x.type === 'p' && Math.abs(x.square.charCodeAt(0) - f) < 2 && (cor === 'w' ? +x.square[1] > r : +x.square[1] < r));
  }

  // ---------- o porquê de um lance ----------
  // Lista de razões, da mais importante para a menos. "ultimo" é o lance anterior do adversário.
  function motivos(fen, uci, ultimo) {
    const r = joga(fen, uci);
    if (!r) return [];
    const { c, m } = r, a = new Chess(fen), eu = m.color, ele = outra(eu), v = [], ab = etapa(fen) === 'abertura', final = etapa(fen) === 'final';
    if (c.isCheckmate()) return ['dá xeque-mate'];
    const vezDele = passaVez(fen), ameacasAntes = vezDele ? alvos(vezDele) : [];
    if (m.promotion) v.push(`promove o peão a ${NOME[m.promotion]}`);
    if (m.captured) {
      const g = ganho(a, m.to);
      if (ultimo?.captured && ultimo.to === m.to) v.push(`retoma em ${m.to}`);
      else if (!defendida(a, m.to, ele)) v.push(`ganha ${o(m.captured)} de ${m.to}, que estava sem defesa`);
      else if (VALOR[m.captured] - VALOR[m.piece] > 0) v.push(`troca ${seu(m.piece)} por ${FEM[m.captured] ? 'uma ' : 'um '}${NOME[m.captured]}, que vale mais`);
      else if (g > 0) v.push(`ganha material em ${m.to}`);
      else if (VALOR[m.captured] === VALOR[m.piece]) v.push(`troca ${m.piece === m.captured ? (FEM[m.piece] ? 'as ' : 'os ') + NOME[m.piece].replace(/ão$/, 'õe') + 's' : `${o(m.piece)} pelo ${NOME[m.captured]}`} em ${m.to}`);
      else v.push(`captura ${o(m.captured)} de ${m.to}`);
    }
    if (m.isKingsideCastle() || m.isQueensideCastle()) v.push('põe o rei em segurança e traz a torre para o jogo');
    const f = garfo(c, m.to), seguro = ganho(c, m.to) <= 0;
    if (f && seguro) v.push(`faz um garfo, atacando ${junta(f.slice(0, 3).map(x => `${o(x.type)}${x.type === 'k' ? '' : ' de ' + x.square}`))}`);
    const k = cravada(c, m.to);
    if (k && seguro && !(cravada(a, m.from)?.frente.square === k.frente.square)) v.push(`crava ${o(k.frente.type)} de ${k.frente.square} contra ${o(k.atras.type)}`);
    const salvo = ameacasAntes.find(x => x.square === m.from);
    if (salvo && seguro && !m.captured) v.push(`tira ${seu(m.piece)} do perigo`);
    // Mate que o adversário ameaçava em um lance e deixou de existir.
    const mateDele = vezDele && mateEmUm(vezDele);
    if (mateDele && !mateEmUm(c)) v.push(`impede o mate com ${pt(mateDele.san)}`);
    const depois = alvos(c).map(x => x.square), protege = ameacasAntes.find(x => x.square !== m.from && x.square !== m.to && !depois.includes(x.square));
    if (protege && !c.inCheck()) v.push(`protege ${o(protege.type)} de ${protege.square}`);
    const minhaVez = c.inCheck() ? null : passaVez(c.fen()), ja = new Set(alvos(a).map(x => x.square));
    if (minhaVez && !f) {
      const mate = mateEmUm(minhaVez), am = alvos(minhaVez).find(x => !ja.has(x.square) && (x.ganho >= 2 || x.type === 'p'));
      if (mate) v.push(`ameaça mate com ${pt(mate.san)}`); else if (am) v.push(`ataca ${o(am.type)} de ${am.square}`);
    }
    if (c.inCheck() && !f) v.push('dá xeque');
    if (ab && 'nb'.includes(m.piece) && m.from[1] === (eu === 'w' ? '1' : '8') && !m.captured) v.push(`desenvolve ${o(m.piece)}`);
    if (m.piece === 'p' && !m.captured && ['d4', 'e4', 'd5', 'e5'].includes(m.to)) v.push(defendida(a, m.to, ele) || ab ? 'disputa o centro' : 'ganha espaço no centro');
    else if (m.piece === 'p' && ab && ['c4', 'c5'].includes(m.to)) v.push('pressiona o centro pelo lado');
    if (m.piece === 'r') { const t = colunaAberta(c, m.to[0], eu); if (t && m.from[0] !== m.to[0]) v.push(`coloca a torre na coluna ${t} ${m.to[0]}`); if (m.to[1] === (eu === 'w' ? '7' : '2')) v.push(`invade a ${m.to[1]}ª fileira`); }
    if (m.piece === 'p' && !ab && passado(c, m.to, eu)) v.push('avança o peão passado');
    if (final && m.piece === 'k' && !v.length) v.push('ativa o rei, que no final vira peça de ataque');
    return [...new Set(v)];
  }

  // Tropeços de princípio, para quando o erro não perde material na hora.
  function principio(fen, m, historico) {
    const c = new Chess(fen), eu = m.color, ab = etapa(fen) === 'abertura', par = paradas(c, eu);
    if (ab) {
      if (m.piece === 'k' && !/^O/.test(m.san) && /[KQkq]/.test(fen.split(' ')[2])) return 'Mexer o rei agora tira o seu direito de rocar.';
      if (m.piece === 'q' && par >= 3) return 'A dama saiu cedo demais: ela vira alvo e você perde tempo fugindo. Desenvolva cavalos e bispos primeiro.';
      const ant = historico.filter(x => x.color === eu).at(-1);
      if (ant && ant.to === m.from && !m.captured && m.piece !== 'p' && par >= 2) return `Você mexeu a mesma peça duas vezes seguidas e ainda tem ${plural(par, 'peça menor parada', 'peças menores paradas')} em casa.`;
      if (m.piece === 'p' && 'ah'.includes(m.to[0]) && par >= 2) return 'Lance de peão na lateral ajuda pouco na abertura. Use o tempo para desenvolver.';
      if (m.piece === 'p' && m.from[0] === 'f' && par >= 2) return 'Avançar o peão f cedo enfraquece as diagonais do seu rei.';
      if (m.piece === 'n' && 'ah'.includes(m.to[0])) return 'Cavalo na borda controla metade das casas. No centro ele rende muito mais.';
    }
    const rei = reiDe(c, eu);
    if (m.piece === 'p' && !ab && etapa(fen) !== 'final' && Math.abs(m.from.charCodeAt(0) - rei.charCodeAt(0)) < 2 && rei[1] === (eu === 'w' ? '1' : '8')) return 'Esse avanço abre a guarda do seu rei. Peões não voltam.';
    return '';
  }

  // ---------- o veredito ----------
  // antes e depois: { fen, linhas: [{ cp|mate, pv }] }, sempre do ponto de vista de quem joga naquela posição.
  // "textos" diz o que o lance fez ou onde ele falha, sem entregar o melhor; "resposta" entrega.
  function avaliar({ antes, depois, uci, historico = [], livro = false }) {
    const r = joga(antes.fen, uci), m = r.m, eu = m.color, topo = antes.linhas[0], melhorUci = topo.pv[0];
    const acabou = r.c.isCheckmate() ? { mate: 1 } : r.c.isDraw() || r.c.isStalemate() ? { cp: 0, mate: null } : null;
    const agora = acabou || vira(depois.linhas[0]), igual = melhorUci === uci || r.c.isCheckmate(), forcado = new Chess(antes.fen)._moves({ legal: true }).length === 1;
    const { perda, cp } = igual ? { perda: 0, cp: 0 } : custo(topo, agora);
    const cl = forcado ? 'unico' : classe(perda, igual, livro), melhor = joga(antes.fen, melhorUci).m, ultimo = historico.at(-1);
    const textos = [], temas = [], pq = igual ? [] : motivos(antes.fen, melhorUci, ultimo), M = pt(melhor.san);
    let resposta = '';

    if (perda <= 5) {
      const porque = motivos(antes.fen, uci, ultimo);
      if (r.c.isCheckmate()) textos.push('Xeque-mate!');
      else if (forcado) textos.push('Era o único lance permitido.');
      else if (porque.length) textos.push(`${pt(m.san)} ${junta(porque.slice(0, 2))}.`);
      else textos.push(cl === 'melhor' ? 'Era o lance mais preciso da posição.' : 'Mantém a posição em ordem.');
      if (!igual) {
        const jaMate = topo.mate > 0 && agora.mate > 0 && agora.mate >= topo.mate;
        resposta = jaMate ? `Ainda é mate, só que mais demorado. O mais rápido era ${M}.` : perda > 2 ? `O melhor era ${M}${pq.length ? `, que ${pq[0]}` : ''}.`
          : cp < 10 ? `Vale o mesmo que ${M}, a primeira escolha do computador.` : `O melhor era ${M}, por pouco (${(cp / 100).toFixed(1).replace('.', ',')}).`;
        if (cl === 'teoria' && cp < 15) resposta = '';
      }
    } else {
      const d = !acabou && depois.linhas[0], resp = d && d.pv[0] ? joga(depois.fen, d.pv[0]) : null, base = saldo(new Chess(antes.fen), eu);
      if (r.c.isStalemate()) { textos.push('Afogou o rei: sem lance e sem xeque, a partida empata.'); temas.push('afogamento'); }
      else if (acabou) { textos.push('Isso termina em empate, e você estava melhor.'); temas.push('empate'); }
      else if (d.mate > 0 && d.mate <= 6) { textos.push(d.mate === 1 ? `Permite mate na hora com ${pt(resp.m.san)}.` : `Permite mate forçado em ${d.mate}, começando com ${pt(resp.m.san)}.`); temas.push('mate sofrido'); }
      else if (resp) {
        const s = pt(resp.m.san), x = resp.m, g = x.captured ? ganho(new Chess(depois.fen), x.to) : 0, f = garfo(resp.c, x.to);
        const pv = passaVez(antes.fen), jaAmeacado = pv && alvos(pv).some(y => y.square === x.to), pagou = m.captured && x.to === m.to ? VALOR[m.captured] : 0;
        if (g > pagou && x.to === m.to) {
          textos.push(pagou ? `A troca em ${m.to} sai cara: você entrega ${seu(m.piece)} por ${FEM[m.captured] ? 'uma' : 'um'} ${NOME[m.captured]}.`
            : `${frase(seu(m.piece))} em ${m.to} pode ser capturad${FEM[m.piece] ? 'a' : 'o'} com ${s}${defendida(r.c, x.to, eu) ? ', e a troca sai cara para você' : ', e não há quem retome'}.`);
          temas.push('peça pendurada');
        } else if (g > 0 && x.to !== m.to) {
          const guarda = new Chess(antes.fen).attackers(x.to, eu).includes(m.from);
          textos.push(jaAmeacado ? `${frase(seu(x.captured))} de ${x.to} já estava sob ataque, e o lance não resolveu: vem ${s}.` : `Deixa ${seu(x.captured)} de ${x.to} no alvo de ${s}.` + (guarda ? ` Era ${o(m.piece)} de ${m.from} que ${FEM[x.captured] ? 'a' : 'o'} defendia.` : ''));
          temas.push(jaAmeacado ? 'ameaça ignorada' : 'peça pendurada');
        } else if (f && ganho(resp.c, x.to) <= 0) {
          textos.push(`Permite o garfo ${s}, que ataca ${junta(f.slice(0, 3).map(y => (y.type === 'k' ? 'seu rei' : `${seu(y.type)} de ${y.square}`)))}.`); temas.push('garfo sofrido');
        } else if (base - saldoLinha(depois.fen, d.pv, eu) >= 1) { textos.push(`Depois de ${s}, você acaba perdendo material.`); temas.push('perda de material'); }
      }
      if (topo.mate > 0 && topo.mate <= 5 && !(agora.mate > 0)) {
        textos.push(topo.mate === 1 ? 'Havia mate na hora!' : `Havia mate em ${topo.mate}.`); temas.push('mate perdido');
        resposta = topo.mate === 1 ? `O mate era ${M}.` : `O caminho começa com ${M}.`;
      } else {
        if (!textos.length) {
          const p = principio(antes.fen, m, historico);
          if (saldoLinha(antes.fen, topo.pv, eu) - base >= 1) { textos.push('Você podia ganhar material aqui.'); temas.push('ganho perdido'); }
          else if (p) { textos.push(p); temas.push('princípio de abertura'); }
          else textos.push(`Esse lance piora ${perda > 10 ? 'bastante' : 'um pouco'} a sua posição.`);
        }
        resposta = `O melhor era ${M}${pq.length ? `: ${junta(pq.slice(0, 2))}` : ''}.`;
      }
      if (chance(agora) >= 88) textos.push('Você continua ganhando, mas jogou vantagem fora.');
      else if (chance(topo) <= 12) textos.push('A posição já era difícil.');
      if (!temas.length) temas.push('posição');
    }
    return { classe: cl, perda: +perda.toFixed(1), cp, san: m.san, uci, melhor: melhorUci, melhorSan: melhor.san, igual, textos, resposta, temas, etapa: etapa(antes.fen), avaliacao: agora, topo: { cp: topo.cp ?? null, mate: topo.mate ?? null }, linha: topo.pv.slice(0, 7) };
  }

  // Os números lado a lado: como ficou e como ficaria.
  const conta = v => (!v.topo || v.igual || v.classe === 'unico' || v.cp < 10 ? '' : `Com o seu: ${aval(v.avaliacao)}. Com o melhor: ${aval(v.topo)}.`);
  // Transforma a linha do motor em passos [{ uci, san, fen, m }].
  function passos(fen, pv, n = 99) {
    const c = new Chess(fen), v = [];
    for (const u of pv.slice(0, n)) { let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } v.push({ uci: u, san: m.san, fen: c.fen(), m }); }
    return v;
  }
  // "12. Cf3 Cc6 13. Bb5"
  function emTexto(fen, pv, n) {
    let k = +fen.split(' ')[5], w = fen.split(' ')[1] === 'w';
    return passos(fen, pv, n).map((p, i) => { const t = (w ? `${k}. ` : i ? '' : `${k}... `) + pt(p.san); if (!w) k++; w = !w; return t; }).join(' ');
  }

  // Dica em três degraus: ideia, peça, lance.
  function dica(fen, linhas, degrau, ultimo) {
    const u = linhas[0].pv[0], { m } = joga(fen, u), pq = motivos(fen, u, ultimo), t = pq[0] || '';
    if (degrau === 1) {
      const ideia = linhas[0].mate > 0 && linhas[0].mate <= 5 ? `Há mate forçado em ${linhas[0].mate}. Procure os xeques.`
        : /^ganha|vale mais/.test(t) ? 'Há material para ganhar. Veja quais peças dele estão mal defendidas.'
        : /garfo/.test(t) ? 'Procure um lance que ataque duas peças ao mesmo tempo.' : /^crava/.test(t) ? 'Procure peças dele alinhadas com outra mais valiosa.'
        : /mate com|perigo|protege/.test(t) ? 'Primeiro cuide da defesa: o que ele está ameaçando?'
        : /desenvolve|segurança/.test(t) ? 'Nada urgente. Traga mais uma peça para o jogo ou proteja o rei.'
        : /centro/.test(t) ? 'Olhe para o centro do tabuleiro.' : 'Sem golpe à vista. Melhore a sua peça menos ativa.';
      return { texto: ideia };
    }
    if (degrau === 2) return { texto: `O lance é com ${o(m.piece)} de ${m.from}.`, casa: m.from };
    return { texto: `${pt(m.san)}${pq.length ? ': ' + junta(pq.slice(0, 2)) : ''}.`, seta: [m.from, m.to] };
  }

  return { VALOR, NOME, CLASSES, pt, o, junta, frase, chance, vira, precisao, passaVez, classe, custo, aval, conta, passos, emTexto, joga, motivos, avaliar, dica, etapa, ganho, alvos };
})(typeof module !== 'undefined' ? require(process.env.CHESS_JS).Chess : window.Chess);
if (typeof module !== 'undefined') module.exports = Analise;
