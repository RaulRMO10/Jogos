# Os jogos num contêiner, para o Google Cloud Run em São Paulo.
# Só o Node, sem dependências: o servidor entrega os jogos e leva os recados das salas (o Bingo pela internet).
# Publicar: gcloud run deploy jogos --source . (o comando completo está no README).
FROM node:24-slim
WORKDIR /app
COPY --chown=node:node . .
ENV NODE_ENV=production NUVEM=1 PORT=8080
USER node
EXPOSE 8080
CMD ["node", "servidor.mjs"]
