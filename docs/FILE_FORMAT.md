# Projeto PinceLab

Um arquivo `.pincelab` contém um objeto JSON em UTF-8. A extensão identifica um projeto editável. PNG, JPG, WebP, BMP, TIFF e SVG são exportações separadas. O formato segue o pedido atualizado para o estúdio local.

## Exemplo válido com uma camada vetorial

```json
{
  "schema": "pincelab",
  "version": 1,
  "encoding": "gzip+base64",
  "width": 800,
  "height": 600,
  "white": true,
  "layers": [
    {
      "id": "layer-1",
      "name": "Contorno",
      "type": "vector",
      "visible": true,
      "locked": false,
      "clip": false,
      "alphaLock": false,
      "opacity": 1,
      "blend": "normal",
      "shapes": [
        {
          "id": "curve-1",
          "closed": false,
          "stroke": "#2659A9",
          "fill": null,
          "width": 8,
          "nodes": [
            { "x": 100, "y": 320, "out": { "x": 250, "y": 10 } },
            { "x": 700, "y": 320, "in": { "x": 550, "y": 590 } }
          ]
        }
      ]
    }
  ]
}
```

## Campos e limites

- Os campos da raiz são obrigatórios. `width` e `height` representam dimensões inteiras em pixels, de 1 a 8.192. `white` define se há papel branco sob a composição. A ordem das camadas vai da base ao topo e a raiz deve conter ao menos uma camada.
- Há no máximo 128 camadas no conjunto do documento, incluindo grupos, com até 12 níveis contando a raiz como primeiro nível.
- O leitor aceita as versões 1 e 2 do projeto. O editor grava a versão 1 enquanto cada camada guardar apenas o conteúdo correspondente ao seu tipo. A versão 2 permite que uma camada `raster` também guarde `shapes` e que uma camada `vector` também guarde `pixels`. Os grupos continuam contendo apenas `children`. Projetos com conteúdo misto na mesma camada exigem o PinceLab 0.2.5 ou posterior.
- Dentro da camada, as formas são compostas sobre os pixels antes da aplicação de opacidade, recorte e mesclagem. Cada buffer de pixels conta para o limite de memória, inclusive em camadas do tipo `vector`.
- Os identificadores de camadas e formas são únicos no projeto e contêm de 1 a 128 letras ASCII, dígitos, hífens ou sublinhados. Nomes de camadas aceitam até 1.024 unidades UTF-16.
- `visible`, `locked`, `clip` e `alphaLock` são booleanos. A opacidade varia de 0 a 1. Os modos disponíveis são `normal`, `multiply`, `screen`, `overlay`, `lighten` e `darken`.
- O arquivo pode ter até 448 MiB. O total dos buffers raster descomprimidos pode chegar a 384 MiB. Os limites são independentes. Dados pouco compressíveis podem ultrapassar o limite do arquivo após a codificação.

### Raster

A camada `raster` guarda em `pixels` uma string Base64 padrão com preenchimento e sem quebras de linha. O conteúdo binário é um fluxo gzip da sequência RGBA8 sRGB com alfa direto. Os pixels percorrem cada linha da esquerda para a direita, começando no canto superior esquerdo, sem espaçamento. O tamanho descomprimido é exatamente `width × height × 4` bytes. Todos os canais são preservados, inclusive RGB sob alfa zero.

### Vetor

A camada `vector` guarda uma lista `shapes` ordenada. Cada forma tem `id`, `closed` booleano, `stroke` e `fill` em `#RRGGBB` ou `null`, largura `width` entre 0 e 65.536 e pelo menos um nó em `nodes`. Cada nó contém `x` e `y` em pixels de documento. As alças opcionais `in` e `out` são pontos absolutos. Coordenadas são finitas entre −1.000.000 e 1.000.000. Pontos e nós podem incluir `pressure` entre 0 e 1. Há um limite de 20.000 formas e 250.000 nós por projeto.

O PinceLab 0.2.8 pode guardar até 14 amostras de espessura em `pressureStops` no nó que inicia cada segmento. Cada amostra contém `t` estritamente crescente entre 0 e 1, sem incluir os extremos, e `pressure` entre 0 e 1. As amostras contam para o limite de nós e não são pontos editáveis. O último nó de um caminho aberto não tem segmento de saída. Arquivos antigos continuam legíveis. Para abrir projetos que usam esse campo, é necessário o PinceLab 0.2.8 ou superior.

### Grupo

A camada `group` contém `children`, uma lista de camadas com a mesma estrutura. Tanto grupos quanto camadas vetoriais podem estar vazios.

## Leitura e gravação

O leitor limita a profundidade e a quantidade de estruturas antes de interpretar o JSON. Depois valida a versão, o formato dos campos e os limites antes de descomprimir as camadas, uma por vez. Recusa campos desconhecidos, identificadores repetidos, dados inválidos ou truncados, versões futuras e buffers de tamanho incompatível. O editor só troca o documento depois da leitura completa. Histórico, seleção, ferramenta e visualização pertencem à sessão.

No Windows, a interface fornece apenas um nome sugerido. O aplicativo pede o destino em diálogo nativo e confirma a substituição de arquivos existentes. O Rust grava um arquivo temporário no mesmo diretório, sincroniza, confere o tamanho e compara os bytes com o conteúdo original antes da substituição. Ao gravar em um novo destino, preserva um eventual arquivo criado por outro processo durante a escrita. Cancelar o diálogo mantém o documento em memória. No navegador, a gravação usa o mecanismo de download e a confirmação final fica a cargo do navegador.

