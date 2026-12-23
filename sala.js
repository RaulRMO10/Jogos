// Recados entre quem abre a sala (a mesa) e quem entra, pelo servidor dos jogos (servidor.mjs). Usado pelo Bingo e pelas salas dos outros jogos.
// A conexão fica aberta: quando a mesa sorteia, a bola chega ao celular na hora. Se a conexão cair, ela volta sozinha.
const Sala = (() => {
  const post = (url, corpo) => fetch(url, { method: 'POST', body: JSON.stringify(corpo), cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(r.status)));

  // Abre a sala no PC. Com o código e a chave de antes, retoma a mesma sala.
  async function abrir(antiga) {
    let r;
    try { r = await fetch('/__sala/nova', { method: 'POST', body: JSON.stringify(antiga || {}), cache: 'no-store' }); } catch { throw 'sem-servidor'; }
    if (r.status === 404) throw 'servidor-antigo';
    if (r.status === 429) throw 'cheio';
    if (!r.ok) throw 'sem-servidor';
    return r.json();
  }

  function ouvir(consulta, aoRecado, aoEstado) {
    let es, parado = false, volta;
    const liga = () => {
      es = new EventSource('/__sala/ouvir?' + consulta);
      es.onopen = () => aoEstado?.('ligado');
      es.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } aoRecado(m); };
      es.onerror = () => {
        aoEstado?.('caiu');
        // Fechada de vez (a sala sumiu ou o servidor reiniciou): tenta de novo daqui a pouco.
        if (es.readyState === 2 && !parado) { clearTimeout(volta); volta = setTimeout(liga, 2500); }
      };
    };
    liga();
    return { fechar() { parado = true; clearTimeout(volta); es?.close(); } };
  }

  return {
    abrir,
    mesa(codigo, chave) {
      const q = `s=${codigo}&k=${chave}`;
      return {
        ouvir: (f, e) => ouvir(q, f, e),
        mandar: (para, msg) => post(`/__sala/mandar?${q}`, { para, msg }).catch(() => {}),
        lote: lote => (lote.length ? post(`/__sala/mandar?${q}`, { lote }).catch(() => {}) : Promise.resolve()),
        fechar: () => post(`/__sala/fechar?${q}`, {}).catch(() => {}),
      };
    },
    jogador(codigo, id) {
      const q = `s=${codigo}&id=${id}`;
      return { ouvir: (f, e) => ouvir(q, f, e), mandar: msg => post(`/__sala/mandar?${q}`, { msg }) };
    },
  };
})();
