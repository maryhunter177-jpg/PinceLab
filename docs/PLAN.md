# PinceLab · Plano de entrega

Leia a especificação integral antes de iniciar cada tarefa. A solicitação posterior de 28/12 pede integrar agora o estúdio, testar e substituir a versão local. A validação desta entrega usa os requisitos do pedido atualizado e não depende de publicação.

## Publicação de teste · 0.2.12 · 29/12/2026

- Código e [instalador Windows x64](https://github.com/maryhunter177-jpg/PinceLab/releases/tag/v0.2.12) publicados. A tag aponta para `77c28ea`. Os downloads do instalador, avisos, fontes MPL e somas foram conferidos byte a byte.
- Verificação estrita de licenças com os mesmos [29 registros fora da lista](LICENCAS.md). Instalador sem assinatura. Instalação em outra máquina e teste com mesa física permanecem PENDENTE-MANUAL.

## Renomear camadas · 0.2.12 local · 29/12/2026

- Clique no lápis da linha, dê duplo clique ou clique com o botão direito no nome. Para a camada ativa, use F2 ou **Camada > Renomear camada**. Enter ou um clique fora confirma. Esc cancela. Um campo vazio mantém o nome anterior.
- Caneta física PENDENTE-MANUAL em [A3](MANUAL_TESTS.md).
- Passaram `pnpm check` com 201 testes TypeScript, 14 Rust e 47 Playwright, e `pnpm tauri build` com instalador x64. Conferidos a edição de uma camada não selecionada, o cancelamento, o histórico e os nomes após salvar e reabrir. O executável em `artifacts` confere por SHA-256 com o build e é o destino do atalho. A 0.2.11 ficou em backup.

## Desenhos de outros programas · 0.2.11 local · 29/12/2026

- Ctrl+O preserva camadas raster compatíveis de PSD e abre a composição de KRA e ORA. Ctrl+I usa a imagem combinada. A escolha de arquivos SAI e SAI2 apresenta instruções para abrir uma cópia exportada no programa de origem. A leitura direta desses dois formatos permanece indisponível.
- Em leitura local com o decodificador de PSD, 64 desenhos abriram com camadas e dois PSD RGB de 16 bits abriram combinados. Seis arquivos auxiliares com extensão PSD não continham desenhos e foram rejeitados. A comparação com a composição armazenada revelou diferenças de cor em regiões de recorte. O estúdio avisa sobre essa possibilidade e indica como importar a composição.
- Os testes no seletor do Windows e a conferência de uma cópia exportada pelo SAI estão PENDENTE-MANUAL em [A2](MANUAL_TESTS.md).
- Passaram `pnpm check` (194 testes TypeScript, 14 Rust e 46 Playwright), a rodada ampliada de 201 testes TypeScript, lint, tipos e o teste adicional de orientação, recorte e cancelamento de importação em Playwright. O Tauri compilou o instalador x64 e o executável local. O SHA-256 da cópia em `artifacts` confere com o build, o atalho aponta para ela e a 0.2.10 foi preservada em backup.

## Abertura de imagens · 0.2.10 local · 29/12/2026

- **Arquivo > Abrir** (Ctrl+O) aceita projetos e imagens e oferece o filtro **Todos os arquivos**. Os [formatos e limites](FILE_FORMAT.md) são os mesmos usados pela importação de imagens. O arquivo original é preservado.
- Passou `pnpm check` com 193 testes TypeScript, 14 Rust e 44 Playwright. Entre os casos novos estão JPEG em tamanho original, PNG com transparência, SVG, PPM, WebP e preservação do desenho após falha ou cancelamento. A versão web de produção abriu 58 imagens locais em uma verificação de leitura sem janelas visíveis.
- O seletor nativo do Windows permanece PENDENTE-MANUAL em [A1](MANUAL_TESTS.md).
- O Tauri gerou o executável e o instalador x64. O executável local 0.2.10 confere por SHA-256 com a compilação e é o destino do atalho da Área de Trabalho. A 0.2.9 foi preservada em backup.

## Nome do projeto · 0.2.9 local · 29/12/2026

- O nome aparece no título do Windows e na barra do documento. Clique na folha com **+** ou no nome para editar. Também é possível nomear em **Arquivo > Novo** ou usar **Arquivo > Renomear projeto**.
- Passaram lint, tipos e 192 testes de TypeScript. Após corrigir uma asserção que comparava a resposta do aplicativo com os bytes em disco, passaram os 13 testes Rust e os 6 testes de interface de `studio.spec.ts`. O caso novo cobre renomear, cancelar, reabrir com outro nome, rejeitar arquivo inválido, exportar e iniciar outro projeto.
- Diálogo nativo do Windows e título na janela física ficam PENDENTE-MANUAL em [N1](MANUAL_TESTS.md). A abertura de janelas de teste continua suspensa.
- O build Tauri gerou o executável e o instalador x64. O atalho da Área de Trabalho aponta para a versão local 0.2.9 em `artifacts/PinceLab.exe`, conferida por SHA-256. A versão anterior foi preservada em backup.

## Linha com dois pontos · 0.2.8 local · 29/12/2026

- Novas linhas guardam as variações de pressão separadas dos dois pontos editáveis. Puxar um trecho cria um ponto e Ctrl permite curvar. Os pontos já salvos permanecem intactos.
- Passaram lint, tipos, 189 testes TypeScript e 12 Rust. No Playwright, 40 casos passaram na suíte e o caso restante passou na repetição após corrigir a expectativa de seleção ao desfazer. A Wacom física continua PENDENTE-MANUAL em [V2](MANUAL_TESTS.md).
- Builds da interface e do Tauri concluídos. Executável 0.2.8 conferido por SHA-256 e atalho verificado. A versão pública permanece 0.2.7.
- O título do Windows acompanha a versão do aplicativo. O teste de preferências no Playwright conferiu a versão no estúdio, na aba do navegador e no diagnóstico, incluindo a troca de idioma e a recarga.

## Espessura vetorial por pressão 0.2.7 · 29/12/2026

Linha captura a variação ao arrastar. Caneta Bézier registra a força máxima de cada toque no nó correspondente. A opção compartilhada **Pressão na espessura** fica salva localmente. Os testes verificam os pixels do traço, o perfil no projeto reaberto, as alças, o SVG, o mouse e a caneta simulada sem pressão.

- Passaram `pnpm check` com 185 testes TypeScript, 12 Rust e 41 Playwright. Acrescentei dois casos de amostragem e repeti a suíte TypeScript com 187 testes aprovados, a verificação de tipos e o lint dos testes alterados.
- Passaram `npm run build`, `pnpm tauri build` e o teste HTML offline. A captura local `artifacts/pressao-vetorial.png` mostra duas curvas com perfis diferentes na Camada 1. O atalho da Área de Trabalho aponta para `artifacts/PinceLab.exe` 0.2.7, conferido por SHA-256 e com backup da versão anterior.
- Wacom física e driver com Windows Ink ligado ou desligado permanecem PENDENTE-MANUAL em [V2 e V3](MANUAL_TESTS.md).

## Contornos e visibilidade 0.2.6 · 29/12/2026

O teste a 70% de zoom mediu RGB (20, 140, 216) no centro da linha preta antes da correção. Depois, mediu preto (0, 0, 0) nos dois traços, inclusive com a seleção ativa. O teste também verifica o navegador, a troca de ferramenta, a criação e o desfazer de uma camada vazia e o olho da Camada 1. Outro caso confirma a cor primária após usar uma forma sem contorno.

- Passaram `pnpm check` com 182 testes TypeScript, 12 Rust e 39 Playwright, `npm run build` e o teste da cópia HTML offline. Conferi o indicador da camada em português, inglês e espanhol e a exibição de linhas e elipse nos dois temas.
- `pnpm tauri build` gerou o executável e o instalador NSIS x64. O atalho da Área de Trabalho aponta para `artifacts/PinceLab.exe` 0.2.6, com o mesmo SHA-256 da compilação. A versão anterior foi preservada em backup.
- A caneta física permanece PENDENTE-MANUAL em [C3](MANUAL_TESTS.md).

## Camadas e borracha 0.2.5 · 29/12/2026

Desenho, importação e borracha usam a camada selecionada. A referência entra na Camada 1 de um projeto novo. Somente uma escolha explícita cria uma camada de desenho por cima. A lista permite reordenar camadas e pastas pelo nome.

- Passaram lint, tipos, 182 testes TypeScript e 12 Rust. Dos 37 testes Playwright, 36 passaram na execução completa. A verificação de rolagem exigia 60 px onde a lista tinha 37 px disponíveis. Com 14 camadas, o teste passou a verificar os dois extremos calculados pelo navegador. Os três testes de reordenação passaram na repetição, assim como os tipos, ESLint e Prettier do ajuste.
- Passaram os builds web e Tauri e a verificação da cópia HTML offline. O binário 0.2.5 em `artifacts/PinceLab.exe` foi conferido por SHA-256 e o atalho da Área de Trabalho aponta para ele. O executável anterior foi preservado e a sessão existente ficou aberta.
- A verificação com caneta física permanece PENDENTE-MANUAL em [C1 e C2](MANUAL_TESTS.md).

## Edição direta de linhas 0.2.4 · 29/12/2026

Na camada vetorial ativa, Linha e Editar nós inserem e movem pontos durante o mesmo gesto. Ctrl ao arrastar um canto cria alças de curva. O botão direito fora do traço e dos controles mantém os atalhos de navegação.

- Os testes de geometria cobrem retas, curvas, pressão e fechamento. Os testes do editor conferem o histórico, o cancelamento, o bloqueio de camada e a edição de uma curva após salvar e reabrir o projeto.
- `pnpm check` passou com 160 testes TypeScript, 12 Rust e 32 Playwright, incluindo a edição com zoom de 70% e rotação de 30°. Passaram também `npm run build`, `pnpm tauri build` e o teste da cópia HTML offline. O executável 0.2.4 foi atualizado com backup. O SHA-256 corresponde ao binário compilado e o atalho da Área de Trabalho aponta para `artifacts/PinceLab.exe`.
- O teste com a caneta física permanece PENDENTE-MANUAL em [V1](MANUAL_TESTS.md).

## One by Wacom 0.2.3 · entregue localmente em 28/12/2026

O botão vermelho perto da ponta aproxima e, com Ctrl, gira a vista 15° à esquerda. O botão azul mais distante afasta e, com Ctrl, gira 15° à direita. A janela ativa possui um leitor para o botão próximo da CTL-472 configurado como Panorâmica/Rolagem. O perfil da mesa foi preservado.

- A enumeração local confirmou a coleção HID da CTL-472 e o tamanho de relatório de 11 bytes. Passaram 147 testes TypeScript, 12 Rust e 24 Playwright. A suíte simulou as transições do botão, os eventos de rolagem e clique duplicados e as combinações com Ctrl. Passaram também as verificações de tipos e código, os builds web e Tauri e o teste da cópia HTML offline.
- Conferidos versão e SHA-256 do executável em `artifacts/PinceLab.exe` e destino do atalho da Área de Trabalho. A atualização manteve a sessão do usuário aberta. A validação dos cliques reais na versão nova permanece PENDENTE-MANUAL em [B3](MANUAL_TESTS.md).

## Botões da caneta 0.2.2 · entregue localmente em 28/12/2026

Os dois botões laterais controlam o zoom e, com Ctrl, giram a vista em passos de 15°. A área de desenho reconhece cliques compatíveis de mouse. A inversão de botões fica em Ajuda > Atalhos de teclado e caneta. F8 e F7 servem para drivers configurados com teclas.

- Passaram `pnpm check` (147 testes TypeScript, 10 Rust e 23 Playwright), `npm run build`, `pnpm tauri build` e a verificação do HTML offline. Com eventos simulados foram verificados a posição sob a ponta na vista espelhada, a ausência de traços acidentais, o histórico, a persistência da inversão e o desenho após os cliques.
- Executável em `artifacts/PinceLab.exe` conferido por versão e SHA-256. O atalho da Área de Trabalho aponta para esse arquivo. A sessão anterior permaneceu em execução. Nenhuma janela nativa foi iniciada ou fechada durante a atualização.
- PENDENTE-MANUAL para os sinais reais de cada driver e a posição física dos botões. Ver B1 e B2 em [testes manuais](MANUAL_TESTS.md).

## Importação 0.2.1 · entregue localmente em 28/12/2026

O estúdio aceita arquivos de imagem por Ctrl+I, colagem e arrastar e soltar. A prévia ajusta escala proporcional, posição e opacidade. A confirmação cria a referência e, por padrão, seleciona uma camada de desenho separada. Veja os [formatos e limites](FILE_FORMAT.md).

- Passaram as verificações de código e tipos, 137 testes TypeScript, 10 Rust e 18 Playwright sem janela visível. Os testes de importação conferiram pixels, histórico, isolamento entre camadas, erros, cancelamento e leitura de vários formatos. A cópia HTML foi testada offline.
- Os builds de produção do frontend e do Tauri x64 foram concluídos. O executável em `artifacts/PinceLab.exe` confere com a versão 0.2.1 compilada e é o destino do atalho da Área de Trabalho. A versão anterior foi preservada em cópia de segurança. Nenhuma publicação foi feita.
- Não houve abertura do aplicativo nativo nesta verificação. A integração manual com o Explorador, a área de transferência do Windows e codecs HEIF permanece em [testes manuais](MANUAL_TESTS.md).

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