## Abrir ou importar

Em **Arquivo > Abrir** (Ctrl+O), o Windows começa em **Todos os arquivos**. Também há filtros para imagens e para projetos. Um arquivo `.pincelab` recupera a estrutura editável. Imagens abrem como documentos independentes com nome, dimensões e transparência. **Salvar projeto** (Ctrl+S) sugere o mesmo nome com a extensão `.pincelab`. Para gerar outra imagem, use **Salvar como** ou **Exportar**.

### Desenhos de outros programas

- **PaintTool SAI** — Para desenhos `.sai` ou `.sai2`, abra o original no SAI, use **Arquivo > Salvar como** e salve uma cópia em **PSD** para transferir as camadas raster compatíveis. Se a prioridade for reproduzir a aparência, exporte em **PNG**. No PinceLab, use **Ctrl+O** para abrir a cópia. Selecionar um arquivo SAI mostra as instruções e um botão para escolher a cópia. O PinceLab não converte o arquivo SAI diretamente.
- **Photoshop** — Ao abrir um PSD versão 1 RGB de 8 bits, o PinceLab recupera camadas raster simples, nomes, posições na tela, transparência, opacidade, visibilidade, recorte, trava de alfa e os seis modos de mesclagem do editor. A composição das áreas de recorte pode variar. Em arquivos com grupos, máscaras, efeitos ou estruturas incompatíveis, tenta abrir a imagem combinada e avisa quando usa essa opção. Em RGB de 16 bits, carrega a imagem combinada em 8 bits. São aceitos dados sem compressão ou com PackBits. O formato PSB não é compatível.
- **Krita e OpenRaster** — Os documentos `.kra` e `.ora` abrem em uma camada com a pintura completa de `mergedimage.png`. Se essa imagem estiver ausente, salve outra cópia com a composição ativada ou exporte um PNG. A miniatura não substitui a pintura.

O seletor permite escolher arquivos mesmo sem uma extensão conhecida. Os leitores disponíveis determinam quais arquivos podem ser abertos. Cancelar ou escolher um arquivo inválido mantém o desenho anterior.

## Importar na camada ativa (Ctrl+I)

A importação combina os pixels da imagem com os da camada ativa e preserva os vetores. Só os pixels dentro da folha entram no projeto. A prévia usa a miniatura da composição e pode diferir do resultado em camadas cobertas, recortadas ou com mesclagem. Na opção de desenho separado sobre uma camada vazia padrão, a opacidade da referência continua ajustável pelo painel. A nova camada de desenho só é criada mediante seleção explícita, logo acima do destino. Ctrl+Z desfaz a operação inteira.

| Origem | Conteúdo lido |
| --- | --- |
| PNG, JPEG, WebP, GIF, BMP, ICO, AVIF e demais imagens compatíveis com o WebView2 | Uma imagem estática, sem animação. |
| SVG | Imagem rasterizada. Scripts, animações SVG, objetos externos e referências de arquivo em href são recusados. Prefira um SVG autossuficiente. |
| PSD | Ctrl+I importa a imagem combinada RGB de 8 ou 16 bits. Use Ctrl+O para abrir as camadas compatíveis. |
| KRA e ORA | Imagem combinada do documento, com transparência. |
| TIFF | Leitor interno para RGB e RGBA sem compressão. Outras variantes dependem dos decodificadores do Windows. |
| TGA, QOI e Netpbm | Variantes compatíveis com o leitor interno, incluindo PBM, PGM e PPM (P1 a P6). |
| HEIC, HEIF e outros formatos com codec instalado | O aplicativo Windows tenta ler a primeira imagem pelo Windows Imaging Component. A cópia HTML não possui esse recurso. |
| Projeto `.pincelab` | **Importar imagem** traz a composição visível em uma camada. **Abrir** recupera a estrutura editável. |

Abra ou importe uma imagem por vez, até 128 MiB (16 MiB para SVG), 8192 px em cada dimensão e 33.554.432 pixels no total. Os limites de memória e de camadas do projeto também se aplicam. O arquivo de origem não é alterado. Para PDF, AI e CDR, exporte uma cópia em PNG no programa de origem e mantenha o projeto original para editar suas camadas.

## Exportar imagens

O PNG usa RGBA8 direto e indica espaço sRGB. O JPEG usa qualidade 0,95 e compõe a transparência sobre branco. A imagem é produzida a partir do documento sem os controles do editor.

WebP usa o codificador do WebView2, com suporte a transparência. BMP combina a arte sobre branco e grava BGR de 24 bits por pixel com linhas alinhadas em quatro bytes. TIFF usa RGBA de 8 bits por canal, alfa não associado e faixas sem compressão a 96 dpi. Os formatos de imagem combinam as camadas.

O SVG inclui as formas vetoriais visíveis de qualquer camada, os grupos e suas propriedades de composição. Os pixels ficam de fora. As camadas recortadas só aparecem quando sua base também foi exportada. A cor do papel é respeitada. Para preservar todas as camadas editáveis, mantenha o arquivo de projeto.
