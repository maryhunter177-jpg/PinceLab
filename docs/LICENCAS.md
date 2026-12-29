# Revisão de dependências da versão local

Em 28/12/2026 o usuário manteve a lista estrita de licenças e priorizou o teste local. A distribuição fica bloqueada. Nenhuma permissão excepcional foi presumida.

## Resultado da inspeção

O comando `pnpm licenses:check` percorre os pacotes instalados na árvore pnpm e o grafo Cargo para Windows x64. A inspeção do ambiente local encontrou 419 pacotes e 29 registros fora da lista permitida. Inclui ferramentas de build. Não se conclui que todos esses pacotes estão no binário final.

| Licença fora da lista | Quantidade | Caminho de exemplo |
| --- | ---: | --- |
| MPL-2.0 | 7 | tauri → tauri-utils → dom_query → cssparser |
| Unicode-3.0 | 18 | tauri → tauri-utils → urlpattern → icu_properties |
| MIT ou Apache-2.0 em conjunto com Unicode-3.0 | 1 | tauri → serde_repr → proc-macro2 → unicode-ident |
| BlueOak-1.0.0 | 3 | eslint → minimatch → @isaacs/nonrecursive-glob-match |

Os pacotes diretamente declarados têm uma opção dentro da lista. As dependências indiretas incluem também Lightning CSS na cadeia do Vite. O relatório local completo está em `artifacts/licenses.txt`. A inspeção considera MIT, Apache-2.0, BSD, ISC e Zlib. Para expressões simples com alternativas, basta uma escolha integral permitida. Em conjunções, cada termo deve ser permitido. Pacotes sem metadados ou com expressões não reconhecidas ficam para revisão.

## O que falta antes de distribuir

1. Rever os caminhos no grafo bloqueado e distinguir os componentes de execução, os geradores e as ferramentas de desenvolvimento. Manter a lista estrita em todos.
2. Examinar configurações de funcionalidades e versões estáveis das dependências principais. Vários caminhos chegam a bibliotecas de parsing e Unicode usadas pelo próprio Tauri. Substituir só o minificador de CSS não resolve o conjunto. Se uma troca de stack for indispensável, registrá-la e obter decisão antes da migração.
3. Reexecutar o inventário em ambiente limpo e auditar avisos das bibliotecas, binários, recursos do instalador e ferramentas externas. O script usa metadados de pacotes e não inspeciona arquivos internos de binários. Guardar os avisos exigidos e repetir os testes de desenho e empacotamento.
