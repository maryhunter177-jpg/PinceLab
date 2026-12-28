# Plano de entrega

Leia a especificação integral antes de iniciar cada tarefa. As fases são sequenciais. Só abrir a próxima após comprovar o portão e registrar o resultado de `pnpm check`.

| Fase | Estado | Entrega e condição de saída |
| --- | --- | --- |
| 0 | Em execução | Fundação, diagnóstico e traço WebGL2. Exige instalador no CI, relatório de latência e pressão, roteiro de hardware e check verde. |
| 1 | Aguardando 0 | Shell, painéis, preferências, temas, idiomas e atalhos. Persistência e lint de textos. |
| 2 | Aguardando 1 | Documento, raster, histórico, navegação, pressão e estabilizador. Propriedades de undo/redo e golden. |
| 3 | Aguardando 2 | Camadas e composição. Golden de modos e recortes. |
| 4 | Aguardando 3 | Projeto, PNG e recuperação. Round-trip e falhas de escrita. |
| 5 | Aguardando 4 | Ferramentas e cor. Seleção, bloqueios e histórico em todas as operações. |
| 6 | Aguardando 5 | Vetores e interoperabilidade. JSON idêntico e validação visual SVG. |
| 7 | Aguardando 6 | Desempenho, acessibilidade e distribuição. Evidências da seção 7 e pendências manuais. |

## Fase 0

Pasta inicialmente vazia. Verificar ferramentas locais, destino Git e acesso ao Actions. Decisões em DECISIONS.md. A comprovação física depende de testes manuais em Windows Ink.
