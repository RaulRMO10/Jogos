// O caminho das cartas e das fichas que voam pela mesa (Caxeta, Truco e Pôquer).
// Em vez de uma linha reta, a peça faz um arco leve, sobe um pouco no meio do caminho (cresce, como se
// estivesse mais perto de quem olha) e inclina para o lado em que vai, como uma carta jogada com a mão.
'use strict';
const Movimento = (() => {
  // Pontos de uma curva de (x0, y0) a (x1, y1), arqueada para cima. t vai de 0 a 1.
  function arco(x0, y0, x1, y1, { altura = null, passos = 12 } = {}) {
    const dx = x1 - x0, dy = y1 - y0, dist = Math.hypot(dx, dy) || 1;
    const h = altura ?? Math.min(64, dist * 0.14);
    // a perpendicular que aponta para cima na tela (y negativo)
    let nx = -dy / dist, ny = dx / dist;
    if (ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }
    const cx = (x0 + x1) / 2 + nx * h, cy = (y0 + y1) / 2 + ny * h;
    const pts = [];
    for (let i = 0; i <= passos; i++) {
      const t = i / passos, u = 1 - t;
      pts.push({ t, x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1, sobe: Math.sin(Math.PI * t) });
    }
    return { pts, dist, lado: Math.sign(dx) || 1 };
  }

  // Quadros para element.animate de uma carta que sai do retângulo `de` e pousa em `para`.
  // w/h: tamanho da carta no destino; rot: giro no plano; ry: giro de virar (180 = de costas).
  function trajeto({ de, para, w, h, rot0 = 0, rot1 = 0, ry0 = 0, ry1 = 0, perspectiva = 900 }) {
    const x0 = de.left + de.width / 2 - w / 2, y0 = de.top + de.height / 2 - h / 2;
    const x1 = para.left + para.width / 2 - w / 2, y1 = para.top + para.height / 2 - h / 2;
    const s0 = de.width / w;
    const { pts, dist, lado } = arco(x0, y0, x1, y1);
    const ergue = Math.min(0.1, dist / 3600), inclina = Math.min(7, dist / 90) * lado;
    return pts.map(({ t, x, y, sobe }) => ({
      offset: t,
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) perspective(${perspectiva}px) rotateY(${(ry0 + (ry1 - ry0) * t).toFixed(2)}deg) rotate(${(rot0 + (rot1 - rot0) * t + inclina * sobe).toFixed(2)}deg) scale(${((s0 + (1 - s0) * t) * (1 + ergue * sobe)).toFixed(4)})`,
    }));
  }

  return { arco, trajeto };
})();
