# Projeto PinceLab 1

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
- Há no máximo 128 camadas no conjunto do documento, incluindo grupos, com até 12 níveis contando a raiz como primeiro nível. Cada camada tem os campos comuns mostrados no exemplo e exatamente um conteúdo de acordo com `type`.
- Os identificadores de camadas e formas são únicos no projeto e contêm de 1 a 128 letras ASCII, dígitos, hífens ou sublinhados. Nomes de camadas aceitam até 1.024 unidades UTF-16.
- `visible`, `locked`, `clip` e `alphaLock` são booleanos. A opacidade varia de 0 a 1. Os modos disponíveis são `normal`, `multiply`, `screen`, `overlay`, `lighten` e `darken`.
- O arquivo pode ter até 448 MiB. O total dos buffers raster descomprimidos pode chegar a 384 MiB. Os limites são independentes. Dados pouco compressíveis podem ultrapassar o limite do arquivo após a codificação.

### Raster

A camada `raster` guarda em `pixels` uma string Base64 padrão com preenchimento e sem quebras de linha. O conteúdo binário é um fluxo gzip da sequência RGBA8 sRGB com alfa direto. Os pixels percorrem cada linha da esquerda para a direita, começando no canto superior esquerdo, sem espaçamento. O tamanho descomprimido é exatamente `width × height × 4` bytes. Todos os canais são preservados, inclusive RGB sob alfa zero.

### Vetor

A camada `vector` guarda uma lista `shapes` ordenada. Cada forma tem `id`, `closed` booleano, `stroke` e `fill` em `#RRGGBB` ou `null`, largura `width` entre 0 e 65.536 e pelo menos um nó em `nodes`. Cada nó contém `x` e `y` em pixels de documento. As alças opcionais `in` e `out` são pontos absolutos. Coordenadas são finitas entre −1.000.000 e 1.000.000. Pontos e nós podem incluir `pressure` entre 0 e 1. Há um limite de 20.000 formas e 250.000 nós por projeto.

### Grupo

A camada `group` contém `children`, uma lista de camadas com a mesma estrutura. Tanto grupos quanto camadas vetoriais podem estar vazios.

## Leitura e gravação

O leitor limita a profundidade e a quantidade de estruturas antes de interpretar o JSON. Depois valida a versão, o formato dos campos e os limites antes de descomprimir as camadas, uma por vez. Recusa campos desconhecidos, identificadores repetidos, dados inválidos ou truncados, versões futuras e buffers de tamanho incompatível. O editor só troca o documento depois da leitura completa. Histórico, seleção, ferramenta e visualização pertencem à sessão.

No Windows, a interface fornece apenas um nome sugerido. O aplicativo pede o destino em diálogo nativo e confirma a substituição de arquivos existentes. O Rust grava um arquivo temporário no mesmo diretório, sincroniza, confere o tamanho e compara os bytes com o conteúdo original antes da substituição. Ao gravar em um novo destino, preserva um eventual arquivo criado por outro processo durante a escrita. Cancelar o diálogo mantém o documento em memória. No navegador, a gravação usa o mecanismo de download e a confirmação final fica a cargo do navegador.

## Imagens

O PNG usa RGBA8 direto e indica espaço sRGB. O JPEG usa qualidade 0,95 e compõe a transparência sobre branco. A imagem é produzida a partir do documento sem os controles do editor.

WebP usa o codificador do WebView2, com suporte a transparência. BMP combina a arte sobre branco e grava BGR de 24 bits por pixel com linhas alinhadas em quatro bytes. TIFF usa RGBA de 8 bits por canal, alfa não associado e faixas sem compressão a 96 dpi. Os formatos de imagem combinam as camadas.

O SVG inclui as formas vetoriais visíveis, os grupos e suas propriedades de composição. Camadas raster ficam de fora. As camadas recortadas só aparecem quando sua base também foi exportada. A cor do papel é respeitada. Para preservar todas as camadas editáveis, mantenha o arquivo de projeto.
