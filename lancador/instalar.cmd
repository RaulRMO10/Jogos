@echo off
rem Dois cliques aqui: monta o Jogos.exe (com o compilador C# que ja vem no Windows)
rem e cria o atalho "Meus Jogos" na Area de Trabalho e no Menu Iniciar.
setlocal
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo Nao achei o compilador do .NET Framework 4 neste Windows.
  echo Sem ele, use o Jogar.cmd, na pasta dos jogos.
  pause
  exit /b 1
)
"%CSC%" /nologo /target:winexe /optimize+ /utf8output /codepage:65001 /win32icon:icone.ico /r:System.Windows.Forms.dll /out:..\Jogos.exe Lancador.cs
if errorlevel 1 (
  echo Nao consegui montar o Jogos.exe.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$exe = (Resolve-Path '..\Jogos.exe').Path; $pasta = Split-Path $exe; $sh = New-Object -ComObject WScript.Shell;" ^
  "foreach ($onde in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {" ^
  "  $a = $sh.CreateShortcut((Join-Path $onde 'Meus Jogos.lnk')); $a.TargetPath = $exe; $a.WorkingDirectory = $pasta;" ^
  "  $a.IconLocation = $exe + ',0'; $a.Description = 'Abre os jogos numa janela propria'; $a.Save() }"
echo.
echo Pronto: o atalho "Meus Jogos" esta na Area de Trabalho e no Menu Iniciar.
"%SystemRoot%\System32\timeout.exe" /t 4 >nul
