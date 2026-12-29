# PinceLab · Diagnóstico da caneta · 28/12/2026

## Resultado no Windows x64

O executável de teste abriu no WebView2 159.0.4402.78 e usou WebGL2 com RGBA16F. A captura em `artifacts/windows.png` mostra um traço ondulado contínuo com aumento gradual de largura, inclinação de 18° e −24°, rotação de 49° e pico de 100%. A entrada foi sintética. Não houve validação física de mesa.

| Ambiente e roteiro | Amostras contabilizadas | Lotes | Processamento p95 | Retorno p95 |
| --- | ---: | ---: | ---: | ---: |
| Executável local no WebView2 com caneta simulada | 121 de 121 | 121 | 0,2 ms | 1,7 ms |
| Chromium headless com SwiftShader no último pnpm check | 122 de 122 | 110 | 20,2 ms | 89,5 ms |

O ensaio do WebView2 gerou um contato com 121 níveis de pressão até 100% e depois um movimento sem botão em posição distante. O último evento encerrou a operação sem produzir tinta. A captura foi inspecionada visualmente. Um teste anterior mostrou que esse evento poderia ligar o último ponto ao cursor em aproximação. A versão corrigida descarta essa ligação. O ensaio também confirmou que a validação Rust rejeitou uma lista JSON no lugar do objeto esperado.

O ensaio do Chromium enviou um início, 120 movimentos e uma soltura, em papel de 894 × 506 pixels CSS a 100%. As amostras foram agrupadas quando o worker estava ocupado. O renderer por software apresentou acúmulo de fila durante a compilação concorrente e superou o valor de referência de 8 ms. Não é possível atribuir o tempo a uma única causa com esse teste. Os dois roteiros medem cargas diferentes. Nenhum dos dois comprova a meta P3, que exige outro documento, hardware de referência, 30 camadas e medição de FPS.

## Como medir

1. Instale as ferramentas indicadas no README. Rode `pnpm check` e consulte `artifacts/diagnostic.json` e `artifacts/stroke.png`. A automação usa Chromium sem interface e ANGLE SwiftShader.
2. Rode `pnpm tauri build` e `node scripts/smoke-windows.mjs`. A automação inicia uma instância temporária com perfil próprio do WebView2, observa as respostas do worker e produz `artifacts/windows.json` e `artifacts/windows.png`. A instância de teste usa uma porta de depuração local apenas durante o ensaio.
3. O p95 usa a posição de ordem `ceil(0,95 × N)` dos valores crescentes. O processamento vai do início do lote no worker até a submissão dos comandos WebGL. O retorno começa no timestamp da última amostra do lote e termina quando a janela recebe o evento do worker. Os números excluem o tempo de apresentação física do monitor.
4. Para medir a mesa, siga [o roteiro manual](MANUAL_TESTS.md). Verifique os campos de amostras perdidas por retenção e lotes pendentes antes de comparar logs. A exportação conserva as últimas 16.000 amostras e os últimos 4.000 retornos.

## Verificações locais

- `pnpm check` retornou 0. ESLint, Prettier, dependency-cruiser, Clippy, rustfmt e TypeScript passaram. Vitest 23/23, Rust 3/3 e Playwright 5/5. A mensagem de encerramento do servidor Vite pelo Playwright aparece após os testes no Windows. O executor finalizou com sucesso.
- `pnpm tauri build` retornou 0 e gerou um instalador NSIS x64 de 1,53 MiB. O tamanho atende ao limite P4 nesta versão de diagnóstico. Instalação, atualização, associação e remoção continuam pendentes.
- O nome PinceLab foi verificado no cabeçalho e no título do documento na cópia offline e no WebView2. Os campos de produto e descrição nos dois binários do Windows também foram conferidos.
- SHA-256 do executável testado em `artifacts/PinceLab.exe` é `054B91C6056C58047E79A1FFABA6D3942080F8E273DFC30E6949E8AD8FF7D8BA`.
- SHA-256 de `src-tauri/target/release/bundle/nsis/PinceLab_0.1.0_x64-setup.exe` é `2746788BA993BFC9A6CEA26384C100E6EBB1EEBA819A2C59E7A42D0C81369154`.
- A [revisão de licenças](LICENCAS.md) é separada do check funcional. Há 29 registros incompatíveis com a lista do projeto. Distribuição bloqueada.
