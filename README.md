# Meus jogos

Dois jogos para o navegador, em português, sem instalação e sem propaganda. Funcionam sem internet.

| Jogo | O que é |
| --- | --- |
| **Cruzanúmeros** | Palavras cruzadas de números, geradas na hora, em fases cada vez maiores. O jogo não avisa quando você erra: só vence quem fecha a grade inteira. |
| **Professor Cavalo** | Xadrez contra o computador em 10 níveis. O professor comenta os seus lances e mostra qual era o melhor, ensina 14 aberturas, dá lições de tática e de finais e guarda os seus erros para você treinar de novo. No fim, dá para explorar a partida: em qualquer lance, veja os melhores caminhos e siga a linha que você não jogou. |

## Como jogar

Baixe o projeto (botão **Code**, depois **Download ZIP**), extraia e abra o arquivo `index.html` com dois cliques.

O progresso fica salvo no navegador em que você joga. Nada é enviado para fora.

## Organização

- `index.html`, `estilo.css`, `inicio.js`: a tela de escolha
- `cruzanumeros/`: o jogo de números
- `xadrez/`: o jogo de xadrez
- `xadrez/arte/`: peças e tabuleiros. Foram desenhados por código para este projeto; os programas que geram as imagens estão em `xadrez/arte/fonte/` (abra no navegador)

É HTML, CSS e JavaScript puros, sem etapa de compilação. Para incluir outro jogo, crie uma pasta e acrescente um bloco `<a class="jogo">` no `index.html`.

## Material de terceiros

| O quê | Onde | Licença |
| --- | --- | --- |
| [Stockfish.js 18.0.7](https://github.com/nmrugg/stockfish.js), motor de análise, sem alterações | `xadrez/lib/stockfish.js` | GPL-3.0 (`xadrez/lib/LICENCA-Stockfish.txt`) |
| [chess.js 1.4.0](https://github.com/jhlywa/chess.js), regras do xadrez | `xadrez/lib/chess.js` | BSD-2-Clause (no início do arquivo) |
| Fontes Fredoka, Nunito e Baloo 2 | pastas `fontes/` | SIL OFL 1.1 (textos ao lado das fontes) |
