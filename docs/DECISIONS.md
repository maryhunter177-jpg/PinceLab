# Decisões

- Em 29/12/2026, a versão 0.2.12 mantém a edição do nome na própria lista de camadas. O lápis e o clique direito apontam para o identificador da linha, mesmo quando duas camadas têm o mesmo nome. F2 e **Camada > Renomear camada** atuam na seleção. Usar o comando de nome existente preserva o histórico e o formato de projeto. A numeração automática e os nomes já salvos permanecem como estavam.

- Em 29/12/2026, a versão local 0.2.11 passou a abrir camadas raster simples de [PSD](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/) no worker. A leitura usa os limites de documento existentes e recorre à composição salva quando necessário. Ctrl+I continua trazendo uma única referência. Para SAI e SAI2, orientar a salvar uma cópia no programa de origem e permitir escolhê-la explicitamente. Nenhum conversor externo é executado. Para [Krita](https://docs.krita.org/en/general_concepts/file_formats/file_kra.html) e [OpenRaster](https://www.openraster.org/baseline/file-layout-spec.html), ler apenas o membro exato `mergedimage.png` em memória, com limites de tamanho e validação de integridade, sem extrair caminhos do ZIP.

- Em 28/12/2026, o usuário confirmou **PinceLab** como nome do aplicativo. O nome de exibição vem de `productName`. Os pacotes usam `pincelab` e a identidade da versão local é `app.pincelab.desktop`. O instalador associa `.pincelab` e conserva `.nanquim` para compatibilidade. O identificador de esquema do log permanece estável. A cópia do briefing original é preservada.

- Usar a raiz recebida como raiz do repositório, sem diretório intermediário. A instalação de ferramentas de desenvolvimento deve preservar a configuração global sempre que possível.
- Manter a fase 0 como bancada de diagnóstico. As medições sintéticas e as observações em mesa real serão registradas separadamente.
- Em 28/12/2026, a prioridade passou a ser o teste local no computador do usuário. Adiar envio e publicação até o produto estar pronto. O fluxo de CI permanece apenas como arquivo para acionamento futuro. A validação local fica registrada separadamente do portão remoto da especificação.
- Preservar a lista estrita de licenças. A versão de avaliação local usa a stack solicitada para medir compatibilidade, com impedimento de distribuição. A verificação `pnpm licenses:check` percorre os manifestos resolvidos pelo pnpm e o grafo Cargo para Windows x64, incluindo ferramentas de compilação. Uma licença desconhecida ou não autorizada falha a verificação. Revisar os ativos e avisos separadamente antes de distribuir.
- TypeScript 7.1.2 executa o compilador. A API paralela `@typescript/typescript6` 6.0.2 satisfaz o typescript-eslint, que não carrega sob a API 7. As duas versões ficam fixadas no lockfile, conforme a [orientação de compatibilidade da Microsoft](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0).
- O nome de apresentação vem de `productName` na configuração do Tauri. O identificador do pacote e os nomes de formatos são estáveis. Usar CSP restritiva em produção e liberar somente a chamada nativa de exportação na janela principal. O comando nativo recusa conteúdo inválido e arquivos acima de 16 MiB, escolhe o destino em Downloads e usa persistência sem substituição.
- Conforme [Pointer Events](https://www.w3.org/TR/pointerevents3/), consumir o evento bruto ou o movimento, escolhendo apenas um. A lista coalescida substitui o evento pai. A caneta tem prioridade sobre o toque, e a ponta borracha permanece fixa até o fim do contato. Perda de foco ou captura descarta a operação em andamento.
- No [worker do Vite](https://vite.dev/guide/features.html#web-workers), usar cápsulas com largura proporcional à pressão em um framebuffer RGBA16F. Sem suporte, usar RGBA8. A bancada guarda os segmentos na CPU e redesenha ao mudar DPI ou restaurar o contexto. Esses segmentos não são um documento raster. Um teste longo acumula geometria até a limpeza da área. O histórico de amostras do log tem limite próprio.
- Quando já há dois lotes aguardando retorno, reunir movimentos em um único envio posterior. Preservar as amostras e a ordem entre início e fim. A interface recebe no máximo dez atualizações periódicas por segundo, sem passar a entrada de desenho pelo React. Registrar os tempos até o envio à GPU e até o retorno à janela separadamente.

## Estúdio local 0.2.0 · 28/12/2026

- O pedido atualizado antecipou o estúdio e sua entrega local. O diagnóstico anterior permanece acessível em Ajuda, com sessão de entrada e worker próprios. A interface principal fica inerte durante a medição.
- O editor recebe comandos versionados e lotes de coordenadas transferíveis. A composição e o traçado raster/vetorial são processados em CPU no worker. O WebGL2 apresenta os pixels e o limite da seleção no OffscreenCanvas. A miniatura recebe uma cópia reduzida. O fundo do papel é independente da interface e da arte.
- O histórico compartilha as camadas inalteradas e copia os pixels editados. Limites de 201 estados e 512 MiB de buffers raster no histórico. O documento permite até 8192 px por lado, 128 camadas, 12 níveis e 384 MiB de pixels raster. Imagens grandes e muitas camadas exigem mais memória transitória e podem reduzir a fluidez.
- O projeto usa JSON versionado e RGBA comprimido por camada. Ver [formato](FILE_FORMAT.md). O Rust permite acesso aos destinos selecionados no diálogo do Windows, valida nome e tamanho e grava em temporário antes de substituir. O fechamento com alterações pede uma decisão.
- A interface usa pt-BR, en-US e es, variáveis CSS e preferências locais. SVG preserva caminhos e omite raster e vetores recortados sobre bases raster ausentes. A distribuição externa continua suspensa até a revisão das licenças.

- A solicitação adicional de vários formatos motivou **Salvar como…** com sete opções e acesso por Ctrl+Shift+S. A única opção que registra a revisão como salva é o projeto editável. Uma exportação de imagem deixa ativo o aviso de alterações pendentes.

## Referências locais 0.2.1 · 28/12/2026

- Arquivo local, imagem colada e arquivo solto sobre o editor usam a mesma prévia. O comando de importação trabalha sobre uma cópia. A camada de desenho vem selecionada por padrão para proteger o original durante o traçado.
- A leitura usa WebView2, leitores locais em worker e, quando necessário, codecs já instalados no Windows. O comando nativo recebe bytes, sem acesso a caminhos arbitrários. Não há busca de imagens pela rede nem dependência de um conversor externo.
- A prévia é reduzida. A confirmação usa a resolução original, com média ponderada por área na redução e interpolação bilinear na ampliação. As cores são ponderadas pelo alfa para evitar contornos de pixels transparentes. Os limites são verificados antes de inserir as camadas em uma única revisão.

## Navegação com caneta 0.2.2 · 28/12/2026

- O driver define quais eventos representam os botões físicos. A área do editor aceita os sinais de caneta e mouse equivalentes a Meio/Avançar e Direito/Voltar. É possível inverter os dois grupos localmente. F8 e F7 fornecem uma alternativa configurável no perfil da mesa quando o sistema intercepta cliques ou envia outro comando.
- Cada pressão lateral aciona uma etapa, inclusive em amostras agrupadas. O gesto iniciado como navegação permanece assim até a liberação. O desenho em andamento tem prioridade. O diagnóstico continua recebendo as amostras originais.
- A transformação da vista mantém o ponto sob o cursor e usa os passos da barra superior. Ctrl ativa a rotação de 15° também na roda. Nenhuma dessas operações modifica o documento ou o histórico.

## Correção para One by Wacom 0.2.3 · 28/12/2026

- A posição em relação à ponta identifica os botões mesmo quando a caneta muda de orientação. O botão mais perto aproxima e, com Ctrl, gira a vista à esquerda. O mais distante afasta e, com Ctrl, gira à direita. Cada passo de rotação tem 15°. F8 e F7 correspondem ao botão perto e ao distante, respectivamente.
- O perfil local usa Panorâmica/Rolagem no botão perto da ponta e clique direito no mais distante. O primeiro pode não gerar um clique no WebView2. O adaptador Windows recebe [Raw Input](https://learn.microsoft.com/windows/win32/inputdev/about-raw-input) em primeiro plano e filtra a coleção HID específica da CTL-472 (056a:037a, página FF00, uso 000A). Os [parâmetros do relatório](https://github.com/hawku/TabletDriver/blob/master/TabletDriverService/config/tablet.cfg#L169-L181) correspondem à coleção de 11 bytes identificada no computador de teste.
- Apenas mudanças do botão próximo são enviadas à janela principal, com estado de Ctrl e posição relativa do cursor. Os sinais de movimento, pressão, borracha e botão distante continuam no adaptador anterior. O aplicativo descarta sinais duplicados, ignora o gesto de rolagem enquanto o botão está pressionado e mantém o desenho em andamento. Não altera o perfil do driver.

## Edição direta de linhas 0.2.4 · 29/12/2026

- O worker decide o alvo na camada ativa no início do gesto. Linha e Editar nós priorizam os pontos e as alças visíveis num raio de 9 px da tela. O traço aceita um novo ponto na projeção mais próxima, considerando também a espessura. O clique direito fora do traço volta à navegação pelo ponto original da tela. A decisão vale até soltar ou cancelar.
- A divisão de um segmento cúbico usa de Casteljau e interpola a pressão. Um clique mantém a geometria. O arraste move o ponto com as alças e Ctrl ao iniciar o arraste cria uma tangente em um canto interno sem alças. O mesmo objeto recebe a alteração, com uma entrada de histórico por gesto confirmado. O formato de projeto permanece compatível.

## Camada ativa e reordenação 0.2.5 · 29/12/2026

- A pedido do usuário, a troca de ferramenta e a importação padrão preservam a identidade da camada ativa. Tanto a camada inicial como as criadas manualmente aceitam imagem, pintura e formas editáveis. Os vetores ficam sobre a parte raster. O compositor aplica opacidade, mesclagem e recorte ao conjunto. Para desenhar em uma pasta, selecione uma camada dentro dela.
- O formato 1 permanece disponível para leitura e gravação de projetos com um único tipo de conteúdo por camada. O formato 2 acrescenta a combinação de pixels e vetores na mesma camada. O leitor valida os dois conteúdos antes de descomprimir. O limite de memória considera todos os buffers de pixels.
- Importar, arrastar um arquivo ou colar compõe a imagem na camada ativa. Sem camada separada, a opacidade escolhida vale só para os pixels importados. Criar uma camada de desenho acima é uma escolha explícita em cada importação.
- A borracha corta trechos de contornos vetoriais e mantém as curvas restantes editáveis. Formas preenchidas são apagadas como objetos inteiros. Uma seleção raster restringe a borracha a pixels. Um gesto sem efeito não registra edição.
- O arraste pelo nome usa eventos de ponteiro com captura, rolagem nas bordas e cancelamento. O comando de reordenação usa os identificadores de origem e destino e preserva os filhos de grupos. O histórico guarda uma operação por mudança de ordem.

## Contornos na Camada 1 · 0.2.6 · 29/12/2026

- O atalho de renderização que usa diretamente os pixels da única camada agora exige ausência de formas. A folha e o navegador recebem a mesma composição. O compositor pode reutilizar o resultado isolado de uma camada mista se a camada seguinte não precisar dele como máscara de recorte. Os pixels do documento e o cache vetorial continuam protegidos.
- O caminho SVG transparente mantém a área de interação. Só pontos e alças recebem o azul de edição. Uma reta precisa de contorno para aparecer e usa a cor primária mesmo após uma forma com apenas preenchimento.
- O painel identifica a combinação de pixels e vetores na linha da própria camada. Seu olho controla todo o conteúdo. A correção preserva o formato do projeto, a ordem das camadas e a criação manual.

## Pressão vetorial · 0.2.7 · 29/12/2026

- Linha e Caneta Bézier compartilham a preferência local de pressão na espessura, inicialmente ativa. A configuração é capturada no início do gesto com caneta e vale para pontos novos. Mouse, formas geométricas e caneta sem informação de pressão mantêm a largura fixa. A edição de nós e alças preserva os valores do caminho.
- Na reta, a distância à origem posiciona as leituras no segmento, inclusive com Shift. Ao encurtar o segmento, as amostras além da ponta saem do perfil. O motor limita o histórico temporário a 256 leituras e retém até 16 nós com desvio de pressão superior a 0,04 em relação à interpolação linear, respeitando a distância mínima de 6 px de tela entre nós internos e seus vizinhos.
- Em Bézier, o pico durante o contato define a largura no ponto de ancoragem. Levantar a ponta não zera o último valor. A alça controla a geometria. A espessura mínima com pressão positiva é 5% da largura selecionada.
- A largura usa o campo opcional `pressure` dos nós já aceito pelo leitor. O valor integral pode ser omitido. O SVG de largura variável usa o mesmo contorno do desenho. Não há migração de arquivo.

## Atualização do código no GitHub · 29/12/2026

O envio das alterações até a versão 0.2.7 inclui código-fonte, testes e documentação. O README distingue o ZIP de código do instalador para Windows. A distribuição dos binários continua condicionada à [revisão das dependências](LICENCAS.md).

## Instalador de teste 0.2.12 · 29/12/2026

O pedido de atualização pública substitui a pausa na distribuição. A tag `v0.2.12` identifica o código compilado. A comparação completa com o inventário anterior confirmou as mesmas versões das dependências, inclusive as 29 exceções documentadas na [revisão de licenças](LICENCAS.md). O verificador estrito continua ativo. A publicação permanece marcada como versão de teste, com avisos, fontes MPL e SHA-256. O instalador foi baixado e comparado sem executá-lo.

## Instalador de teste 0.2.7 · 29/12/2026

Após o pedido de disponibilização do instalador, a exceção para MPL-2.0, Unicode-3.0 e BlueOak-1.0.0 ficou limitada às versões inventariadas nesta publicação. O verificador padrão foi preservado. A versão de teste contém o instalador sem assinatura digital, os avisos, os pacotes de fontes MPL e as somas SHA-256. O download público foi comparado com o instalador local sem executá-lo.

## Linha com dois pontos iniciais · 0.2.8 · 29/12/2026

A ferramenta Linha separa os pontos editáveis das leituras de pressão. Ao inserir um ponto, a largura é interpolada no local e as amostras passam para os dois trechos correspondentes. A borracha recorta o perfil junto com a curva. A leitura preserva todos os nós existentes de projetos antigos, pois não há como distinguir os criados à mão dos que vieram da pressão. A ferramenta Caneta Bézier mantém um ponto por toque.

## Versão na barra de título · 29/12/2026

A janela do Windows, o estúdio e o diagnóstico mostram o nome definido em `productName` e a versão de `package.json`. O Tauri lê esse mesmo arquivo ao compilar. A versão faz parte do título e não altera os nomes sugeridos para salvar desenhos.

## Nome do projeto · 0.2.9 local · 29/12/2026

O nome vem do arquivo escolhido pelo usuário, sem a extensão final `.pincelab`. A janela nativa envia ao estúdio apenas o nome do arquivo e seu conteúdo. O estúdio adota o novo título depois que o motor aceita o projeto ou que o Windows confirma a gravação. Um arquivo renomeado pelo Explorador também abre com o nome atualizado. O formato em disco permanece igual.

O ícone da folha, o título e o menu Arquivo abrem a mesma caixa de edição. A mudança de nome entra no aviso de alterações pendentes e sugere o destino do próximo salvamento. O usuário confirma o destino no Windows. Exportar uma imagem preserva o título e o estado de salvamento do projeto.

## Abrir imagens como documentos · 0.2.10 local · 29/12/2026

O seletor de abertura aceita todos os arquivos. O diálogo de gravação continua validando a extensão do formato escolhido. A plataforma trata os projetos como texto e mantém os dados das imagens em formato binário. O comando de abertura de imagem reutiliza os leitores de importação e transfere os pixels para o motor, que valida as dimensões e o tamanho do buffer antes de trocar o documento e reiniciar o histórico. Ctrl+I continua inserindo uma referência no documento atual.
