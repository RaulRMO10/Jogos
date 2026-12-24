// Bingo: as cartelas, as bolas e quem fechou. Usado pela mesa (o PC) e pelo celular.
const Bingo = (() => {
  const sorte = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = sorte(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const faixa = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const MODOS = {
    75: { bolas: 75, nome: '75 bolas', cartela: 'B-I-N-G-O, 5 por 5, com o meio livre' },
    90: { bolas: 90, nome: '90 bolas', cartela: 'de salão: 3 linhas com 5 números cada' },
  };
  const COR75 = ['#2d7be0', '#e5484d', '#8e4ec6', '#1f9d5c', '#ec7f00'];
  const COR90 = ['#2d7be0', '#e5484d', '#8e4ec6', '#1f9d5c', '#ec7f00', '#0f9fb3', '#d6409f', '#7a8a12', '#c2410c'];
  const coluna = (n, modo) => (modo === 75 ? Math.floor((n - 1) / 15) : n === 90 ? 8 : Math.floor(n / 10));
  const cor = (n, modo) => (modo === 75 ? COR75 : COR90)[coluna(n, modo)];
  const letra = (n, modo) => (modo === 75 ? 'BINGO'[coluna(n, modo)] : '');
  let seq = 0;
  const novoId = () => Date.now().toString(36).slice(-5) + (seq++).toString(36) + sorte(46656).toString(36);

  // 75 bolas: 5 colunas (B de 1 a 15, I de 16 a 30, N, G, O), cinco números por coluna, o meio livre.
  function cartela75() {
    const cols = [0, 1, 2, 3, 4].map(c => embaralhar(faixa(c * 15 + 1, c * 15 + 15)).slice(0, 5).sort((a, b) => a - b));
    const nums = Array.from({ length: 25 }, (_, i) => cols[i % 5][Math.floor(i / 5)]);
    nums[12] = 0;
    return { id: novoId(), modo: 75, nums };
  }
  // 90 bolas: 3 linhas de 9 colunas, 5 números por linha; cada coluna é uma dezena (1 a 9, 10 a 19... 80 a 90), de cima para baixo em ordem.
  function cartela90() {
    const fx = c => (c === 0 ? faixa(1, 9) : c === 8 ? faixa(80, 90) : faixa(c * 10, c * 10 + 9));
    for (;;) {
      const conta = Array(9).fill(1);
      for (let resto = 6; resto;) { const c = sorte(9); if (conta[c] < 3) { conta[c]++; resto--; } }
      const grade = [0, 1, 2].map(() => Array(9).fill(false)), porLinha = [0, 0, 0];
      for (const c of embaralhar(faixa(0, 8)).sort((a, b) => conta[b] - conta[a])) {
        for (const l of embaralhar([0, 1, 2]).sort((a, b) => porLinha[a] - porLinha[b]).slice(0, conta[c])) { grade[l][c] = true; porLinha[l]++; }
      }
      if (porLinha.some(q => q !== 5)) continue;
      const nums = Array(27).fill(null);
      for (let c = 0; c < 9; c++) {
        const ns = embaralhar(fx(c)).slice(0, conta[c]).sort((a, b) => a - b);
        let k = 0;
        for (let l = 0; l < 3; l++) if (grade[l][c]) nums[l * 9 + c] = ns[k++];
      }
      return { id: novoId(), modo: 90, nums };
    }
  }
  const cartela = modo => (modo === 75 ? cartela75() : cartela90());

  // As linhas que valem a quina: na de 75, linhas, colunas e as duas diagonais; na de 90, as três linhas.
  function linhas(c) {
    if (c.modo === 75) {
      const L = [];
      for (let r = 0; r < 5; r++) L.push([0, 1, 2, 3, 4].map(k => r * 5 + k));
      for (let k = 0; k < 5; k++) L.push([0, 1, 2, 3, 4].map(r => r * 5 + k));
      L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
      return L;
    }
    return [0, 1, 2].map(r => faixa(0, 8).map(k => r * 9 + k).filter(i => c.nums[i] !== null));
  }
  const marcada = (c, i, marc) => c.nums[i] === 0 || marc.has(c.nums[i]);
  // Quantos faltam para a quina (a linha mais perto) e para a cartela cheia.
  function falta(c, marc) {
    return { quina: Math.min(...linhas(c).map(L => L.filter(i => !marcada(c, i, marc)).length)), cheia: c.nums.filter(n => n && !marc.has(n)).length };
  }
  // As casas que fecharam o prêmio (para acender na tela), ou null.
  function fechou(c, marc, etapa) {
    if (etapa === 0) return linhas(c).find(L => L.every(i => marcada(c, i, marc))) || null;
    const todas = c.nums.map((n, i) => i).filter(i => c.nums[i] !== null);
    return todas.every(i => marcada(c, i, marc)) ? todas : null;
  }
  // Quanto falta, dito para gente.
  const faltaTexto = f => (f === 1 ? 'falta 1 número' : `faltam ${f} números`);
  // Atualiza uma cartela já desenhada, sem redesenhar (assim só o carimbo novo anima): as marcas, os números que já saíram
  // e ainda não foram marcados, a bola da vez piscando, a linha acesa e o selo de quanto falta (no .uma em volta, se houver).
  function pintar(el, c, marc, { saiu = new Set(), ult = 0, viva = true, et = 0, acesas = [], ganhou = false } = {}) {
    const acende = new Set(acesas);
    el.querySelectorAll('.n').forEach((b, i) => {
      const n = c.nums[i];
      if (n) {
        const m = marc.has(n);
        b.classList.toggle('marcada', m);
        if (b.tagName === 'BUTTON' && b.getAttribute('aria-pressed') !== String(m)) b.setAttribute('aria-pressed', m);
        b.classList.toggle('saiu', viva && !m && saiu.has(n));
        b.classList.toggle('agora', viva && !m && n === ult);
      }
      b.classList.toggle('linha', acende.has(i));
    });
    const f = falta(c, marc)[et ? 'cheia' : 'quina'];
    el.classList.toggle('fechada', viva && f === 0);
    const selo = el.parentElement?.querySelector(':scope > .falta');
    if (selo) {
      // Só escreve o que mudou: reescrever igual a cada bola faz o navegador refazer a página à toa.
      const texto = ganhou ? 'Ganhou!' : f === 0 ? 'Fechou!' : f === 1 ? 'Falta 1!' : `Faltam ${f}`;
      const cls = 'falta' + (ganhou || f === 0 ? ' fechou' : f === 1 ? ' quente' : '');
      if (selo.hidden !== !viva) selo.hidden = !viva;
      if (selo.textContent !== texto) selo.textContent = texto;
      if (selo.className !== cls) selo.className = cls;
    }
  }
  // As regras da rodada, escolhidas no PC antes de começar: se a quina vale e quantas cartelas cheias são premiadas (0 = até acabarem as bolas).
  function regrasTexto({ quina = true, cheias = 1 } = {}) {
    if (!cheias) return quina ? 'Vale a quina, e depois toda cartela cheia ganha, até acabarem as bolas.' : 'Sem quina: toda cartela cheia ganha, até acabarem as bolas.';
    const cheia = cheias === 1 ? 'a cartela cheia' : `${cheias} prêmios de cartela cheia`;
    return quina ? `Vale a quina e depois ${cheia}.` : `Sem quina: vale só ${cheia}.`;
  }
  // As últimas bolas (a mais nova primeiro). Com uma bola nova, ela entra rolando na frente e as outras andam um lugar, deslizando;
  // nada é refeito do zero (era isso que fazia a fileira inteira "pular" a cada bola).
  function ultimas(ul, nums, html) {
    const tem = [...ul.children].map(li => +li.dataset.n);
    if (tem.join() === nums.join()) return;
    if (nums.length && tem.length && tem.slice(0, nums.length - 1).join() === nums.slice(1).join()) {
      const antes = new Map([...ul.children].map(li => [li, li.getBoundingClientRect().left]));
      const li = document.createElement('li');
      li.dataset.n = nums[0]; li.className = 'nova'; li.innerHTML = html(nums[0]);
      ul.prepend(li);
      while (ul.children.length > nums.length) ul.lastElementChild.remove();
      for (const [el, x] of antes) if (el.isConnected) { const dx = x - el.getBoundingClientRect().left; if (dx) el.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' }); }
    } else ul.innerHTML = nums.map(n => `<li data-n="${n}">${html(n)}</li>`).join('');
  }
  const PREMIOS = [{ nome: 'Quina', grito: 'Quina!', explica: 'uma linha inteira' }, { nome: 'Cartela cheia', grito: 'Bingo!', explica: 'todos os números da cartela' }];

  // A cartela desenhada (no PC e no celular). marc: números marcados; acesas: casas para acender (a linha que fechou).
  function desenhar(c, { marc = new Set(), acesas = [], toca = true, dono = '' } = {}) {
    const acende = new Set(acesas);
    const casa = (n, i) => {
      if (n === null) return '<span class="n vazio"></span>';
      if (n === 0) return `<span class="n livre${acende.has(i) ? ' linha' : ''}" aria-label="Livre"><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg></span>`;
      const m = marc.has(n), tag = toca ? 'button' : 'span';
      return `<${tag} class="n${m ? ' marcada' : ''}${acende.has(i) ? ' linha' : ''}" data-n="${n}" style="--c:${cor(n, c.modo)};--g:${(n * 47) % 50 - 25}deg"${toca ? ` aria-pressed="${m}"` : ''}>${n}</${tag}>`;
    };
    const cab = c.modo === 75 ? `<div class="cab">${[...'BINGO'].map((l, k) => `<i style="--c:${COR75[k]}">${l}</i>`).join('')}</div>` : `<div class="cab cab90"><span>${dono || 'Cartela'}</span><small>90 bolas</small></div>`;
    return `<div class="cartela c${c.modo}" data-id="${c.id}">${cab}<div class="numeros">${c.nums.map(casa).join('')}</div></div>`;
  }

  // O navegador prepara cada efeito visual (degradês, sombras, brilhos, carimbos) na primeira vez que ele aparece,
  // e era essa preparação que engasgava a primeira bola da noite. Aqui tudo aparece uma vez, quase invisível, antes do jogo.
  function aquecer(modo, extra = '') {
    if (aquecer.feito) return;
    aquecer.feito = true;
    const c = cartela(modo), d = document.createElement('div');
    d.setAttribute('aria-hidden', 'true'); d.inert = true;
    d.style.cssText = 'position:fixed;left:0;top:0;width:min(100vw,660px);opacity:.01;pointer-events:none;z-index:2147483647;display:flex;flex-wrap:wrap;align-items:start;gap:6px';
    d.innerHTML = `<div class="uma" style="position:relative;width:300px"><span class="falta quente">Falta 1!</span>${desenhar(c, { marc: new Set(c.nums.filter(Boolean).slice(0, 6)), acesas: [0, 1, 2], toca: false })}</div><span class="falta fechou" style="position:static">Fechou!</span>${extra}`;
    const casas = d.querySelectorAll('.cartela .n:not(.vazio):not(.livre):not(.marcada)');
    casas[0]?.classList.add('saiu'); casas[1]?.classList.add('agora');
    document.body.append(d);
    setTimeout(() => d.remove(), 1600);
  }

  return { MODOS, PREMIOS, regrasTexto, ultimas, aquecer, cartela, linhas, falta, faltaTexto, fechou, desenhar, pintar, cor, letra, coluna, sorte, embaralhar, faixa, novoId };
})();
