# PinceLab para Windows

## Estúdio de ilustração 0.2.2 · teste local

Abra o atalho **PinceLab** da Área de Trabalho ou dê dois cliques em `artifacts\PinceLab.exe`. A janela inicia com uma folha branca de 1600 × 1200 px. Se a bancada antiga estiver aberta, feche essa janela e use o atalho novamente. O executável requer WebView2 e WebGL2.

### Desenhar sobre uma referência

1. Clique em **Importar imagem** (Ctrl+I), arraste um arquivo local para a folha ou cole uma imagem copiada (Ctrl+V). No navegador, escolha **Copiar imagem**. Um link sozinho não contém a imagem.
2. Na prévia, reduza a **Escala** para diminuir o desenho mantendo as proporções. Arraste a imagem ou use as setas para posicioná-la. Para enxergar bem os seus traços, experimente **30% de opacidade**. A parte fora da folha será recortada ao confirmar.
3. Deixe **Criar uma camada de desenho acima da imagem** marcado e clique em **Importar**. O pincel já estará ativo na camada vazia. Use o olho da camada de referência para escondê-la e conferir os traços.
4. Salve o projeto em `.pincelab` para manter as camadas separadas. Para exportar apenas seu desenho, oculte a referência antes da exportação.

É possível importar PNG, JPG, WebP, GIF, BMP, ICO, SVG, AVIF, TIFF e outros [formatos de imagem](docs/FILE_FORMAT.md). A importação cria uma cópia em pixels e preserva o arquivo original. Para editar todas as camadas de um projeto, use **Arquivo > Abrir projeto**.

### Zoom e rotação com a caneta

Posicione o cursor sobre o desenho com a ponta perto da mesa, sem encostar. Cada clique atua uma vez. O ponto sob o cursor permanece no lugar. Para centralizar a folha e zerar o ângulo, use Ctrl+0.

| Sinal do botão no driver | Clique | Ctrl + clique | Tecla alternativa |
| --- | --- | --- | --- |
| Meio ou Avançar | Aproximar | Girar a vista 15° à direita | F8 |
| Direito ou Voltar | Afastar | Girar a vista 15° à esquerda | F7 |

Se os botões estiverem trocados, use **Ajuda > Atalhos de teclado e caneta > Inverter botões**. A preferência é local e também vale para cliques equivalentes do mouse na área de desenho. A roda amplia e reduz. Ctrl + roda gira a vista.

Se o driver enviar outro comando, como clique duplo, configure um perfil do PinceLab no programa da mesa com **F8 no botão de cima** e **F7 no de baixo**. Ctrl+F8 e Ctrl+F7 giram a vista. A opção de inversão não altera as teclas nem a roda. A ponta de borracha continua apagando. Durante um traço, levante a ponta antes de usar os atalhos da caneta.

### Ferramentas e atalhos

- Use **Arquivo > Novo** para trocar as dimensões ou começar com transparência. Em **Tela**, altere o tamanho da imagem, o tamanho da folha, a orientação ou o fundo. A barra rápida muda somente a visualização.
- Selecione uma ferramenta à esquerda. Cada pincel mantém seus ajustes durante a sessão. A roda controla a matiz e o quadrado controla a saturação e o valor. Clique em uma amostra para escolher a cor primária e use Shift + clique para a secundária. O botão + adiciona uma cor à paleta local.
- Para uma curva, pressione P, clique para adicionar nós e arraste para criar alças. Clique no primeiro nó para fechar ou pressione Enter para terminar. Esc cancela o caminho em construção. Pressione A para selecionar a curva e arrastar nós ou alças. O contorno usa a cor primária, e o preenchimento usa a secundária.
- Ao alternar entre ferramentas raster e vetoriais, o primeiro traço cria uma camada compatível quando necessário. Dê dois cliques no nome para renomear. O botão da pasta envolve a camada ativa. Com a pasta selecionada, novas camadas entram nela. As setas movem camadas e permitem entrar na pasta logo abaixo ou sair dela. O recorte usa a transparência da base inferior.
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

O teste nativo abre uma instância temporária do aplicativo e a fecha após a verificação. Os arquivos de captura e diagnóstico ficam em `artifacts`. A revisão de licenças é separada dos testes funcionais e bloqueia distribuição enquanto houver dependências incompatíveis. Não há publicação nesta etapa.

Consulte [o plano](docs/PLAN.md), [as decisões](docs/DECISIONS.md), [o relatório](docs/DIAGNOSTICO.md) e [o roteiro para mesas reais](docs/MANUAL_TESTS.md).
