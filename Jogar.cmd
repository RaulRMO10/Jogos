@echo off
rem Dois cliques aqui: liga o servidor local e abre os jogos numa janela propria.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Para jogar, instale o Node.js: https://nodejs.org
  echo Depois, de dois cliques de novo neste arquivo.
  pause
  exit /b 1
)
start "Jogos" /min node servidor.mjs --abrir
