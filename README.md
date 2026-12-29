# PinceLab para Windows

Versão local de teste da Fase 0. O programa serve para verificar a caneta e o traço. **O papel é temporário.** Fechar a janela descarta o desenho. O log é um arquivo de diagnóstico. Esta versão ainda não cria projetos nem exporta a arte.

## Como testar neste PC

1. Abra `artifacts\PinceLab.exe` com dois cliques. O Windows precisa do WebView2. Se faltar, o instalador NSIS em `src-tauri\target\release\bundle\nsis` pode baixar o componente durante a instalação.
2. Ative **Windows Ink** nas configurações do driver da mesa e reabra o programa. Confirme que o indicador **WebGL2 ativo** está verde.
3. Faça um traço leve e aumente a força aos poucos. Em **Leituras**, confira se aparece **Caneta**, se a pressão varia e se o traço engrossa. Com o mouse, a pressão de contato é sempre 100%.
4. Incline a ponta, pressione os botões e experimente a ponta borracha, se disponível. Tire o foco com Alt+Tab no meio de um traço para testar o cancelamento.
5. Clique em **Exportar log** para gravar um JSON na pasta Downloads. O programa mostra o caminho salvo. Use **Limpar** para reiniciar a medição. Esc cancela o diálogo, Tab muda o foco e Enter ativa o botão selecionado.

O log guarda coordenadas, pressão, botões, tempos e inclinação. As amostras podem revelar a forma dos gestos. Nenhuma informação é enviada automaticamente. O atalho de diagnóstico **?** na barra superior abre as orientações sobre a mesa. O adaptador WinTab só será avaliado após uma falha confirmada em hardware.

A cópia avulsa `artifacts\Teste offline.html`, quando disponível, abre no Edge ou Chrome sem servidor. O navegador controla o destino do download. Use o executável para validar o WebView2. Para recriar a cópia avulsa, execute `pnpm build` e depois `node scripts/preview.mjs`.

## Desenvolvimento

Windows 10 ou 11 x64 com Node 26.15.1, pnpm 12.31.0, Rust estável MSVC com Clippy e rustfmt, Visual Studio com ferramentas C++ para desktop, Windows SDK e WebView2. Os comandos abaixo pressupõem essas ferramentas no PATH. Para o ambiente portátil desta pasta, execute `. .\scripts\ambiente.ps1` na sessão do PowerShell.

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
pnpm dev
```

Interrompa o servidor com Ctrl+C antes de iniciar os testes ou a janela nativa na mesma porta. Use `pnpm tauri dev` para executar o desktop. Os comandos individuais são `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm test:e2e`.

```powershell
pnpm check
pnpm tauri build
node scripts/smoke-windows.mjs
pnpm licenses:check
```

O teste nativo abre uma instância temporária do aplicativo e a fecha após a verificação. Os arquivos de captura e diagnóstico ficam em `artifacts`. A revisão de licenças é separada dos testes funcionais e bloqueia distribuição enquanto houver dependências incompatíveis. Não há publicação nesta etapa.

Consulte [o plano](docs/PLAN.md), [as decisões](docs/DECISIONS.md), [o relatório](docs/DIAGNOSTICO.md) e [o roteiro para mesas reais](docs/MANUAL_TESTS.md).
