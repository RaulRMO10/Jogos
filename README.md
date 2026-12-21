# Meus jogos

Dois jogos para o navegador, em português, sem instalação e sem propaganda. Funcionam sem internet.

| Jogo | O que é |
| --- | --- |
| **Cruzanúmeros** | Palavras cruzadas de números, geradas na hora, em fases cada vez maiores. O jogo não avisa quando você erra: só vence quem fecha a grade inteira. |
| **Professor Cavalo** | Xadrez contra o computador em 10 níveis. O professor comenta os seus lances, ensina 14 aberturas, dá lições de tática e de finais e guarda os seus erros para você treinar de novo. |

## Como jogar

Baixe o projeto (botão **Code**, depois **Download ZIP**), extraia e abra o arquivo `index.html` com dois cliques.

O progresso fica salvo no navegador em que você joga. Nada é enviado para fora.

## Organização

- `index.html`, `estilo.css`, `inicio.js`: a tela de escolha
- `cruzanumeros/`: o jogo de números
- `xadrez/`: o jogo de xadrez

É HTML, CSS e JavaScript puros, sem etapa de compilação. Para incluir outro jogo, crie uma pasta e acrescente um bloco `<a class="jogo">` no `index.html`.

## Material de terceiros

| O quê | Onde | Licença |
| --- | --- | --- |
| [Stockfish.js 18.0.7](https://github.com/nmrugg/stockfish.js), motor de análise, sem alterações | `xadrez/lib/stockfish.js` | GPL-3.0 (`xadrez/lib/LICENCA-Stockfish.txt`) |
| [chess.js 1.4.0](https://github.com/jhlywa/chess.js), regras do xadrez | `xadrez/lib/chess.js` | BSD-2-Clause (no início do arquivo) |
| Peças de xadrez de Cburnett e Rfc1394 (Wikimedia Commons), adaptadas por shaack | `xadrez/lib/pecas.js` | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Fontes Fredoka, Nunito e Baloo 2 | pastas `fontes/` | SIL OFL 1.1 (textos ao lado das fontes) |
