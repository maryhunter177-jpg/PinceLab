# PinceLab · Plano de entrega

Leia a especificação integral antes de iniciar cada tarefa. As fases são sequenciais. Só abrir a próxima após comprovar o portão e registrar o resultado de `pnpm check`.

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
- O portão integral da Fase 0 permanece aberto. Não avançar para as fases 1 a 7 com base somente nesta avaliação. A bancada ainda não salva projetos nem oferece as ferramentas do editor final.
