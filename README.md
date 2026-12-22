# Meus jogos

Seis jogos para o navegador, em português, sem propaganda e sem conta. Funcionam sem internet.

| Jogo | O que é |
| --- | --- |
| **Cruzanúmeros** | Palavras cruzadas de números, geradas na hora. A dificuldade sobe a cada fase, sem teto: os sabores alternam números de vários tamanhos com muitos números parecidos do mesmo tamanho, e os mais difíceis vêm sem nenhum número pronto. Tem um desafio novo por dia, igual para o dia inteiro (segunda é o mais leve, domingo o mais duro). O jogo não avisa quando você erra: só vence quem fecha a grade inteira. A dica aponta a fileira que já dá para descobrir e explica por quê, antes de revelar qualquer número. |
| **Professor Cavalo** | Xadrez contra o computador em 10 níveis, num tabuleiro 3D com peças de madeira torneadas (nogueira, mogno, ébano ou mármore, com três ângulos de câmera) ou num tabuleiro 2D. Arraste ou clique nas peças: os lances possíveis aparecem marcados, e cada peça faz o seu som de madeira ao pousar. O professor comenta os seus lances e mostra qual era o melhor, ensina 14 aberturas, dá lições de tática e de finais e guarda os seus erros para você treinar de novo. No fim, dá para explorar a partida: em qualquer lance, veja os melhores caminhos e siga a linha que você não jogou. |
| **Caxeta** | O jogo de cartas, contra 1 a 4 bots (fácil, médio ou difícil), com dois baralhos e 4 Jokers. Na **Clássica** o meio tem 7 tentos: bater de 9 puxa 1, bater de 10 puxa 2 e, quando o meio acaba, o que falta sai de cada um dos outros; quem fica sem tentos sai da mesa. A **Premiada** é a das nossas mesas: 100 pontos no meio, prêmios pelas batidas bonitas, roleta da rodada e multiplicador. Vale bater atravessado com a carta do lixo, a primeira jogada pode trocar a carta, e quem bate errado (sem as dicas) fica queimado. Com as dicas ligadas o jogo avisa quanto falta para bater e sugere o descarte. Os bots montam pares e trincas, contam as cartas que já passaram e os mais espertos seguram a mão de 9 para tentar a de 10 quando a conta compensa. |
| **Truco** | Truco paulista ou mineiro contra bots (fácil, médio ou difícil), mano a mano ou em dupla. No **paulista** vira-se uma carta e o valor seguinte vira manilha, que vale mais na ordem zap (♣), copas (♥), espadilha (♠) e pica-fumo (♦). Dá para jogar com o baralho limpo, sem 8, 9 e 10, ou com o baralho cheio. O truco leva a mão de 1 para 3, e depois dá para pedir seis, nove e doze; quem corre entrega o que valia antes. Tem mão de onze (a dupla com 11 vê as cartas e decide se joga valendo 3) e mão de ferro (11 a 11, todos às cegas), e da segunda vaza em diante dá para jogar a carta coberta. Em dupla, o parceiro avisa se tem manilha no começo da mão e dá a opinião dele quando pedem truco para vocês. Os bots estimam a chance de ganhar simulando as mãos que não conhecem, desconfiam de quem pede truco e blefam de vez em quando; em 1.600 partidas, o difícil venceu o médio 57% das vezes. No **mineiro** não tem vira: as manilhas são fixas, zap (4♣), sete copas (7♥), espadilha (A♠) e sete ouros (7♦); a mão vale 2, o truco leva a 4 e depois vêm seis (8), nove (10) e doze (12); quem chega a 10 decide se joga a mão de dez, valendo 4 e sem truco (em dupla, vendo as cartas do parceiro). O baralho limpo do mineiro tem 27 cartas (Q, J, K, A, 2 e 3, mais as manilhas) e o cheio tira só os 8, 9 e 10. Com as dicas ligadas o jogo mostra a sua chance na mão e sugere a carta. |
| **Paciência** | A paciência clássica do computador: sete colunas com as cartas fechadas e a última aberta, o monte no canto e quatro bases, uma por naipe, do Ás ao Rei. Nas colunas as cartas descem em cores alternadas, várias andam juntas e só o Rei vai para a coluna vazia. O monte vira uma ou três cartas. Os pontos seguem o clássico: na contagem **padrão**, +5 do descarte para a coluna, +10 para a base, +5 por carta virada, −15 da base de volta, −2 a cada 10 segundos, as voltas no monte custam (100 virando uma, 20 depois da terceira virando três) e quem vence ganha o bônus de 700.000 dividido pelos segundos. No **Vegas** você aposta $52 e ganha $5 por carta nas bases, o monte passa uma vez (ou três, virando três) e o saldo de todos os jogos fica guardado. Arraste ou clique; o botão direito manda para as bases tudo o que dá; desfazer sem limite, dicas e, com tudo aberto, o jogo termina sozinho e as cartas pulam na tela. |
| **FreeCell** | Todas as cartas abertas em oito colunas, quatro células livres para guardar uma carta cada e quatro bases. As colunas descem em cores alternadas e qualquer carta vai para a coluna vazia; as sequências andam juntas até (células livres + 1) × 2 por coluna vazia, como no computador, e o jogo avisa quando não cabem. São os mesmos 1.000.000 de jogos numerados do FreeCell clássico (o nº 1 daqui é o nº 1 de lá); dá para escolher o número ou sortear, e o sorteio pula os 8 jogos sem solução, como o famoso nº 11.982. As cartas que ninguém mais vai usar sobem sozinhas para as bases. Desfazer sem limite, dicas, recomeçar o mesmo jogo e os números de vitórias, sequências, menor tempo e menos jogadas. |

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
- `caxeta/`: o jogo de cartas. `regras.js` tem as cartas, os coringas, os jogos válidos, os prêmios e a conta de cada batida; `busca.js` acha a melhor arrumação da mão e quanto falta para bater; `bots.js` é como cada bot pensa; `mesa.js` é a partida (dar as cartas, comprar, descartar, bater) e `app.js` a tela. As figuras das cartas estão em `figuras.js` e a arte da tela de escolha em `caxeta/arte/`
- `truco/`: o truco. `motor.js` tem as regras (vira, manilha, vazas, apostas, mão de onze e de ferro); `bots.js` é como cada bot joga e aposta; `app.js` a tela. As cartas, as figuras, os sons e as fontes vêm da `caxeta/` (`cartas.css`, `regras.js`, `desenho.js`, `figuras.js`, `som.js`), então as duas pastas andam juntas
- `paciencia/`: a Paciência. `motor.js` tem as regras (distribuir, mover, virar o monte, pontos padrão e Vegas, desfazer e dicas) e `app.js` a tela. `mesa.js` e `mesa.css` são a mesa das paciências (cartas que deslizam e viram, arrastar, janelas e a cascata da vitória), usada também pelo FreeCell. Usa o mesmo baralho e os mesmos sons da `caxeta/`
- `freecell/`: o FreeCell. `motor.js` tem as regras e a distribuição numerada do jogo clássico; `app.js` a tela, montada sobre a mesa de `paciencia/`

