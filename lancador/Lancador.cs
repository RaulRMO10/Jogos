// Lançador dos jogos para Windows: liga o servidor local (node servidor.mjs --abrir) sem abrir a janela preta do console.
// O servidor abre os jogos numa janela própria e desliga sozinho quando ela fecha.
// Para compilar e criar os atalhos, dê dois cliques em lancador\instalar.cmd.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Meus Jogos")]
[assembly: AssemblyProduct("Meus Jogos")]
[assembly: AssemblyDescription("Abre os jogos numa janela própria")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

static class Lancador
{
    const string Titulo = "Meus Jogos";

    [STAThread]
    static int Main()
    {
        Application.EnableVisualStyles();

        string servidor = AchaServidor(AppDomain.CurrentDomain.BaseDirectory);
        if (servidor == null)
        {
            Aviso("Não achei o arquivo servidor.mjs.\n\nO Jogos.exe precisa ficar dentro da pasta dos jogos.", MessageBoxIcon.Warning);
            return 1;
        }

        string node = AchaNode();
        if (node == null)
        {
            var r = MessageBox.Show("Para jogar, o computador precisa do Node.js, que é gratuito.\n\nQuer abrir a página para baixar agora? Depois de instalar, clique no ícone de novo.",
                Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Information);
            if (r == DialogResult.Yes) Process.Start("https://nodejs.org/pt");
            return 1;
        }

        var info = new ProcessStartInfo(node, "\"" + servidor + "\" --abrir")
        {
            WorkingDirectory = Path.GetDirectoryName(servidor),
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        };

        Process p;
        try { p = Process.Start(info); }
        catch (Exception e)
        {
            Aviso("Não consegui iniciar o Node.js.\n\n" + e.Message, MessageBoxIcon.Error);
            return 1;
        }

        // Se o servidor já estava ligado, ele só abre a janela e sai com 0. Se cair com erro logo no começo, avisa.
        if (p.WaitForExit(4000) && p.ExitCode != 0)
        {
            Aviso("O servidor dos jogos não ligou.\n\nDê dois cliques no Jogar.cmd, na pasta dos jogos: ele mostra o motivo.", MessageBoxIcon.Warning);
            return 1;
        }
        return 0;
    }

    // O exe pode ficar na pasta dos jogos ou dentro da pasta lancador.
    static string AchaServidor(string pasta)
    {
        var d = new DirectoryInfo(pasta);
        for (int i = 0; i < 2 && d != null; i++, d = d.Parent)
        {
            string s = Path.Combine(d.FullName, "servidor.mjs");
            if (File.Exists(s)) return s;
        }
        return null;
    }

    static string AchaNode()
    {
        string caminho = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (string parte in caminho.Split(';'))
        {
            string d = parte.Trim().Trim('"');
            if (d.Length == 0) continue;
            try
            {
                string n = Path.Combine(Environment.ExpandEnvironmentVariables(d), "node.exe");
                if (File.Exists(n)) return n;
            }
            catch (ArgumentException) { }
        }
        string[] comuns = {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs\\node.exe"),
            Path.Combine(Environment.GetEnvironmentVariable("ProgramW6432") ?? "", "nodejs\\node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs\\nodejs\\node.exe")
        };
        foreach (string n in comuns) if (File.Exists(n)) return n;
        return null;
    }

    static void Aviso(string texto, MessageBoxIcon icone)
    {
        MessageBox.Show(texto, Titulo, MessageBoxButtons.OK, icone);
    }
}
