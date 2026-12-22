// Desenho das cartas (frente e verso), em HTML e SVG. É o mesmo baralho do app de placar
// da Caxeta: papel creme com filete dourado, pintas na posição do baralho de verdade,
// figuras ilustradas e o Joker roxo de chapéu de bobo da corte.
const Desenho = (() => {
  const { JOKER, VALORES, valorDe, naipeDe, nomeCarta, nomeLongo } = Regras;

  // Pintas desenhadas em SVG (alguns aparelhos mostram ♥ e ♦ como emoji).
  const CAMINHOS_NAIPE = [
    'M12 1.5c-2.6 3.7-8.6 7-8.6 11.6 0 2.9 2.2 4.8 4.7 4.8 1.4 0 2.6-.6 3.3-1.5-.3 2.2-1.2 3.9-2.7 5.1h6.6c-1.5-1.2-2.4-2.9-2.7-5.1.7.9 1.9 1.5 3.3 1.5 2.5 0 4.7-1.9 4.7-4.8 0-4.6-6-7.9-8.6-11.6z',
    'M12 21.6S2.4 15.8 2.4 9c0-3.2 2.4-5.6 5.4-5.6 1.9 0 3.4 1 4.2 2.5.8-1.5 2.3-2.5 4.2-2.5 3 0 5.4 2.4 5.4 5.6 0 6.8-9.6 12.6-9.6 12.6z',
    'M12 1.8a4.6 4.6 0 0 0-4.4 6 4.6 4.6 0 1 0 1.6 8.1c.6-.3 1.1-.7 1.5-1.2-.2 2.6-1.2 4.7-2.8 6h8.2c-1.6-1.3-2.6-3.4-2.8-6 .4.5.9.9 1.5 1.2a4.6 4.6 0 1 0 1.6-8.1 4.6 4.6 0 0 0-4.4-6z',
    'M12 1.2 20.4 12 12 22.8 3.6 12z',
  ];
  const naipe = (n, cls = '') => `<svg class="naipe ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${CAMINHOS_NAIPE[n]}" fill="currentColor"/></svg>`;

  // Posição das pintas na carta (em % da carta), como no baralho de verdade.
  const E = 33, D = 67, M = 50;
  const PIPS = {
    2: [[M, 20], [M, 80]],
    3: [[M, 20], [M, 50], [M, 80]],
    4: [[E, 20], [D, 20], [E, 80], [D, 80]],
    5: [[E, 20], [D, 20], [M, 50], [E, 80], [D, 80]],
    6: [[E, 20], [D, 20], [E, 50], [D, 50], [E, 80], [D, 80]],
    7: [[E, 20], [D, 20], [M, 35], [E, 50], [D, 50], [E, 80], [D, 80]],
    8: [[E, 20], [D, 20], [M, 35], [E, 50], [D, 50], [M, 65], [E, 80], [D, 80]],
    9: [[E, 20], [D, 20], [E, 40], [D, 40], [M, 50], [E, 60], [D, 60], [E, 80], [D, 80]],
    10: [[E, 20], [D, 20], [M, 30], [E, 40], [D, 40], [E, 60], [D, 60], [M, 70], [E, 80], [D, 80]],
  };

  const OURO_FIGURA = '#e2a92b';
  // Coroa do rei, tiara da dama e chapéu com pena do valete (nas cartas pequenas).
  const SIMBOLO = {
    13: `<g stroke="currentColor" stroke-width="1" stroke-linejoin="round"><path d="M3 17.5 4.6 7.6 9 11.6 12 4.6 15 11.6 19.4 7.6 21 17.5Z" fill="${OURO_FIGURA}"/><rect x="3" y="17.5" width="18" height="3.2" rx="1" fill="currentColor"/><circle cx="12" cy="4" r="1.5" fill="currentColor"/><circle cx="4.5" cy="7" r="1.2" fill="currentColor"/><circle cx="19.5" cy="7" r="1.2" fill="currentColor"/></g>`,
    12: `<g stroke="currentColor" stroke-width="1" stroke-linejoin="round"><path d="M4 18c0-6 2-8 4-8l2 3 2-6 2 6 2-3c2 0 4 2 4 8Z" fill="${OURO_FIGURA}"/><rect x="4" y="18" width="16" height="2.8" rx="1.4" fill="currentColor"/><circle cx="12" cy="5.6" r="1.7" fill="currentColor"/><circle cx="12" cy="14.6" r="1.3" fill="#fffdf6"/></g>`,
    11: `<g stroke="currentColor" stroke-width="1" stroke-linejoin="round"><path d="M12.6 8.4c1-4 4.2-6.2 8.8-6-2 1.4-4 3.6-5.2 6.2" fill="currentColor"/><path d="M3.5 17c1-6.5 5-9 9.5-9s7 2.5 7.5 7v2Z" fill="${OURO_FIGURA}"/><rect x="3" y="17" width="18" height="3" rx="1.2" fill="currentColor"/></g>`,
  };

  const CHAPEU = `<svg class="joker-chapeu" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#2a1060" stroke-width="1.6" stroke-linejoin="round"><path d="M16 42C10 32 7 23 5 14c10 4 17 14 21 28Z" fill="#ffd56b"/><path d="M24 42c2-14 5-25 8-35 3 10 6 21 8 35Z" fill="#e0455d"/><path d="M38 42c4-14 11-24 21-28-2 9-5 18-11 28Z" fill="#ffd56b"/><circle cx="5" cy="13" r="4" fill="#ffd56b"/><circle cx="32" cy="6" r="4" fill="#ffd56b"/><circle cx="59" cy="13" r="4" fill="#ffd56b"/><rect x="13" y="41" width="38" height="9" rx="3" fill="#e0455d"/></g><circle cx="22" cy="45.5" r="1.7" fill="#ffd56b"/><circle cx="32" cy="45.5" r="1.7" fill="#ffd56b"/><circle cx="42" cy="45.5" r="1.7" fill="#ffd56b"/><path d="M24 55q8 6 16 0" fill="none" stroke="#ffd56b" stroke-width="2" stroke-linecap="round"/></svg>`;

  // As figuras viram imagens (uma vez só), para não repetir o desenho em cada carta.
  const urlFigura = {};
  const figura = (v, n) => {
    const k = `${v}-${n}`;
    if (!urlFigura[k]) urlFigura[k] = 'data:image/svg+xml,' + encodeURIComponent(FIGURAS[k]);
    return urlFigura[k];
  };

  // Miolo da carta (sem a caixa). `pequena`: carta de lista, só canto e uma pinta.
  const cache = new Map();
  function miolo(c, pequena) {
    const k = c * 2 + (pequena ? 1 : 0);
    if (cache.has(k)) return cache.get(k);
    let h;
    if (c === JOKER) {
      const letras = 'J<br>O<br>K<br>E<br>R';
      h = `<span class="joker-canto">${letras}</span><span class="joker-centro">${CHAPEU}</span>` + (pequena ? '' : `<span class="joker-canto baixo">${letras}</span>`);
    } else {
      const v = valorDe(c), n = naipeDe(c);
      const canto = `<span class="carta-valor${v === 10 ? ' dez' : ''}">${VALORES[v - 1]}</span>${naipe(n)}`;
      let centro;
      if (pequena) {
        centro = v >= 11
          ? `<span class="carta-centro figura-mini"><svg class="figura-simbolo" viewBox="0 0 24 24" aria-hidden="true">${SIMBOLO[v]}</svg></span>`
          : `<span class="carta-centro">${naipe(n, 'grande')}</span>`;
      } else if (v === 1) {
        centro = `<span class="carta-centro carta-as"><span class="as-anel"></span>${naipe(n, n === 0 ? 'as espadas' : 'as')}</span>`;
      } else if (v >= 11) {
        centro = `<span class="carta-figura"><img class="figura-arte" src="${figura(v, n)}" alt="" draggable="false"></span>`;
      } else {
        centro = `<span class="carta-pips">${PIPS[v].map(([x, y]) =>
          `<span style="left:${x}%;top:${y}%${y > 50 ? ';transform:translate(-50%,-50%) rotate(180deg)' : ''}">${naipe(n, 'pip')}</span>`).join('')}</span>`;
      }
      h = `<span class="carta-canto">${canto}</span>${centro}` + (pequena ? '' : `<span class="carta-canto baixo">${canto}</span>`);
    }
    cache.set(k, h);
    return h;
  }

  const classeCor = c => (c === JOKER ? 'carta-joker' : naipeDe(c) % 2 ? 'carta-vermelha' : 'carta-preta');

  // Elemento de uma carta virada para cima.
  function carta(c, { pequena = false, coringa = false, vale = null, tag = 'div', classe = '' } = {}) {
    const el = document.createElement(tag);
    el.className = `carta ${classeCor(c)}${pequena ? ' pequena' : ''}${coringa ? ' coringa' : ''}${classe ? ' ' + classe : ''}`;
    el.innerHTML = miolo(c, pequena) +
      (coringa ? '<span class="carta-estrela" aria-hidden="true">★</span>' : '') +
      (vale != null ? `<span class="carta-vale">${nomeCarta(vale)}</span>` : '');
    el.dataset.c = c;
    el.setAttribute('aria-label', nomeLongo(c) + (coringa ? ', coringa' : ''));
    return el;
  }

  // Verso: vinho com losangos dourados e o medalhão da Caxeta.
  function verso({ pequena = false, classe = '' } = {}) {
    const el = document.createElement('div');
    el.className = `carta verso${pequena ? ' pequena' : ''}${classe ? ' ' + classe : ''}`;
    el.innerHTML = '<span class="verso-medalha" aria-hidden="true"></span>';
    return el;
  }

  // Texto com ♠ ♥ ♣ ♦ trocados pelas pintas desenhadas (para mensagens e regras).
  function comNaipes(txt) {
    return txt.replace(/[♠♥♣♦]/g, s => {
      const n = '♠♥♣♦'.indexOf(s);
      return `<svg class="naipe-txt ${n % 2 ? 'vermelho' : ''}" viewBox="0 0 24 24" aria-label="${Regras.NOMES_NAIPES[n]}"><path d="${CAMINHOS_NAIPE[n]}" fill="currentColor"/></svg>`;
    });
  }

  // Nome curto de carta já com a pinta desenhada.
  const nome = c => comNaipes(nomeCarta(c));

  return { carta, verso, comNaipes, nome, naipe, CAMINHOS_NAIPE };
})();