É HTML, CSS e JavaScript puros, sem etapa de compilação. Para incluir outro jogo, crie uma pasta e acrescente um bloco `<a class="jogo">` no `index.html`.

## Material de terceiros

| O quê | Onde | Licença |
| --- | --- | --- |
| [Stockfish.js 18.0.7](https://github.com/nmrugg/stockfish.js), motor de análise, sem alterações: versão *lite* de vários núcleos e versão de um núcleo (usada quando os cabeçalhos não permitem a outra) | `xadrez/lib/sf/` e `xadrez/lib/stockfish.js` | GPL-3.0 (`xadrez/lib/LICENCA-Stockfish.txt`) |
| [three.js r188](https://threejs.org), desenho 3D, sem alterações, num arquivo só com RoomEnvironment, RoundedBoxGeometry e BufferGeometryUtils | `xadrez/lib/three.min.js` | MIT (`xadrez/lib/LICENCA-three.txt`) |
| [chess.js 1.4.0](https://github.com/jhlywa/chess.js), regras do xadrez | `xadrez/lib/chess.js` | BSD-2-Clause (no início do arquivo) |
| Fontes Fredoka, Nunito, Baloo 2, Outfit e Playfair Display | pastas `fontes/` | SIL OFL 1.1 (textos ao lado das fontes) |
