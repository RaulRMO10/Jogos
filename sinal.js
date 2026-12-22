// Só no servidor local (Jogar.cmd): avisa que a janela do jogo continua aberta, para ele desligar sozinho quando ela fechar.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { const vivo = () => fetch('/__vivo', { cache: 'no-store' }).catch(() => {}); vivo(); setInterval(vivo, 20000); }
