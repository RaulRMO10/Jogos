# Meus jogos

Dois jogos para o navegador, em português, sem propaganda e sem conta. Funcionam sem internet.

| Jogo | O que é |
| --- | --- |
| **Cruzanúmeros** | Palavras cruzadas de números, geradas na hora. A dificuldade sobe a cada fase, sem teto: os sabores alternam números de vários tamanhos com muitos números parecidos do mesmo tamanho, e os mais difíceis vêm sem nenhum número pronto. Tem um desafio novo por dia, igual para o dia inteiro (segunda é o mais leve, domingo o mais duro). O jogo não avisa quando você erra: só vence quem fecha a grade inteira. A dica aponta a fileira que já dá para descobrir e explica por quê, antes de revelar qualquer número. |
| **Professor Cavalo** | Xadrez contra o computador em 10 níveis, num tabuleiro 3D com peças de madeira torneadas (nogueira, mogno, ébano ou mármore, com três ângulos de câmera) ou num tabuleiro 2D. Arraste ou clique nas peças: os lances possíveis aparecem marcados, e cada peça faz o seu som de madeira ao pousar. O professor comenta os seus lances e mostra qual era o melhor, ensina 14 aberturas, dá lições de tática e de finais e guarda os seus erros para você treinar de novo. No fim, dá para explorar a partida: em qualquer lance, veja os melhores caminhos e siga a linha que você não jogou. |

## Como jogar

**No seu computador:** dê dois cliques em `Jogar.cmd`. Ele abre os jogos numa janela própria, servidos por um pequeno servidor local (`servidor.mjs`), e o servidor se desliga sozinho poucos minutos depois que você fecha a janela. Precisa do [Node.js](https://nodejs.org) 18 ou mais novo instalado (não tem pacotes para baixar).

Assim o Stockfish usa vários núcleos do processador e fica bem mais forte e rápido na análise. Abrir o `index.html` direto, com dois cliques, também funciona, só que com o motor de xadrez num núcleo só.

**Na internet:** a pasta pode ser publicada como está na [Vercel](https://vercel.com) (sem etapa de compilação). O `vercel.json` já manda os cabeçalhos que liberam o motor de vários núcleos. Em outra hospedagem os jogos funcionam igual, mas sem esses cabeçalhos o xadrez usa um núcleo só.

O progresso fica salvo no navegador em que você joga, e nada é enviado para fora. O navegador guarda separado por endereço: o que você jogou abrindo o arquivo direto não aparece quando abre pelo `Jogar.cmd`, e vice-versa.

## Organização

- `index.html`, `estilo.css`, `inicio.js`: a tela de escolha
- `Jogar.cmd`, `servidor.mjs`: abrem os jogos no computador. `sinal.js` avisa o servidor de que a janela continua aberta
- `vercel.json`: cabeçalhos para publicar na Vercel
- `cruzanumeros/`: o jogo de números. `gerador.js` monta as grades, resolve cada uma como uma pessoa resolveria (garantindo uma solução só) e mede a dificuldade
- `xadrez/`: o jogo de xadrez. `tabuleiro3d.js` é o tabuleiro 3D (peças, madeira e mármore são gerados por código, sem imagens) e `tabuleiro.js` o 2D
- `xadrez/arte/`: peças e tabuleiros 2D e a imagem da tela de escolha. Foram desenhados por código para este projeto; os programas que geram as imagens 2D estão em `xadrez/arte/fonte/` (abra no navegador)

É HTML, CSS e JavaScript puros, sem etapa de compilação. Para incluir outro jogo, crie uma pasta e acrescente um bloco `<a class="jogo">` no `index.html`.

## Material de terceiros

| O quê | Onde | Licença |
| --- | --- | --- |
| [Stockfish.js 18.0.7](https://github.com/nmrugg/stockfish.js), motor de análise, sem alterações: versão *lite* de vários núcleos e versão de um núcleo (usada quando os cabeçalhos não permitem a outra) | `xadrez/lib/sf/` e `xadrez/lib/stockfish.js` | GPL-3.0 (`xadrez/lib/LICENCA-Stockfish.txt`) |
| [three.js r188](https://threejs.org), desenho 3D, sem alterações, num arquivo só com RoomEnvironment, RoundedBoxGeometry e BufferGeometryUtils | `xadrez/lib/three.min.js` | MIT (`xadrez/lib/LICENCA-three.txt`) |
| [chess.js 1.4.0](https://github.com/jhlywa/chess.js), regras do xadrez | `xadrez/lib/chess.js` | BSD-2-Clause (no início do arquivo) |
| Fontes Fredoka, Nunito e Baloo 2 | pastas `fontes/` | SIL OFL 1.1 (textos ao lado das fontes) |
