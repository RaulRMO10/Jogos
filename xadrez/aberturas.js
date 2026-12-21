// Aberturas do treinador. Cada linha é "lance | explicação", em notação inglesa (convertida na tela).
// Quando a explicação falta, vale a de uma linha anterior da mesma abertura na mesma posição.
const ABERTURAS = [
  {
    id: 'italiana', nome: 'Abertura Italiana', cor: 'w', grupo: 'Brancas', facil: true,
    resumo: 'A melhor porta de entrada para quem joga de brancas. Peças saem rápido, o rei roca cedo e o bispo mira f7, o ponto mais fraco das pretas.',
    ideias: ['Bispo em c4 de olho em f7, casa que só o rei defende.', 'Preparar d4 com c3 para dominar o centro.', 'Rocar antes de atacar.'],
    linhas: [
      { nome: 'Linha principal, com c3 e d4', lances: `
e4 | Ocupa o centro e abre caminho para o bispo e a dama.
e5 | As pretas respondem na mesma moeda e seguram d4.
Nf3 | Desenvolve atacando o peão de e5: um lance, duas funções.
Nc6 | Defende e5 com uma peça que já entra no jogo.
Bc4 | O bispo italiano aponta para f7, defendido só pelo rei.
Bc5 | As pretas copiam e miram f2.
c3 | Prepara d4. Se trocarem lá, você retoma com peão e fica com dois peões no centro.
Nf6 | Desenvolve e ataca e4 antes que o centro branco se forme.
d4 | A ideia da abertura: ganha espaço e empurra o bispo de c5.
exd4 | Trocar é praticamente obrigatório para não perder um peão.
cxd4 | Retoma com o peão. Agora você tem e4 e d4 lado a lado.
Bb4+ | O xeque evita que o bispo seja expulso com ganho de tempo.
Bd2 | Bloqueia o xeque e oferece a troca. Simples e sólido.
Bxd2+ | As pretas trocam para poder golpear o centro.
Nbxd2 | Retoma desenvolvendo e ainda protege e4.
d5 | O contragolpe correto: sem ele o centro branco esmaga.
exd5 | Abre a posição enquanto o rei preto ainda está no meio.
Nxd5 | O cavalo ocupa a casa forte em frente ao seu peão isolado.
Qb3 | Pressiona o cavalo de d5 e o peão de f7 ao mesmo tempo.
Nce7 | Defende d5 mais uma vez.
O-O | Rei seguro. Você tem peças ativas em troca do peão isolado de d4.` },
      { nome: 'Italiana calma, com d3', lances: `
e4 |
e5 |
Nf3 |
Nc6 |
Bc4 |
Bc5 |
c3 |
Nf6 |
d3 | Sustenta e4 sem pressa. O avanço d4 fica guardado para depois.
d6 | Sustenta e5 e abre a diagonal do bispo de c8.
O-O | Rei seguro antes de qualquer plano.
O-O | As pretas fazem o mesmo.
h3 | Impede ...Bg4 e ...Cg4. Vem antes de Te1, porque sem a torre em f1 o salto ...Cg4 atacaria f2.
a6 | Abre uma casa de fuga para o bispo em a7.
Re1 | Agora sim: a torre apoia e4 e prepara o avanço d4.
Ba7 | Guarda o bispo na mesma diagonal, longe de ataques.
Nbd2 | O cavalo vai fazer o passeio clássico: f1 e depois g3, apontado para o rei.` },
      { nome: 'Contra ...Cf6: ataque a f7 com Cg5', lances: `
e4 |
e5 |
Nf3 |
Nc6 |
Bc4 |
Nf6 | A Defesa dos Dois Cavalos: ataca e4, mas deixa g5 livre.
Ng5 | Cavalo e bispo atacam f7 juntos. Aqui vale mexer a mesma peça duas vezes.
d5 | A única boa defesa: fecha a diagonal do bispo.
exd5 | Aceita o peão.
Na5 | Melhor do que ...Cxd5, que permite o sacrifício Cxf7. O cavalo ataca o bispo.
Bb5+ | Sai do ataque com xeque, sem perder tempo.
c6 | Bloqueia oferecendo mais um peão por desenvolvimento.
dxc6 | Mais um peão.
bxc6 | Retoma e ataca o bispo outra vez.
Be2 | Recuo tranquilo: o bispo protege o rei e a casa g4.
h6 | Expulsa o cavalo.
Nf3 | Volta com um peão a mais.
e4 | As pretas ganham tempo e espaço em troca do peão.
Ne5 | O cavalo se instala no centro. Jogo afiado: você tem um peão a mais, mas elas têm iniciativa e o motor até as prefere por pouco. Se quiser calma, troque 4.Cg5 por 4.d3.` },
    ],
  },
  {
    id: 'espanhola', nome: 'Ruy López (Espanhola)', cor: 'w', grupo: 'Brancas',
    resumo: 'A abertura clássica dos campeões mundiais. Em vez de mirar f7, o bispo pressiona o cavalo que defende e5 e a vantagem vem aos poucos.',
    ideias: ['Pressionar o cavalo de c6, defensor de e5.', 'Rocar cedo e levar a torre para e1.', 'Montar o centro com c3 e d4.'],
    linhas: [
      { nome: 'Espanhola fechada', lances: `
e4 | Ocupa o centro e libera bispo e dama.
e5 | As pretas disputam o centro.
Nf3 | Desenvolve atacando e5.
Nc6 | Defende e5.
Bb5 | Ataca o defensor de e5. A pressão é de longo prazo, não uma ameaça imediata.
a6 | Pergunta ao bispo o que ele quer fazer.
Ba4 | Mantém a pressão. Bxc6 seguido de Cxe5 ainda não ganha peão, por causa de ...Dd4.
Nf6 | Desenvolve e ataca e4.
O-O | Roca e deixa e4 no ar de propósito: se capturarem, a coluna e se abre contra o rei preto.
Be7 | Tira o rei da linha de fogo e prepara o roque.
Re1 | Agora e4 está defendido, e a ameaça de ganhar e5 passa a ser real.
b5 | Expulsa o bispo para acabar com a pressão em c6.
Bb3 | O bispo passa a mirar f7.
d6 | Consolida e5.
c3 | Prepara d4 e abre a casa c2 para o bispo.
O-O | Rei seguro.
h3 | Impede ...Bg4 antes de jogar d4. É a posição mais estudada de toda a abertura.` },
      { nome: 'Variante das Trocas', lances: `
e4 |
e5 |
Nf3 |
Nc6 |
Bb5 |
a6 |
Bxc6 | Troca o bispo pelo cavalo para dobrar os peões pretos.
dxc6 | Retoma abrindo linhas para as peças.
O-O | Agora sim a ameaça Cxe5 é real.
f6 | Defende e5 de forma sólida.
d4 | Abre o centro. No final, seus peões saudáveis valem ouro.
exd4 | Troca.
Nxd4 | O cavalo ocupa o centro.
c5 | Expulsa o cavalo.
Nb3 | Recua mantendo tudo em ordem.
Qxd1 | Trocam as damas.
Rxd1 | O plano é simples: trocar peças e usar a maioria de peões na ala do rei.` },
      { nome: 'Defesa Berlinense', lances: `
e4 |
e5 |
Nf3 |
Nc6 |
Bb5 |
Nf6 | A Berlinense, famosa pela solidez: ataca e4 na hora.
O-O | Roca e oferece o peão por um instante.
Nxe4 | Aceita.
d4 | Abre o centro contra o rei que ainda não rocou.
Nd6 | Ataca o bispo.
Bxc6 | Troca antes de perder tempo.
dxc6 | Retoma.
dxe5 | Recupera o peão atacando o cavalo.
Nf5 | A melhor casa para o cavalo.
Qxd8+ | Troca as damas e tira do rei o direito de rocar.
Kxd8 | Obrigatório.
Nc3 | Chegamos ao "muro de Berlim": você tem mais espaço e maioria na ala do rei.` },
    ],
  },
  {
    id: 'escocesa', nome: 'Abertura Escocesa', cor: 'w', grupo: 'Brancas', facil: true,
    resumo: 'Abre o centro já no terceiro lance. Jogo direto, com peças ativas e menos teoria que a Espanhola.',
    ideias: ['Abrir o centro cedo com d4.', 'Cavalo forte em d4.', 'Desenvolver rápido, porque linhas abertas favorecem quem tem mais peças em jogo.'],
    linhas: [
      { nome: 'Contra ...Bc5', lances: `
e4 | Ocupa o centro.
e5 | As pretas respondem no centro.
Nf3 | Ataca e5.
Nc6 | Defende e5.
d4 | A marca da Escocesa: rompe o centro imediatamente.
exd4 | Trocar é o melhor.
Nxd4 | O cavalo domina o centro.
Bc5 | Ataca o cavalo.
Be3 | Defende d4 e ameaça Cxc6: sem o cavalo no meio, seu bispo passa a atacar o de c5.
Qf6 | Mais pressão em d4, de olho também em f2.
c3 | Reforça d4 com um peão.
Nge7 | Desenvolve sem tapar a dama.
Bc4 | Desenvolve mirando f7 e prepara o roque.` },
      { nome: 'Contra ...Cf6 (Mieses)', lances: `
e4 |
e5 |
Nf3 |
Nc6 |
d4 |
exd4 |
Nxd4 |
Nf6 | Ataca e4 em vez de d4.
Nxc6 | Troca para poder avançar e5.
bxc6 | Retoma em direção ao centro.
e5 | Ganha espaço expulsando o cavalo.
Qe7 | Crava o peão de e5: a dama ataca e a coluna é do seu rei.
Qe2 | Defende e5 e mantém o cavalo atacado.
Nd5 | O cavalo se instala no centro.
c4 | Expulsa o cavalo outra vez e toma mais espaço.` },
    ],
  },
  {
    id: 'viena', nome: 'Abertura Vienense', cor: 'w', grupo: 'Brancas',
    resumo: 'Desenvolve o cavalo de c3 primeiro e guarda o avanço f4. Traz ataque sem os riscos do Gambito do Rei.',
    ideias: ['Cc3 protege e4 e deixa f4 pronto.', 'Abrir a coluna f para a torre.', 'Atacar o rei enquanto as pretas se organizam.'],
    linhas: [
      { nome: 'Gambito Vienense aceito', lances: `
e4 | Ocupa o centro.
e5 | As pretas disputam o centro.
Nc3 | Protege e4 antes de tudo, e deixa o peão f livre para avançar.
Nf6 | O desenvolvimento natural.
f4 | O gambito: ataca e5 e quer abrir a coluna f.
exf4 | Aceitar é um erro comum!
e5 | O cavalo não tem boa casa: precisa voltar para onde nasceu.
Ng8 | Todas as peças pretas em casa outra vez.
Nf3 | Desenvolve e evita ...Dh4+.
d6 | Tentam desfazer o centro branco.
d4 | Centro enorme e muito desenvolvimento.
dxe5 | Trocam.
Qe2 | Crava o peão de e5 contra o rei e vai recuperá-lo com vantagem.
Be7 | Tapam a coluna.
Qxe5 | Material igual, e as suas peças estão muito mais ativas.` },
      { nome: 'A resposta certa: ...d5', lances: `
e4 |
e5 |
Nc3 |
Nf6 |
f4 |
d5 | O contragolpe no centro é a melhor defesa.
fxe5 | Captura e ataca o cavalo.
Nxe4 | O cavalo se instala no centro.
Nf3 | Desenvolve com calma e tira a força de ...Dh4+.
Be7 | Prepara o roque.
d4 | Apoia e5 e abre o bispo de c1.
O-O | Rei seguro.
Bd3 | Questiona o cavalo de e4 e aponta para h7. O jogo é equilibrado, com chances de ataque.` },
    ],
  },
  {
    id: 'gambito-dama', nome: 'Gambito da Dama', cor: 'w', grupo: 'Brancas',
    resumo: 'O grande clássico de 1.d4. Não é bem um gambito: o peão de c4 quase sempre volta, e em troca você fica com o centro.',
    ideias: ['Desviar o peão de d5 para dominar o centro.', 'Pressionar pela coluna c.', 'Cravar o cavalo de f6 com Bg5.'],
    linhas: [
      { nome: 'Recusado, linha clássica', lances: `
d4 | Ocupa o centro com um peão já protegido pela dama.
d5 | As pretas impedem e4.
c4 | O gambito: ataca d5 pelo lado.
e6 | Defende d5 com firmeza, ao custo de prender o bispo de c8.
Nc3 | Mais pressão em d5.
Nf6 | Mais defesa em d5.
Bg5 | Crava o cavalo que defende d5. O bispo sai antes de e3, para não ficar preso.
Be7 | Desfaz a cravada.
e3 | Apoia d4 e abre o bispo de f1.
O-O | Rei seguro.
Nf3 | Desenvolve. Tudo em ordem.
Nbd7 | Apoia f6 e prepara ...c5.
Rc1 | A torre ocupa a coluna c, que vai se abrir.
c6 | Solidifica d5.
Bd3 | Desenvolve mirando h7.
dxc4 | Trocam só depois que o bispo se moveu, para ganhar um tempo.
Bxc4 | Você tem mais espaço e um jogo fácil. Falta só rocar.` },
      { nome: 'Aceito, recuperando o peão', lances: `
d4 |
d5 |
c4 |
dxc4 | Aceitam o peão.
Nf3 | Impede ...e5 antes de recuperar o peão.
Nf6 | Desenvolve e controla e4.
e3 | Abre o bispo, que agora ataca c4.
e6 | Liberam o bispo do rei.
Bxc4 | Peão recuperado, com o bispo já desenvolvido.
c5 | Atacam d4.
O-O | Rei seguro.
a6 | Preparam ...b5.
Bb3 | Recua antes de ser atacado e já responde a ...b5. Jogo confortável.` },
      { nome: 'Armadilha: tentar segurar o peão', lances: `
d4 |
d5 |
c4 |
dxc4 |
e3 | Ataca c4 direto com o bispo.
b5 | Tentar segurar o peão é um erro clássico.
a4 | Quebra a corrente de peões.
c6 | Defendem b5.
axb5 | Captura abrindo a coluna a.
cxb5 | Agora a grande diagonal ficou aberta.
Qf3 | Ataca a torre de a8, e não há boa defesa. Você ganha pelo menos uma peça.` },
    ],
  },
  {
    id: 'londres', nome: 'Sistema Londres', cor: 'w', grupo: 'Brancas', facil: true,
    resumo: 'Um esquema que serve contra quase tudo. Você faz sempre os mesmos lances e chega ao meio-jogo sem precisar decorar teoria.',
    ideias: ['Bispo em f4 antes de jogar e3.', 'Pirâmide de peões em c3, d4 e e3.', 'Cavalo em e5 e ataque na ala do rei.'],
    linhas: [
      { nome: 'Contra ...d5', lances: `
d4 | Ocupa o centro.
d5 | As pretas impedem e4.
Bf4 | O bispo sai antes de e3. Essa é a alma do Londres.
Nf6 | Desenvolvem.
e3 | Sustenta d4 e abre o outro bispo.
c5 | Atacam o centro.
c3 | Completa a pirâmide: se trocarem em d4, você retoma com peão.
Nc6 | Mais pressão em d4.
Nd2 | Este cavalo primeiro, para poder responder a ...Db6 com calma.
e6 | Preparam ...Bd6.
Ngf3 | O outro cavalo controla e5.
Bd6 | Querem trocar seu melhor bispo.
Bg3 | Deixe que troquem: ao retomar com o peão h você abre a coluna para a torre.
O-O | Rei seguro.
Bd3 | Mira h7. O plano é Ce5, f4 e ataque.` },
      { nome: 'Contra a Índia do Rei', lances: `
d4 |
Nf6 | Respondem de forma flexível.
Bf4 | O mesmo esquema de sempre.
g6 | Vão colocar o bispo em g7.
Nf3 | Desenvolve e controla e5.
Bg7 | O bispo pressiona a grande diagonal.
e3 | Mantém a pirâmide.
O-O | Rei seguro.
Be2 | Contra g6, o bispo fica melhor em e2 do que batendo na parede em d3.
d6 | Preparam ...e5.
h3 | Cria a casa h2 para o bispo, caso ...Ch5 venha atacá-lo.
c5 | Atacam d4.
c3 | Pirâmide completa. Agora é só rocar.` },
    ],
  },
  {
    id: 'siciliana', nome: 'Defesa Siciliana', cor: 'b', grupo: 'Pretas contra 1.e4',
    resumo: 'A resposta mais combativa a 1.e4. Você troca um peão lateral por um central e joga para ganhar, não só para empatar.',
    ideias: ['Trocar o peão c pelo peão d das brancas.', 'Pressionar pela coluna c semiaberta.', 'Contra-atacar na ala da dama.'],
    linhas: [
      { nome: 'Najdorf', lances: `
e4 | As brancas ocupam o centro.
c5 | Disputa d4 pelo lado e cria um jogo desequilibrado.
Nf3 | Preparam d4.
d6 | Controla e5 e abre o bispo de c8.
d4 | Abrem o centro.
cxd4 | Um peão lateral por um central: bom negócio para você.
Nxd4 | O cavalo ocupa o centro.
Nf6 | Ataca e4 e obriga as brancas a defender.
Nc3 | Defendem e4.
a6 | A Najdorf: tira a casa b5 dos cavalos e do bispo, e prepara ...b5.
Be2 | Desenvolvimento calmo.
e5 | Expulsa o cavalo e toma espaço no centro.
Nb3 | Recuam.
Be7 | Prepara o roque.
O-O | Rocam.
O-O | Rei seguro. O plano é ...Be6, ...Cbd7 e pressão na coluna c.` },
      { nome: 'Dragão', lances: `
e4 |
c5 |
Nf3 |
d6 |
d4 |
cxd4 |
Nxd4 |
Nf6 |
Nc3 |
g6 | O Dragão: o bispo vai cuspir fogo pela grande diagonal.
Be3 | Preparam o Ataque Iugoslavo.
Bg7 | O bispo mira d4, c3 e b2. Nunca jogue ...Cg4 com o xeque Bb5+ disponível.
f3 | Protegem e4 e a casa g4.
O-O | Roca antes que o ataque comece.
Qd2 | Querem trocar seu bispo com Bh6 e atacar pela coluna h.
Nc6 | Pressiona d4. Você ataca na ala da dama e elas na ala do rei: quem chegar primeiro vence.` },
      { nome: 'Contra a Alapin (2.c3)', lances: `
e4 |
c5 |
c3 | Querem d4 com um centro perfeito.
d5 | Reaja na hora: com c3 ocupado, não há Cc3 para atacar sua dama.
exd5 | Trocam.
Qxd5 | A dama fica bem no centro.
d4 | Montam o centro.
Nf6 | Desenvolve naturalmente.
Nf3 | Desenvolvem.
e6 | Abre o bispo do rei e mantém tudo firme.
Bd3 | Desenvolvem mirando h7.
Nc6 | Mais pressão em d4. Você igualou sem dificuldade.` },
    ],
  },
  {
    id: 'francesa', nome: 'Defesa Francesa', cor: 'b', grupo: 'Pretas contra 1.e4',
    resumo: 'Sólida e com plano claro: deixar as brancas avançarem e depois demolir a base do centro delas com ...c5.',
    ideias: ['Atacar d4, a base da corrente de peões, com ...c5.', 'Pressão com ...Cc6 e ...Db6.', 'Cuidar do bispo de c8, que costuma ficar preso.'],
    linhas: [
      { nome: 'Variante do Avanço', lances: `
e4 | As brancas ocupam o centro.
e6 | Prepara ...d5 com apoio.
d4 | Centro completo.
d5 | Ataca e4 imediatamente.
e5 | Avançam e ganham espaço.
c5 | Ataque a base! d4 é o alicerce de e5.
c3 | Reforçam d4.
Nc6 | Mais um atacante em d4.
Nf3 | Mais um defensor.
Qb6 | A dama mira d4 e b2 ao mesmo tempo.
a3 | Preparam b4 para ganhar espaço.
Nh6 | O cavalo vai para f5, mais uma vez de olho em d4.
b4 | Avançam.
cxd4 | Troca na hora certa.
cxd4 | Retomam.
Nf5 | Toda a sua posição pressiona d4. Era esse o plano desde o início.` },
      { nome: 'Clássica, com Bg5', lances: `
e4 |
e6 |
d4 |
d5 |
Nc3 | Defendem e4 desenvolvendo.
Nf6 | Ataca e4 de novo e força uma decisão.
Bg5 | Cravam o cavalo.
Be7 | Desfaz a cravada.
e5 | Avançam contra o cavalo.
Nfd7 | Recua e já prepara ...c5.
Bxe7 | Trocam os bispos.
Qxe7 | Retoma desenvolvendo a dama.
f4 | Apoiam e5.
O-O | Rei seguro.
Nf3 | Desenvolvem.
c5 | A ruptura de sempre contra a base em d4.` },
      { nome: 'Variante das Trocas', lances: `
e4 |
e6 |
d4 |
d5 |
exd5 | Simplificam o jogo.
exd5 | Seu bispo de c8 ficou livre: ótima notícia.
Nf3 | Desenvolvem.
Nf6 | Desenvolve igual.
Bd3 | Miram h7.
Bd6 | Mira h2.
O-O | Rocam.
O-O | Posição simétrica e segura. Quem tiver o melhor plano leva.` },
    ],
  },
  {
    id: 'caro-kann', nome: 'Defesa Caro-Kann', cor: 'b', grupo: 'Pretas contra 1.e4', facil: true,
    resumo: 'Tão sólida quanto a Francesa, mas com o bispo de c8 livre. Ótima para quem gosta de segurança e bons finais.',
    ideias: ['Apoiar ...d5 com o peão c, sem prender o bispo.', 'Tirar o bispo de c8 antes de jogar ...e6.', 'Estrutura firme, sem fraquezas.'],
    linhas: [
      { nome: 'Clássica, com ...Bf5', lances: `
e4 | As brancas ocupam o centro.
c6 | Prepara ...d5 sem fechar o bispo de c8.
d4 | Centro completo.
d5 | Ataca e4.
Nc3 | Defendem e4.
dxe4 | Troca para abrir espaço ao bispo.
Nxe4 | O cavalo retoma.
Bf5 | O bispo sai com ataque ao cavalo. Missão cumprida.
Ng3 | Atacam o bispo.
Bg6 | Recua mantendo a diagonal.
h4 | Ameaçam prender o bispo com h5.
h6 | Cria a casa de fuga h7.
Nf3 | Preparam Ce5.
Nd7 | Controla e5 e impede o salto do cavalo.
h5 | Ganham espaço.
Bh7 | O bispo fica seguro.
Bd3 | Oferecem a troca.
Bxd3 | Troca: seu bispo já fez o trabalho dele.
Qxd3 | Retomam.
e6 | Posição sólida como rocha. Depois vêm ...Cgf6 e o roque.` },
      { nome: 'Variante do Avanço', lances: `
e4 |
c6 |
d4 |
d5 |
e5 | Avançam ganhando espaço.
Bf5 | O bispo sai antes de ...e6. É a grande vantagem sobre a Francesa.
Nf3 | Desenvolvem com calma.
e6 | Agora sim, com o bispo do lado de fora.
Be2 | Preparam o roque.
c5 | Ataca a base em d4, mesmo gastando dois lances com o peão c.
Be3 | Defendem d4.
cxd4 | Troca para aliviar.
Nxd4 | O cavalo ataca seu bispo.
Ne7 | Reforça o bispo e prepara ...Cbc6. Jogo equilibrado.` },
      { nome: 'Variante das Trocas', lances: `
e4 |
c6 |
d4 |
d5 |
exd5 | Trocam.
cxd5 | Retoma para o centro.
Bd3 | Impedem ...Bf5.
Nc6 | Ataca d4.
c3 | Defendem d4.
Nf6 | Desenvolve.
Bf4 | Desenvolvem o bispo para a melhor diagonal.
Bg4 | O bispo sai com ganho de tempo sobre a dama.
Qb3 | Atacam b7.
Qd7 | Defende b7 e mantém tudo sob controle.` },
    ],
  },
  {
    id: 'escandinava', nome: 'Defesa Escandinava', cor: 'b', grupo: 'Pretas contra 1.e4', facil: true,
    resumo: 'Ataca e4 no primeiro lance e leva a partida para o seu terreno. Pouca teoria e planos simples.',
    ideias: ['Desfazer o centro branco já no lance 1.', 'Estrutura parecida com a Caro-Kann, com ...c6 e ...Bf5.', 'Saber onde a dama fica segura.'],
    linhas: [
      { nome: 'Principal, com ...Da5', lances: `
e4 | As brancas ocupam o centro.
d5 | Desafio imediato.
exd5 | Capturam.
Qxd5 | Retoma com a dama.
Nc3 | Atacam a dama e ganham um tempo.
Qa5 | A casa mais segura: a dama fica ativa e crava o cavalo depois que d4 é jogado.
d4 | Ocupam o centro.
Nf6 | Desenvolve.
Nf3 | Desenvolvem.
c6 | Abre a rota de fuga da dama para c7 ou d8 e segura d5.
Bc4 | Miram f7.
Bf5 | O bispo sai antes de ...e6.
Bd2 | Preparam uma descoberta do cavalo contra a dama.
e6 | Fecha a posição e prepara ...Bb4 ou ...Be7. Tudo firme.` },
      { nome: 'Moderna, com ...Cf6', lances: `
e4 |
d5 |
exd5 |
Nf6 | Em vez de retomar já, ataca o peão com o cavalo.
d4 | Deixam o peão e ocupam o centro.
Nxd5 | Retoma sem expor a dama.
Nf3 | Desenvolvem.
g6 | O bispo vai para a grande diagonal pressionar d4.
Be2 | Preparam o roque.
Bg7 | O bispo entra em ação.
O-O | Rocam.
O-O | Rei seguro. O plano é ...Cc6 e ...Bg4, sempre contra d4.` },
    ],
  },
  {
    id: 'petrov', nome: 'Defesa Petrov (Russa)', cor: 'b', grupo: 'Pretas contra 1.e4',
    resumo: 'Em vez de defender e5, ataca e4. É simétrica, sólida e tira das brancas a Italiana e a Espanhola.',
    ideias: ['Contra-atacar em vez de defender.', 'Expulsar o cavalo com ...d6 antes de capturar em e4.', 'Cavalo forte em e4 apoiado por ...d5.'],
    linhas: [
      { nome: 'Principal, com 3.Cxe5', lances: `
e4 | As brancas ocupam o centro.
e5 | Disputa o centro.
Nf3 | Atacam e5.
Nf6 | Contra-ataque: se elas pegam e5, você pega e4.
Nxe5 | Capturam.
d6 | Primeiro expulse o cavalo! Capturar em e4 já perde material depois de De2.
Nf3 | Recuam.
Nxe4 | Agora sim, sem perigo.
d4 | Ocupam o centro.
d5 | Apoia o cavalo em e4.
Bd3 | Atacam o cavalo.
Nc6 | Desenvolve de olho em d4.
O-O | Rocam.
Be7 | Prepara o roque. Você tem uma peça forte no centro e nenhuma fraqueza.` },
      { nome: 'Com 3.d4', lances: `
e4 |
e5 |
Nf3 |
Nf6 |
d4 | Abrem o centro.
Nxe4 | Captura o peão central.
Bd3 | Atacam o cavalo.
d5 | Apoia o cavalo.
Nxe5 | Recuperam o peão.
Nd7 | Desafia o cavalo forte das brancas imediatamente. Jogo igual.` },
    ],
  },
  {
    id: 'eslava', nome: 'Defesa Eslava', cor: 'b', grupo: 'Pretas contra 1.d4', facil: true,
    resumo: 'A resposta mais sólida ao Gambito da Dama. Defende d5 com o peão c e deixa o bispo de c8 livre.',
    ideias: ['Apoiar d5 com ...c6, e não com ...e6.', 'Capturar em c4 no momento certo e sair com o bispo para f5.', 'Posição firme, sem peças presas.'],
    linhas: [
      { nome: 'Principal, com ...dxc4', lances: `
d4 | As brancas ocupam o centro.
d5 | Impede e4.
c4 | Atacam d5.
c6 | Defende sem prender o bispo de c8.
Nf3 | Desenvolvem.
Nf6 | Mais apoio a d5.
Nc3 | Mais pressão em d5.
dxc4 | Agora! E ameaça segurar o peão com ...b5.
a4 | Impedem ...b5.
Bf5 | O bispo sai e controla e4.
e3 | Vão recuperar o peão.
e6 | Abre o bispo do rei.
Bxc4 | Recuperam.
Bb4 | Crava o cavalo e luta por e4.
O-O | Rocam.
O-O | Posição harmoniosa: todas as suas peças têm casa boa.` },
      { nome: 'Variante das Trocas', lances: `
d4 |
d5 |
c4 |
c6 |
cxd5 | Simplificam.
cxd5 | Retoma e mantém a simetria.
Nc3 | Desenvolvem.
Nf6 | Desenvolve.
Nf3 | Desenvolvem.
Nc6 | Desenvolve.
Bf4 | O bispo sai antes de e3.
Bf5 | Faça o mesmo com o seu.
e3 | Abrem o outro bispo.
e6 | Tudo igual e sem problemas para resolver.` },
    ],
  },
  {
    id: 'india-rei', nome: 'Índia do Rei', cor: 'b', grupo: 'Pretas contra 1.d4',
    resumo: 'Deixa as brancas tomarem o centro para depois explodi-lo. Uma das defesas mais agressivas contra 1.d4.',
    ideias: ['Bispo em g7 apontado para o centro.', 'Romper com ...e5 e depois avançar ...f5.', 'Atacar o rei branco enquanto elas avançam na ala da dama.'],
    linhas: [
      { nome: 'Clássica', lances: `
d4 | As brancas ocupam o centro.
Nf6 | Controla e4 sem se comprometer.
c4 | Mais espaço.
g6 | Prepara o fianqueto.
Nc3 | Querem e4.
Bg7 | O bispo olha para o centro inteiro.
e4 | Centro enorme. Era isso mesmo que você queria.
d6 | Impede e5 e prepara a ruptura.
Nf3 | Desenvolvem.
O-O | Rei seguro antes da briga.
Be2 | Preparam o roque.
e5 | A ruptura! Se capturarem em e5, as damas saem e você recupera o peão.
O-O | Rocam.
Nc6 | Pressiona d4 e pede uma decisão.
d5 | Fecham o centro.
Ne7 | O cavalo vai para a ala do rei. O plano é ...Cd7, ...f5 e ataque.` },
      { nome: 'Contra o fianqueto (g3)', lances: `
d4 |
Nf6 |
c4 |
g6 |
Nf3 | Desenvolvem com calma.
Bg7 | O bispo já olha para o centro inteiro.
g3 | Também põem o bispo na grande diagonal.
O-O | Rei seguro.
Bg2 | O bispo delas protege o rei e controla d5 e e4.
d6 | Prepara ...e5.
O-O | Rocam.
Nbd7 | Apoia ...e5.
Nc3 | Desenvolvem.
e5 | A mesma ruptura central de sempre.` },
    ],
  },
  {
    id: 'nimzo', nome: 'Nimzo-Índia', cor: 'b', grupo: 'Pretas contra 1.d4',
    resumo: 'Uma das defesas mais respeitadas do xadrez. Crava o cavalo de c3 para impedir e4 e joga com peças ativas.',
    ideias: ['Cravar o cavalo e controlar e4 sem peões.', 'Trocar em c3 para deixar peões dobrados.', 'Escolher o centro (com ...d5 ou ...c5) conforme o plano delas.'],
    linhas: [
      { nome: 'Rubinstein (4.e3)', lances: `
d4 | As brancas ocupam o centro.
Nf6 | Controla e4.
c4 | Mais espaço.
e6 | Abre o bispo do rei.
Nc3 | Querem e4.
Bb4 | A cravada: sem o cavalo, e4 não sai.
e3 | Desenvolvimento sólido.
O-O | Rei seguro primeiro.
Bd3 | Voltam a mirar e4.
d5 | Impede e4 de vez.
Nf3 | Desenvolvem.
c5 | Ataca o centro pelo outro lado.
O-O | Rocam.
Nc6 | Todas as peças em jogo, com o centro em disputa.` },
      { nome: 'Clássica (4.Dc2)', lances: `
d4 |
Nf6 |
c4 |
e6 |
Nc3 |
Bb4 |
Qc2 | Evitam os peões dobrados e apoiam e4.
O-O | Rei seguro.
a3 | Pedem a definição do bispo.
Bxc3+ | Troca: você entrega o bispo, mas ganha tempo.
Qxc3 | A dama retoma e gasta mais um lance.
d5 | Usa o tempo ganho para tomar o centro.` },
    ],
  },
];

