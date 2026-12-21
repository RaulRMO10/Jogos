// Lições. passos: posições com lances aceitos em "certo", ou uma sequência obrigatória em "seq".
// Com "meta", a pessoa joga até o fim contra o motor: 'mate' ou 'promover'.
const LICOES = [
  { id: 'soltas', tema: 'Tática', nome: 'Peças soltas', texto: 'Peça sem defesa é peça perdida. Antes de cada lance, pergunte: o que ele deixou sem proteção? E o que eu deixei?',
    passos: [
      { fen: 'rnbqkb1r/ppp2ppp/3p4/4p3/4n3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 1', pede: 'Jogam as brancas. As pretas acabaram de capturar em e4. Alguém defende aquele cavalo?', certo: ['Nxe4'], fim: 'Ninguém defendia. Um cavalo inteiro de presente.' },
      { fen: '6k1/1b3pp1/4p2p/3n4/8/5B2/5PPP/1R4K1 w - - 0 1', pede: 'Jogam as brancas. Você pode capturar o cavalo de d5 ou o bispo de b7. Só um deles está solto.', certo: ['Rxb7'], fim: 'O cavalo de d5 tem o peão de e6 como guarda. O bispo de b7 não tinha ninguém.' },
    ] },
  { id: 'garfo', tema: 'Tática', nome: 'Garfo', texto: 'Uma peça ataca duas ao mesmo tempo, e só uma consegue fugir. O cavalo é o rei do garfo, porque ataca sem ser atacado de volta.',
    passos: [
      { fen: 'r3k2r/pp3ppp/8/3N4/8/8/PPP2PPP/2KR4 w kq - 0 1', pede: 'Jogam as brancas. Ache a casa de onde o cavalo ataca o rei e uma torre.', certo: ['Nc7+'], fim: 'O rei é obrigado a sair do xeque, e a torre de a8 cai.' },
      { fen: '6k1/5ppp/8/8/3n4/6P1/PP1Q1P1P/6K1 b - - 0 1', pede: 'Jogam as pretas. Rei e dama brancos estão ao alcance do mesmo salto.', certo: ['Nf3+'], fim: 'Garfo real: rei e dama. É o mais lucrativo de todos.' },
    ] },
  { id: 'cravada', tema: 'Tática', nome: 'Cravada', texto: 'Uma peça fica presa porque, se sair, expõe outra mais valiosa atrás dela. Quando a de trás é o rei, ela não pode sair de jeito nenhum.',
    passos: [
      { fen: '4k3/pp3ppp/2q5/8/P7/8/1PP2PPP/5BK1 w - - 0 1', pede: 'Jogam as brancas. A dama preta está na mesma diagonal do rei.', certo: ['Bb5'], fim: 'A dama não pode fugir, porque deixaria o rei em xeque. E o peão de a4 defende o seu bispo.' },
      { fen: '4k3/ppp2ppp/8/4n3/8/8/PPP2PPP/5RK1 w - - 0 1', pede: 'Jogam as brancas. Prenda o cavalo na coluna do rei.', certo: ['Re1'], fim: 'Agora o cavalo não anda e você ameaça f4. Peça cravada se ataca de novo!' },
    ] },
  { id: 'espeto', tema: 'Tática', nome: 'Espeto', texto: 'É a cravada ao contrário: a peça mais valiosa está na frente, é obrigada a sair e entrega a que estava atrás.',
    passos: [{ fen: '8/pp6/8/4k2q/8/8/PP4PP/2R3K1 w - - 0 1', pede: 'Jogam as brancas. Rei e dama pretos estão na mesma fileira.', certo: ['Rc5+'], fim: 'O rei sai do xeque e a dama fica para trás.' }] },
  { id: 'descoberto', tema: 'Tática', nome: 'Ataque descoberto', texto: 'Uma peça sai da frente e revela o ataque de outra. Se a que saiu também dá xeque, o adversário não tem tempo para salvar o resto.',
    passos: [{ fen: 'r4rk1/ppp2ppp/8/8/3q4/3B4/PPP2PPP/R2Q1RK1 w - - 0 1', pede: 'Jogam as brancas. Tire o bispo da frente da dama com um xeque.', certo: ['Bxh7+'], fim: 'Depois de ...Rxh7, a sua dama captura a de d4. Um bispo por uma dama e um peão.' }] },
  { id: 'defensor', tema: 'Tática', nome: 'Eliminar o defensor', texto: 'Se uma única peça segura a posição, tire essa peça do caminho. Vale até entregar a torre.',
    passos: [{ fen: 'r1b2rk1/pp3ppp/5n2/8/8/3Q4/PPB3PP/5RK1 w - - 0 1', pede: 'Jogam as brancas. O mate em h7 só não acontece por causa de uma peça.', certo: ['Rxf6'], fim: 'Se retomarem o cavalo, Dxh7 é mate. Se defenderem o mate, você ficou com uma peça a mais.' }] },
  { id: 'corredor', tema: 'Mates', nome: 'Mate do corredor', texto: 'O rei rocado preso atrás dos próprios peões não tem para onde correr. Por isso vale a pena abrir uma janela com h3 ou h6.',
    passos: [
      { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', pede: 'Jogam as brancas. Mate em um.', certo: ['Rd8#'], fim: 'Os peões de f7, g7 e h7 viraram a prisão do rei.' },
      { fen: '1q1r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', pede: 'Jogam as brancas. Mate em dois, sem medo de entregar a dama.', seq: ['Qxd8+', 'Rxd8#'], fim: 'A dama puxou o último defensor e a torre entrou.' },
    ] },
  { id: 'sufocado', tema: 'Mates', nome: 'Mate sufocado', texto: 'O rei morre cercado pelas próprias peças, com um cavalo dando o golpe. É um dos mates mais bonitos do xadrez.',
    passos: [{ fen: '5r1k/6pp/7N/8/2Q5/8/5PPP/6K1 w - - 0 1', pede: 'Jogam as brancas. Mate em dois: feche a última casa do rei.', seq: ['Qg8+', 'Nf7#'], fim: 'A torre foi obrigada a capturar e tapou a única saída.' }] },
  { id: 'pastor', tema: 'Mates', nome: 'Defender o Mate do Pastor', texto: 'Muita gente tenta ganhar em quatro lances com dama em h5 e bispo em c4 contra f7. Quem sabe defender sai melhor da abertura.',
    passos: [
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', pede: 'Jogam as pretas. A ameaça é Dxf7 mate. Defenda.', certo: ['g6', 'Qe7', 'Qf6'], fim: 'Boa. O natural ...Cf6 perderia na hora para Dxf7 mate.' },
      { fen: 'r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4', pede: 'Jogam as pretas. A dama recuou para f3 e a ameaça continua. Defenda desenvolvendo.', certo: ['Nf6'], fim: 'O cavalo tapa a coluna e entra no jogo. A dama branca saiu cedo e vai perder tempo fugindo.' },
    ] },
  { id: 'duas-torres', tema: 'Finais', nome: 'Mate com duas torres', texto: 'O mate da escada: uma torre fecha uma fileira e a outra dá xeque na seguinte, empurrando o rei para a borda. Se o rei chegar perto de uma torre, leve-a para o outro lado do tabuleiro.', meta: 'mate', limite: 20, passos: [{ fen: '8/8/8/4k3/8/8/8/RR4K1 w - - 0 1', pede: 'Dê mate jogando até o fim.' }] },
  { id: 'dama', tema: 'Finais', nome: 'Mate com a dama', texto: 'Use a dama para encolher a caixa do rei, a um salto de cavalo de distância dele. Na borda, pare e traga o seu rei. Cuidado com o afogamento: se ele não tem lance e não está em xeque, é empate.', meta: 'mate', limite: 25, passos: [{ fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', pede: 'Dê mate jogando até o fim.' }] },
  { id: 'torre', tema: 'Finais', nome: 'Mate com a torre', texto: 'A torre faz a cerca, o rei faz a força. Quando os reis ficam frente a frente, um xeque da torre empurra o adversário uma fileira para trás.', meta: 'mate', limite: 35, passos: [{ fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', pede: 'Dê mate jogando até o fim.' }] },
  { id: 'oposicao', tema: 'Finais', nome: 'Oposição', texto: 'Reis frente a frente com uma casa no meio: quem não precisa jogar tem a oposição, e o outro é obrigado a ceder. No final de rei e peão, isso decide entre vitória e empate.', meta: 'promover', limite: 30, passos: [{ fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1', pede: 'Leve o peão até a promoção. Quando os reis ficarem frente a frente, avance o peão para e3 e passe a vez.' }] },
  { id: 'peao-passado', tema: 'Finais', nome: 'Rei na frente do peão', texto: 'Peão sozinho não ganha. O rei vai na frente abrindo caminho e o peão vem atrás.', meta: 'promover', limite: 25, passos: [{ fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', pede: 'Leve o peão até a promoção.' }] },
];
if (typeof module !== 'undefined') module.exports = { LICOES };
