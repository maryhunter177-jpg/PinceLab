# PinceLab · Plano de entrega

Leia a especificação integral antes de iniciar cada tarefa. A solicitação posterior de 28/12 pede integrar agora o estúdio, testar e substituir a versão local. A validação desta entrega usa os requisitos do pedido atualizado e não depende de publicação.

## Estúdio 0.2 · versão local de teste

1. Integração local do documento, entrada, histórico, interface, camadas e ferramentas.
2. Projeto JSON, exportações e diagnóstico secundário.
3. Verificações funcionais e visuais, build Windows e validação do atalho. A distribuição continua suspensa.

### Validação em 28/12/2026

- Passaram `npm run build`, `pnpm check` e `pnpm tauri build`. Foram 113 testes TypeScript, 7 Rust e 14 Playwright. PNG, WebP, BMP e TIFF foram decodificados em testes. O projeto híbrido foi salvo e reaberto no navegador. A cópia HTML passou no teste offline.
- A versão 0.2.0 em `artifacts/PinceLab.exe` foi comparada ao binário final por SHA-256. O atalho da Área de Trabalho aponta para esse destino sem argumentos. A versão anterior foi preservada na pasta local de ferramentas.
- Uma compilação intermediária desenhou no WebView2 e gravou um projeto com o traço simulado. O diálogo do Windows escolheu Documentos em vez da pasta temporária. O arquivo foi identificado e movido para a pasta de teste. Após a solicitação do usuário, os ensaios com janelas foram encerrados. O executável final com sete formatos não foi aberto. Não iniciar outras janelas de teste sem solicitação do usuário.
- PENDENTE-MANUAL para mesa física, reabertura via seletor nativo, interoperabilidade em outros editores e desempenho sob carga. Não publicar.

## Plano original e situação anterior à integração

| Fase | Estado | Entrega e condição de saída |
| --- | --- | --- |
| 0 | Teste local | Fundação, diagnóstico e traço WebGL2. Verificação local aprovada. Geração em CI adiada a pedido do usuário. |
| 1 | Aguardando 0 | Shell, painéis, preferências, temas, idiomas e atalhos. Persistência e lint de textos. |
| 2 | Aguardando 1 | Documento, raster, histórico, navegação, pressão e estabilizador. Propriedades de undo/redo e golden. |
| 3 | Aguardando 2 | Camadas e composição. Golden de modos e recortes. |
| 4 | Aguardando 3 | Projeto, PNG e recuperação. Round-trip e falhas de escrita. |
| 5 | Aguardando 4 | Ferramentas e cor. Seleção, bloqueios e histórico em todas as operações. |
| 6 | Aguardando 5 | Vetores e interoperabilidade. JSON idêntico e validação visual SVG. |
| 7 | Aguardando 6 | Desempenho, acessibilidade e distribuição. Evidências da seção 7 e pendências manuais. |

## Fase 0

### Entrega local de 28/12/2026

A pasta recebida estava vazia. Especificação original preservada byte a byte. Repositório e commits locais. O usuário priorizou testar no próprio computador e adiou qualquer publicação.

- Implementados o adaptador de entrada, a bancada em português, o worker WebGL2, o gráfico de pressão, o log JSON local e o pacote Windows. Incluídos textos equivalentes em inglês. A seleção persistente de idioma pertence à Fase 1.
- `pnpm check` passou no Windows x64, incluindo 23 testes TypeScript, 3 Rust e 5 Playwright. A suíte inclui ensaios de pixels nos dois formatos, pressão, ponta borracha, perda de foco e exportação. Em teste nativo, foi detectada uma reta ao interromper um gesto com um movimento sem botão longe do último contato. A correção encerra o gesto sem incluir a coordenada de aproximação.
- O instalador NSIS foi gerado localmente. O fluxo de CI está inativo até acionamento manual. O resultado local não registra uma execução remota. Nenhuma publicação ou instalação foi feita.
- [Relatório de diagnóstico](DIAGNOSTICO.md), [decisões](DECISIONS.md), [testes físicos pendentes](MANUAL_TESTS.md) e [impedimentos de licença](LICENCAS.md).
- A versão 0.1 era apenas uma bancada local de diagnóstico. O usuário autorizou explicitamente a substituição pelo estúdio sem publicação.
