# Revisão de dependências

## Versão de teste 0.2.12 · 29/12/2026

O inventário foi gerado novamente e comparado com o da 0.2.7. Os 419 pacotes mantêm os mesmos nomes, versões, licenças e caminhos de dependência. O comando `pnpm licenses:check` continua retornando código 1 pelos mesmos 29 registros indiretos. A [versão de teste 0.2.12](https://github.com/maryhunter177-jpg/PinceLab/releases/tag/v0.2.12) mantém a exceção restrita a essas versões dos pacotes. A lista padrão permanece inalterada.

O instalador do commit `77c28ea` tem SHA-256 `bd7cd4ff3c8f00f8d2c7d84be646b99e5078bc7e69bc1d26318cee558ea62b2a`. Foram regenerados os [avisos de terceiros](https://github.com/maryhunter177-jpg/PinceLab/releases/download/v0.2.12/THIRD-PARTY-NOTICES.txt) e verificadas as [cinco fontes MPL](https://github.com/maryhunter177-jpg/PinceLab/releases/download/v0.2.12/PinceLab-0.2.12-MPL-sources.zip) contra o `Cargo.lock`. Os quatro arquivos baixados do GitHub conferem com os locais.

## Versão de teste 0.2.7

Em 29/12/2026, após a revisão do inventário, a versão de teste [0.2.7 para Windows x64](https://github.com/maryhunter177-jpg/PinceLab/releases/tag/v0.2.7) foi liberada com uma exceção específica para os 29 registros abaixo. A lista padrão do projeto continua estrita para as próximas versões.

O instalador corresponde ao código `d6cf7af` e tem SHA-256 `69b0447b67f1222b9a34219a13d2d034d30153c2b4fdf19422ea429f7cea0bea`. A publicação inclui os [avisos e textos de licença](https://github.com/maryhunter177-jpg/PinceLab/releases/download/v0.2.7/THIRD-PARTY-NOTICES.txt) e as [fontes dos cinco componentes Rust sob MPL 2.0](https://github.com/maryhunter177-jpg/PinceLab/releases/download/v0.2.7/PinceLab-0.2.7-MPL-sources.zip). Os arquivos de código-fonte foram comparados com os hashes de `Cargo.lock`.

## Resultado da inspeção

O comando `pnpm licenses:check` percorre os pacotes instalados na árvore pnpm e o grafo Cargo para Windows x64. A inspeção do ambiente local encontrou 419 pacotes e 29 registros fora da lista permitida. Inclui ferramentas de build. Não se conclui que todos esses pacotes estão no binário final.

| Licença fora da lista | Quantidade | Caminho de exemplo |
| --- | ---: | --- |
| MPL-2.0 | 7 | tauri → tauri-utils → dom_query → cssparser |
| Unicode-3.0 | 18 | tauri → tauri-utils → urlpattern → icu_properties |
| MIT ou Apache-2.0 em conjunto com Unicode-3.0 | 1 | tauri → serde_repr → proc-macro2 → unicode-ident |
| BlueOak-1.0.0 | 3 | eslint → minimatch → @isaacs/nonrecursive-glob-match |

Os pacotes diretamente declarados têm uma opção dentro da lista. As dependências indiretas incluem também Lightning CSS na cadeia do Vite. O relatório local completo está em `artifacts/licenses.txt`. A inspeção considera MIT, Apache-2.0, BSD, ISC e Zlib. Para expressões simples com alternativas, basta uma escolha integral permitida. Em conjunções, cada termo deve ser permitido. Pacotes sem metadados ou com expressões não reconhecidas ficam para revisão.

## Verificações para as próximas versões

1. Rever os caminhos no grafo bloqueado e distinguir os componentes de execução, os geradores e as ferramentas de desenvolvimento. Manter a lista estrita em todos.
2. Examinar configurações de funcionalidades e versões estáveis das dependências principais. Vários caminhos chegam a bibliotecas de parsing e Unicode usadas pelo próprio Tauri. Substituir só o minificador de CSS não resolve o conjunto. Se uma troca de stack for indispensável, registrá-la e obter decisão antes da migração.
3. Reexecutar o inventário em ambiente limpo e auditar avisos das bibliotecas, binários, recursos do instalador e ferramentas externas. O script usa metadados de pacotes e não inspeciona arquivos internos de binários. Guardar os avisos exigidos e repetir os testes de desenho e empacotamento.
