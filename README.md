# PinceLab para Windows

O PinceLab é um estúdio de ilustração para Windows. Você pode combinar pintura, imagens de referência e curvas vetoriais na mesma camada ou separar os elementos em camadas.

**[Baixar PinceLab 0.2.12 para Windows 10 e 11 (64 bits)](https://github.com/maryhunter177-jpg/PinceLab/releases/download/v0.2.12/PinceLab_0.2.12_x64-setup.exe)**

Abra o arquivo `.exe` em Downloads e siga as instruções do instalador. Você pode abrir o PinceLab pelo menu Iniciar. Não é necessário instalar Node.js nem compilar o projeto.

Esta versão de teste ainda não tem assinatura digital. O Windows pode mostrar um aviso de editor desconhecido. Confira o SHA-256 e os [avisos de terceiros na página da versão](https://github.com/maryhunter177-jpg/PinceLab/releases/tag/v0.2.12).

![PinceLab em tema escuro com um desenho a lápis, três camadas e o histórico de edição](docs/images/pincelab-estudio.png)

## Estúdio de ilustração 0.2.12 · versão de teste

O estúdio abre com uma folha branca de 1600 × 1200 px e requer WebView2 e WebGL2. Se você baixou o código-fonte, siga as instruções de [desenvolvimento](#desenvolvimento) para executar o aplicativo.

### Novidades desde a 0.2.7

- **Abrir desenhos** com Ctrl+O. O PinceLab recupera camadas raster simples de PSD RGB de 8 bits e abre a imagem combinada de arquivos KRA e ORA. Para SAI e SAI2, exporte uma cópia em PSD ou PNG no PaintTool SAI. Veja os [formatos e limites](docs/FILE_FORMAT.md).
- **Renomear projetos e camadas**. Clique no nome do projeto na barra superior. Para editar o nome da camada ativa, pressione F2 ou clique no lápis ao lado dela. Enter confirma e Esc cancela.
- **Modelar linhas**. Uma linha nova começa com dois pontos editáveis e guarda as variações de pressão. Puxe o traço para acrescentar um ponto ou segure Ctrl ao puxar para curvar.

### Desenhar sobre uma referência

1. Clique em **Importar imagem** (Ctrl+I), arraste um arquivo local para a folha ou cole uma imagem copiada (Ctrl+V). No navegador, escolha **Copiar imagem**. Um link sozinho não contém a imagem.
2. Na prévia, reduza a **Escala** para diminuir o desenho mantendo as proporções. Arraste a imagem ou use as setas para posicioná-la. Para enxergar bem os seus traços, experimente **30% de opacidade**. A parte fora da folha será recortada ao confirmar.
3. Confira o nome da camada na prévia e clique em **Importar**. A imagem entra na camada selecionada, inicialmente **Camada 1**. A opacidade escolhida na prévia afeta só a imagem importada. O pincel fica pronto para desenhar na mesma camada.
4. Se quiser ocultar a referência depois, marque **Criar uma camada de desenho acima da imagem** antes de importar. O PinceLab cria uma camada vazia acima da que recebeu a imagem. Ao terminar, use o olho da camada de referência para ocultá-la e exporte o desenho.

É possível importar PNG, JPG, WebP, GIF, BMP, ICO, SVG, AVIF, TIFF e outros [formatos de imagem](docs/FILE_FORMAT.md). A importação cria uma cópia em pixels e preserva o arquivo original. Para editar todas as camadas de um projeto `.pincelab`, use **Arquivo > Abrir**.

### Modelar uma linha vetorial

Quando você desenha uma linha na **Camada 1**, o painel mostra **Pixels + vetor** abaixo do nome. O olho da camada controla os dois tipos de conteúdo juntos. O contorno mantém a cor escolhida durante a edição. Os pontos e as alças aparecem em azul.

1. Selecione a camada que contém a linha e use **Linha** ou **Editar nós** (A). Clique no meio do traço para inserir um ponto. Para posicioná-lo no mesmo gesto, arraste com a ponta da caneta ou com o botão esquerdo ou direito do mouse.
2. Arraste o ponto para formar uma quina. Para deixá-la curva, segure **Ctrl** antes de começar a arrastar o ponto ou o traço. Puxe as alças azuis para ajustar cada lado. Você pode repetir em outros trechos do mesmo objeto.
3. Use **Ctrl+Z** para desfazer o gesto ou **Ctrl+Y** para refazê-lo. Salve em `.pincelab` para continuar editando depois.

Com **Linha**, arraste no espaço vazio com a ponta ou o botão esquerdo para começar outra linha. Para usar o clique direito ou o botão azul como atalho de navegação, posicione o cursor fora do traço e das alças.

### Variar a espessura com a caneta

Selecione **Linha** ou **Caneta Bézier**. Para perceber a diferença, experimente **Espessura** de 30 px com **Pressão na espessura** marcada. Esse valor define a largura máxima.

- Em **Linha**, comece de leve, aumente a força no meio do arraste e alivie antes de levantar a ponta. A partir da versão 0.2.8, a linha começa com dois pontos editáveis, um em cada ponta. Puxe o traço para criar um ponto onde quiser. Segure **Ctrl** ao puxar para curvar.
- Em **Caneta Bézier**, toque de leve no primeiro ponto, pressione com mais força no segundo e suavize no terceiro. Arraste para ajustar as alças e pressione **Enter** para terminar. A curva varia suavemente de largura entre os pontos.
- Desmarque **Pressão na espessura** para usar largura fixa nos próximos traços. A preferência fica salva. Mouse e caneta sem leitura de pressão usam a espessura definida no controle.

O projeto `.pincelab` preserva a pressão de cada ponto. A exportação SVG converte o traço de largura variável em um contorno preenchido.

### Zoom e rotação com a caneta

Posicione o cursor sobre o desenho com a ponta perto da mesa, sem encostar. Cada clique atua uma vez. O ponto sob o cursor permanece no lugar. Para centralizar a folha e zerar o ângulo, use Ctrl+0.

| Botão lateral | Clique | Ctrl + clique | Tecla alternativa |
| --- | --- | --- | --- |
| Vermelho, perto da ponta | Aproximar | Girar a vista 15° à esquerda | F8 |
| Azul, longe da ponta | Afastar | Girar a vista 15° à direita | F7 |

<p align="center">
  <a href="docs/images/mesa-digitalizadora.png">
    <img src="docs/images/mesa-digitalizadora.png" width="420" alt="Mão com a caneta sobre a mesa digitalizadora Wacom e o desenho aberto no PinceLab ao fundo">
  </a>
</p>

Na One by Wacom CTL-472 com driver Wacom, o PinceLab lê o botão perto da ponta diretamente pelo Windows. Isso permite usá-lo quando está configurado como Panorâmica/Rolagem. Mantenha o botão azul no clique direito. A roda amplia e reduz. Ctrl + roda gira a vista.

Se o botão perto da ponta ainda não responder, atribua **F8** a ele em um [perfil da Wacom exclusivo para o PinceLab](https://101.wacom.com/userhelp/en/AppSpecificSettings_Full.htm). Também é possível configurar o clique do meio ou Avançar para o vermelho, e o clique direito ou Voltar para o azul. Use **Ajuda > Atalhos de teclado e caneta** para consultar a tabela ou inverter os cliques de mouse. A inversão preserva a leitura direta da CTL-472, as teclas e a roda. Levante a ponta antes de usar os atalhos.

### Ferramentas e atalhos

- Use **Arquivo > Novo** para trocar as dimensões ou começar com transparência. Em **Tela**, altere o tamanho da imagem, o tamanho da folha, a orientação ou o fundo. A barra rápida muda somente a visualização.
- Selecione uma ferramenta à esquerda. Cada pincel mantém seus ajustes durante a sessão. A roda controla a matiz e o quadrado controla a saturação e o valor. Clique em uma amostra para escolher a cor primária e use Shift + clique para a secundária. O botão + adiciona uma cor à paleta local.
- Para uma curva, pressione P, clique para adicionar nós e arraste para criar alças. Clique no primeiro nó para fechar ou pressione Enter para terminar. Esc cancela o caminho em construção. Pressione A para selecionar a curva e arrastar nós ou alças. O contorno usa a cor primária, e o preenchimento usa a secundária.
- A pintura e os vetores usam a camada ativa. Os vetores aparecem sobre os pixels dessa camada. Para separar o conteúdo, use os botões de criação no painel **Camadas**.
- Para mudar a ordem, segure o nome da camada ou da pasta com o mouse ou a caneta, arraste e solte na linha indicada. A lista rola nas bordas. Esc cancela o arraste e Ctrl+Z desfaz a mudança. Dê dois cliques para renomear. As setas continuam disponíveis.
- A borracha apaga pixels e corta linhas vetoriais, preservando os trechos restantes como curvas editáveis. Uma forma vetorial com preenchimento é apagada inteira ao ser atingida. Com uma seleção de pixels ativa, a borracha atua só nos pixels selecionados.
- Para mover parte de uma camada raster, selecione com laço, retângulo ou varinha e arraste com V. Use Ctrl+T para alterar escala, ângulo e deslocamento. A varinha usa a composição visível e o balde usa a camada ativa.
- **Arquivo > Salvar projeto** abre o seletor de destino. O arquivo `.pincelab` mantém pixels, curvas, grupos e propriedades das camadas. Salve antes de encerrar. O histórico e as seleções são temporários. Use **Arquivo > Salvar como…** (Ctrl+Shift+S) para escolher o formato. PNG, WebP e TIFF aceitam transparência. JPG e BMP usam fundo branco. SVG inclui somente os vetores visíveis exportáveis. O menu Abrir aceita projetos `.pincelab`.
- **Ajuda > Diagnóstico da caneta** abre a bancada à parte. Fechar a bancada preserva o projeto. Somente os traços na bancada são temporários. Ative Windows Ink no driver para medir pressão variável. Mouse e caneta sem leitura usam pressão integral no estúdio.

| Atalho | Ação |
| --- | --- |
| Ctrl+N, Ctrl+O, Ctrl+S | Novo, abrir, salvar |
| Ctrl+I, Ctrl+V | Importar arquivo de imagem ou colar imagem copiada |
| Ctrl+Shift+S | Escolher o formato de saída |
| Ctrl+Z, Ctrl+Y ou Ctrl+Shift+Z | Desfazer e refazer |
| B, E, N, K, W, G | Pincel, borracha, lápis, caneta, aquarela, balde |
| X, Alt + clique, [ e ] | Trocar cores, amostrar e ajustar tamanho |
| Espaço + arrastar, roda, Ctrl+0, H | Navegar, ampliar, ajustar à janela e espelhar a vista |
| Shift + arrastar | Traço reto ou proporções restritas nas formas |
| M, L, V, Ctrl+T, Ctrl+D | Retângulo de seleção, laço, mover, transformar, desmarcar |
| P, A, U | Bézier, nós e forma retangular |

O tema, idioma e paleta ficam no armazenamento local. A cópia avulsa `artifacts\Teste offline.html` pode ser recriada com `pnpm build` e `node scripts/preview.mjs`. No navegador os arquivos são baixados pelo gerenciador de downloads.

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

O teste nativo abre uma instância temporária do aplicativo e a fecha após a verificação. Os arquivos de captura e diagnóstico ficam em `artifacts`. A [revisão de licenças](docs/LICENCAS.md) é separada dos testes funcionais e registra os 29 itens fora da lista padrão mantidos na versão de teste 0.2.12.

Consulte [o plano](docs/PLAN.md), [as decisões](docs/DECISIONS.md), [o relatório](docs/DIAGNOSTICO.md) e [o roteiro para mesas reais](docs/MANUAL_TESTS.md).