// Nomes para reconhecer a abertura durante a partida. Vale a posição, não a ordem dos lances.
const NOMES = `
e4 | Abertura do Peão do Rei
d4 | Abertura do Peão da Dama
c4 | Abertura Inglesa
Nf3 | Abertura Réti
f4 | Abertura Bird
b3 | Abertura Larsen
g3 | Abertura Benko
b4 | Abertura Polonesa
Nc3 | Abertura Van Geet
g4 | Ataque Grob
e4 e5 | Jogo Aberto
e4 e5 Nf3 Nc6 Bc4 | Abertura Italiana
e4 e5 Nf3 Nc6 Bc4 Bc5 | Italiana: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 | Italiana: Gambito Evans
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 | Italiana: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Nf6 | Italiana: Defesa dos Dois Cavalos
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 | Dois Cavalos: Ataque com Cg5
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 | Dois Cavalos: Ataque do Fígado Frito
e4 e5 Nf3 Nc6 Bc4 Be7 | Italiana: Defesa Húngara
e4 e5 Nf3 Nc6 Bb5 | Ruy López (Espanhola)
e4 e5 Nf3 Nc6 Bb5 a6 | Ruy López: Defesa Morphy
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 | Ruy López: Variante das Trocas
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 | Ruy López: Defesa Fechada
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 | Ruy López: Defesa Aberta
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 | Ruy López: Ataque Marshall
e4 e5 Nf3 Nc6 Bb5 Nf6 | Ruy López: Defesa Berlinense
e4 e5 Nf3 Nc6 Bb5 f5 | Ruy López: Gambito Schliemann
e4 e5 Nf3 Nc6 Bb5 d6 | Ruy López: Defesa Steinitz
e4 e5 Nf3 Nc6 Bb5 Bc5 | Ruy López: Defesa Clássica
e4 e5 Nf3 Nc6 d4 | Abertura Escocesa
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 | Escocesa: Variante Schmidt
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 | Escocesa: Variante Mieses
e4 e5 Nf3 Nc6 d4 exd4 Bc4 | Gambito Escocês
e4 e5 Nf3 Nc6 Nc3 Nf6 | Abertura dos Quatro Cavalos
e4 e5 Nf3 Nc6 Nc3 | Abertura dos Três Cavalos
e4 e5 Nf3 Nc6 c3 | Abertura Ponziani
e4 e5 Nf3 Nf6 | Defesa Petrov (Russa)
e4 e5 Nf3 d6 | Defesa Philidor
e4 e5 Nf3 f5 | Contragambito Letão
e4 e5 Nf3 f6 | Defesa Damiano
e4 e5 Nc3 | Abertura Vienense
e4 e5 Nc3 Nf6 f4 | Gambito Vienense
e4 e5 f4 | Gambito do Rei
e4 e5 f4 exf4 | Gambito do Rei Aceito
e4 e5 f4 Bc5 | Gambito do Rei Recusado
e4 e5 f4 d5 | Contragambito Falkbeer
e4 e5 Bc4 | Abertura do Bispo
e4 e5 d4 | Abertura do Centro
e4 e5 d4 exd4 c3 | Gambito Dinamarquês
e4 e5 Qh5 | Ataque Parham (Mate do Pastor)
e4 c5 | Defesa Siciliana
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 | Siciliana Aberta
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 | Siciliana Najdorf
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 | Siciliana Dragão
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 | Siciliana Scheveningen
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 | Siciliana Clássica
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 | Siciliana Sveshnikov
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 | Siciliana Dragão Acelerado
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 | Siciliana Kan
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 | Siciliana Taimanov
e4 c5 Nf3 Nc6 Bb5 | Siciliana Rossolimo
e4 c5 Nf3 d6 Bb5+ | Siciliana: Ataque Moscou
e4 c5 c3 | Siciliana Alapin
e4 c5 Nc3 | Siciliana Fechada
e4 c5 d4 cxd4 c3 | Siciliana: Gambito Smith-Morra
e4 c5 f4 | Siciliana: Ataque Grand Prix
e4 e6 | Defesa Francesa
e4 e6 d4 d5 e5 | Francesa: Variante do Avanço
e4 e6 d4 d5 exd5 | Francesa: Variante das Trocas
e4 e6 d4 d5 Nc3 Bb4 | Francesa Winawer
e4 e6 d4 d5 Nc3 Nf6 | Francesa Clássica
e4 e6 d4 d5 Nd2 | Francesa Tarrasch
e4 e6 d4 d5 Nc3 dxe4 | Francesa Rubinstein
e4 c6 | Defesa Caro-Kann
e4 c6 d4 d5 e5 | Caro-Kann: Variante do Avanço
e4 c6 d4 d5 exd5 cxd5 | Caro-Kann: Variante das Trocas
e4 c6 d4 d5 exd5 cxd5 c4 | Caro-Kann: Ataque Panov
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 | Caro-Kann Clássica
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 | Caro-Kann Karpov
e4 c6 d4 d5 f3 | Caro-Kann: Variante Fantasia
e4 c6 Nc3 d5 Nf3 | Caro-Kann: Dois Cavalos
e4 d5 | Defesa Escandinava
e4 d5 exd5 Qxd5 Nc3 Qa5 | Escandinava: Variante Principal
e4 d5 exd5 Nf6 | Escandinava Moderna
e4 d6 | Defesa Pirc
e4 g6 | Defesa Moderna
e4 Nf6 | Defesa Alekhine
e4 Nc6 | Defesa Nimzowitsch
e4 b6 | Defesa Owen
e4 a6 | Defesa Santo Estêvão
d4 d5 | Jogo Fechado
d4 d5 c4 | Gambito da Dama
d4 d5 c4 e6 | Gambito da Dama Recusado
d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 | Gambito da Dama Recusado: Variante das Trocas
d4 d5 c4 e6 Nc3 c5 | Defesa Tarrasch
d4 d5 c4 e6 Nc3 Nf6 Nf3 c6 | Defesa Semieslava
d4 d5 c4 dxc4 | Gambito da Dama Aceito
d4 d5 c4 c6 | Defesa Eslava
d4 d5 c4 c6 cxd5 cxd5 | Eslava: Variante das Trocas
d4 d5 c4 e5 | Contragambito Albin
d4 d5 c4 Nc6 | Defesa Chigorin
d4 d5 Bf4 | Sistema Londres
d4 Nf6 Bf4 | Sistema Londres
d4 d5 Nf3 Nf6 Bf4 | Sistema Londres
d4 d5 Nf3 Nf6 e3 | Sistema Colle
d4 d5 e4 | Gambito Blackmar-Diemer
d4 Nf6 Bg5 | Ataque Trompowsky
d4 Nf6 | Defesa Índia
d4 Nf6 c4 g6 | Defesa Índia com ...g6
d4 Nf6 c4 g6 Nc3 Bg7 e4 | Índia do Rei
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 | Índia do Rei: Variante Clássica
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 | Índia do Rei: Ataque Sämisch
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 | Índia do Rei: Ataque dos Quatro Peões
d4 Nf6 c4 g6 Nf3 Bg7 g3 | Índia do Rei: Variante do Fianqueto
d4 Nf6 c4 g6 Nc3 d5 | Defesa Grünfeld
d4 Nf6 c4 e6 Nc3 Bb4 | Nimzo-Índia
d4 Nf6 c4 e6 Nc3 Bb4 e3 | Nimzo-Índia Rubinstein
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 | Nimzo-Índia Clássica
d4 Nf6 c4 e6 Nf3 b6 | Índia da Dama
d4 Nf6 c4 e6 Nf3 Bb4+ | Defesa Bogo-Índia
d4 Nf6 c4 e6 g3 | Abertura Catalã
d4 Nf6 c4 c5 d5 | Defesa Benoni
d4 Nf6 c4 c5 d5 b5 | Gambito Benko
d4 Nf6 c4 e5 | Gambito Budapeste
d4 f5 | Defesa Holandesa
d4 e6 | Defesa Horwitz
c4 e5 | Inglesa: Siciliana Invertida
c4 c5 | Inglesa Simétrica
Nf3 d5 g3 | Ataque Índio do Rei
Nf3 d5 c4 | Abertura Réti: Gambito
`.trim().split('\n').map(l => l.split('|').map(x => x.trim()));

if (typeof module !== 'undefined') module.exports = { ABERTURAS, NOMES };
