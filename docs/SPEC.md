# PROMPT: Nanquim, app de ilustração híbrido raster + vetor para Windows

Você é o engenheiro principal deste projeto. Implemente, teste e empacote o aplicativo descrito abaixo neste repositório. Trabalhe de forma autônoma, fase por fase, entregando código funcional. Não entregue mockups, botões sem ação, `TODO` em caminhos críticos nem testes desativados.

**Regras de execução**
1. Antes de codar, salve esta especificação integral em `docs/SPEC.md`, crie `docs/PLAN.md` (fases, status, decisões, pendências) e um `AGENTS.md` curto (menos de 8 KB) com comandos, regras de arquitetura e a instrução de reler `SPEC.md` e `PLAN.md` ao iniciar cada tarefa.
2. Só avance de fase quando o portão de saída da fase atual passar. Faça um commit por unidade lógica.
3. Decida sozinho detalhes reversíveis e registre em `docs/DECISIONS.md`. Pare e pergunte apenas se precisar trocar a stack, quebrar o formato de arquivo ou remover um requisito.
4. Use as versões estáveis atuais das dependências, confirme as APIs na documentação oficial e fixe tudo em lockfiles. Aceite somente licenças permissivas (MIT, Apache-2.0, BSD, ISC, Zlib).
5. Nunca declare como testado o que não foi executado. Sem Windows ou mesa física no seu ambiente, marque o item como `PENDENTE-MANUAL`, com roteiro de teste.

---

## 1. Visão

**Nome provisório:** Nanquim (centralizado em uma única constante, para troca fácil).

Aplicativo desktop de ilustração, gratuito, offline e leve para Windows 10/11 x64. Combina a sensação de desenho e a interface enxuta do PaintTool SAI v1 com o essencial de vetor do Adobe Illustrator.

**Prioridades, em ordem:** (1) nunca perder o trabalho do usuário; (2) traço responsivo; (3) simplicidade; (4) quantidade de recursos.

**Público:** ilustradores e iniciantes com mesa digitalizadora (Wacom, Huion, XP-Pen, Gaomon) e computadores modestos.

**Fora do escopo da v1:** nuvem, contas, telemetria, IA, animação, plugins, PSD, CMYK, texto, operações booleanas, vetorização automática de raster, macOS e Linux.

**Identidade:** use ícones, textos e identidade visual próprios ou de bibliotecas livres. Não copie assets, ícones ou marcas do SAI ou do Illustrator.

---

## 2. Stack

| Camada | Escolha |
|---|---|
| Shell desktop | Tauri 2 (Rust, WebView2) |
| Frontend | TypeScript `strict`, React, Vite |
| Estado da UI | Zustand (somente estado de apresentação) |
| Renderização | WebGL2 em `OffscreenCanvas` dentro de um Web Worker |
| Vetor | Modelo próprio de Bézier cúbica, tesselação para WebGL |
| i18n | i18next + react-i18next |
| Persistência e exportação | Rust (`serde`, `zip`, `zstd`, `png`) |
| Testes | Vitest, fast-check, Playwright, `cargo test` |
| Qualidade | ESLint, Prettier, dependency-cruiser, clippy, rustfmt |
| Gerenciador | pnpm |

**Justificativa:** Tauri gera instalador e consumo menores que Electron; TypeScript + WebGL2 permite testar o motor no navegador; Rust cuida de arquivos, compressão e integração nativa. Não use Electron. Não faça o motor com Canvas 2D (permitido apenas em miniaturas e overlays).

**Caneta no Windows (risco principal, validar na Fase 0):**
- Caminho padrão: Pointer Events do WebView2, que dependem do **Windows Ink** ativado no driver. Use `pressure`, `tiltX`, `tiltY`, `twist`, `pointerType`, botões e `getCoalescedEvents()`.
- Use `pointerrawupdate` quando disponível, senão `pointermove` com eventos coalescidos. Nunca consuma os dois, para não duplicar pontos.
- O Chromium não lê WinTab. Isole a entrada na interface `InputSource`, para permitir um adaptador nativo WinTab em Rust sem alterar o motor.
- Crie na Fase 0 uma tela "Diagnóstico da caneta" (tipo de ponteiro, pressão, inclinação, taxa de amostragem, botões, borracha) com exportação do log.
- Se o diagnóstico em hardware real falhar, implemente o adaptador WinTab atrás de `InputSource`, com seleção "Windows Ink / WinTab" nas preferências. Carregue `Wintab32.dll` dinamicamente e nunca falhe na inicialização se ela não existir.

**Comandos obrigatórios** (scripts no `package.json`):
```
pnpm install
pnpm dev              # frontend no navegador, com plataforma simulada
pnpm tauri dev        # app completo
pnpm lint             # ESLint + dependency-cruiser + clippy + rustfmt --check
pnpm typecheck
pnpm test             # Vitest + cargo test
pnpm test:e2e         # Playwright
pnpm check            # lint + typecheck + test + test:e2e
pnpm tauri build      # instalador NSIS
```
Configure GitHub Actions em `windows-latest` executando `pnpm check` e `pnpm tauri build`, publicando o instalador como artefato. O instalador deve obter o WebView2 quando ausente.

---

## 3. Arquitetura

### 3.1 Camadas e dependências
```
UI (React) ──comandos──> Application (CommandBus) ──> Core (documento, camadas, histórico)
     ^                                                        |
     └────────── eventos / snapshots somente leitura ─────────┤
                                                              v
                        Engine (worker: pincéis, vetor, compositor WebGL2)
Platform (Tauri/Rust): arquivos, diálogos, preferências, entrada nativa
```

**Regras, verificadas por dependency-cruiser no CI:**
- `core` é TypeScript puro: não importa React, DOM, WebGL nem Tauri.
- `ui` não importa `engine` nem `platform`; fala apenas com `application`.
- `engine` não conhece React nem Tauri.
- Toda mutação do documento passa por um `Command`. Nada altera camadas diretamente.
- APIs do Tauri só são chamadas em `src/platform`, atrás de interfaces com implementação simulada para testes.
- Mensagens main/worker são uniões discriminadas tipadas e versionadas. Pontos da caneta usam `ArrayBuffer` transferível.
- O estado de alta frequência do traço nunca passa pelo React.

### 3.2 Estrutura de pastas
```
nanquim/
├─ AGENTS.md
├─ docs/            SPEC.md PLAN.md DECISIONS.md FILE_FORMAT.md MANUAL_TESTS.md
├─ src/
│  ├─ core/         document/ layers/ history/ commands/ geometry/ color/
│  ├─ application/  commandBus/ tools/ services/ ports/
│  ├─ engine/       worker/ input/ stabilizer/ brushes/ raster/ vector/ compositor/ shaders/
│  ├─ ui/           app/ panels/ toolbar/ dialogs/ components/ theme/
│  ├─ i18n/         index.ts locales/pt-BR/*.json locales/en/*.json
│  └─ platform/     tauri/ mock/
├─ src-tauri/       src/{commands,project_io,export,settings,recovery,tablet}
├─ tests/           unit/ integration/ e2e/ golden/ fixtures/
└─ .github/workflows/ci.yml
```

### 3.3 Modelo de documento
```ts
type Layer = RasterLayer | VectorLayer;
interface LayerBase {
  id: string; name: string; visible: boolean; locked: boolean;
  opacity: number;            // 0..1
  blendMode: BlendMode;
  clipToBelow: boolean;
  alphaLock: boolean;
}
interface RasterLayer extends LayerBase { type: 'raster'; tiles: TileMapRef }
interface VectorLayer extends LayerBase { type: 'vector'; objects: VectorObject[] }
interface VectorObject {
  id: string;
  subpaths: { closed: boolean; nodes: PathNode[] }[];
  stroke: StrokeStyle | null;  // cor, largura, cap, join, perfil de pressão
  fill: FillStyle | null;
  transform: Matrix2D;
}
interface PathNode {
  p: Vec2; hIn: Vec2 | null; hOut: Vec2 | null;
  kind: 'corner' | 'smooth' | 'symmetric';
}
```

### 3.4 Pixels e renderização
- Tiles esparsos de 256×256, RGBA8 com alfa pré-multiplicado, sRGB. Tiles vazios não são alocados.
- Buffer do traço em RGBA16F (verifique `EXT_color_buffer_float`, com fallback documentado), para evitar banding em baixa pressão.
- A cópia autoritativa dos pixels fica em CPU no worker; as texturas são cache. Ao fim do traço, leia de volta apenas os tiles sujos de forma assíncrona (PBO + `fenceSync`). Salvar e desfazer aguardam essa sincronização.
- Trate `webglcontextlost` e `webglcontextrestored` reconstruindo o cache a partir da CPU.
- Componha apenas regiões sujas; mantenha em cache o composto abaixo e acima da camada ativa, respeitando modos de mesclagem e cadeias de recorte.
- Cache de texturas LRU com orçamento de memória configurável.
- Zoom, pan, rotação e espelhamento afetam somente a visualização, nunca os pixels.

### 3.5 Histórico
- Command pattern com `apply` e `revert`. Raster guarda apenas os tiles alterados (antes/depois, comprimidos); vetor guarda patches de objetos.
- Um traço ou um arraste = uma entrada. Ajuste contínuo de slider é agrupado.
- Limite padrão: 200 passos ou 512 MB, descartando o mais antigo.
- Desfazer durante um traço cancela o traço. Comandos que chegam durante um traço são enfileirados.
- Trocar de ferramenta finaliza ou cancela a operação ativa por uma máquina de estados explícita (`idle`, `active`, `committing`), evitando conflitos entre ferramentas.

### 3.6 Robustez e segurança
- Salvamento atômico: gravar temporário no mesmo diretório, `flush`, validar e substituir.
- Autosave de recuperação a cada 2 minutos, se houver alterações, em AppData, sem sobrescrever o arquivo do usuário. Oferecer recuperação após encerramento anormal.
- Confirmar antes de fechar com alterações não salvas.
- Operações longas fora da thread de UI, com progresso e cancelamento.
- Permissões (capabilities) do Tauri mínimas, CSP restritiva, sem rede.
- Arquivo aberto é entrada não confiável: validar schema, dimensões, tamanho descomprimido e caminhos internos do ZIP.
- Logs locais rotativos e error boundary que tenta salvar uma cópia de recuperação.

---

## 4. Funcionalidades

### 4.1 Interface
```
┌ Menu: Arquivo  Editar  Imagem  Camada  Selecionar  Vista  Ajuda ─────────┐
├ Barra: desfazer/refazer · zoom · rotação · espelhar · estabilizador ─────┤
│ Cor            │                                        │ Ferramentas   │
│ Paleta         │                 CANVAS                 │ Pincéis       │
│ Navegador      │                                        │ Opções        │
│ Camadas        │                                        │               │
├────────────────┴── barra de status: zoom, dimensões, cursor, pressão ────┤
```
- Painéis compactos, recolhíveis e redimensionáveis, com lados esquerdo/direito invertíveis; layout persistido.
- `Tab` oculta os painéis. Sem splash, propaganda, pop-ups de dicas ou animações decorativas.
- Alvos confortáveis para caneta, tooltips com atalho, foco visível e DPI de 100% a 200% (inclusive ao mover entre monitores).
- Cursor mostra o contorno real do pincel.
- No canvas: `touch-action: none`, sem menu de contexto do navegador. Bloqueie atalhos do WebView (F5, Ctrl+R, Ctrl+P, zoom da página).
- Reordene camadas com eventos de ponteiro, sem depender do drag-and-drop HTML5.

### 4.2 Documento e navegação
Novo documento com presets (A4 300 DPI, 1920×1080, 2048×2048, 4000×4000) e tamanho personalizado até 8192 px por lado, com aviso de memória. Fundo branco ou transparente. Redimensionar canvas e imagem, cortar pela seleção, zoom de 1% a 3200%, pan com Espaço, rotação e espelhamento da vista. Abrir PNG/JPEG como nova camada.

### 4.3 Entrada e estabilizador
- Amostra: `{x, y, pressure, tiltX, tiltY, twist, time, pointerType}`, convertida para coordenadas do documento.
- Mouse usa pressão constante 1.0. Caneta sem inclinação usa zero.
- Uma única ferramenta por ponteiro. Toque é ignorado para desenho enquanto a caneta estiver em uso.
- Trate `pointercancel`, perda de captura e perda de foco sem deixar traço preso.
- Curva de pressão editável (global e por pincel), tamanho e opacidade mínimos.
- Ponta borracha e botão da caneta mapeáveis.
- Estabilizador com níveis 0–15 (média ponderada adaptativa) e S-1 a S-7 (modo "corda puxada"), completando o traço até a posição final ao levantar a caneta. Módulo puro e determinístico, independente da taxa de amostragem.
- Interpolação com Catmull-Rom centrípeta; carimbos espaçados por distância percorrida.

### 4.4 Ferramentas raster
| Ferramenta | Parâmetros e comportamento |
|---|---|
| Lápis | borda dura, anti-alias opcional, pressão em tamanho/opacidade |
| Pincel | tamanho, dureza, opacidade, fluxo, espaçamento, textura, inclinação |
| Aquarela | mistura, quantidade de tinta, persistência de cor, amostra da camada ativa, borda úmida opcional |
| Borracha | dura ou suave, com pressão |
| Balde | tolerância, contíguo, expansão em px, referência: camada atual ou todas |
| Conta-gotas | camada ou imagem composta; Alt temporário |
| Seleção | retângulo, elipse, laço, varinha; somar, subtrair, inverter, feather |
| Mover/Transformar | mover, escalar, rotacionar, inverter; Enter confirma, Esc cancela |

- A opacidade do pincel limita o traço inteiro (sem acúmulo nas autossobreposições); o fluxo acumula.
- A seleção é uma máscara de 8 bits respeitada por todas as ferramentas raster.
- Copiar, cortar, colar, apagar e preencher.
- Cor: roda HSV, sliders RGB/HSV, hexadecimal, primária/secundária, paleta persistente.
- Presets de pincel em JSON versionado: criar, duplicar, renomear, excluir, restaurar padrões.

### 4.5 Camadas
Criar (raster ou vetor), duplicar, renomear, excluir, reordenar, mesclar para baixo, achatar cópia, ocultar, bloquear, opacidade, miniatura.
- Modos: Normal, Multiplicar, Tela, Sobrepor, Escurecer, Clarear, Subexposição de cores (Color Dodge) e Adicionar. Use as fórmulas da especificação W3C Compositing and Blending; documente a de Adicionar.
- **Recorte:** a camada usa o alfa da primeira camada não recortada abaixo. Várias recortadas compartilham a mesma base. Ocultar a base oculta o grupo.
- **Travar transparência:** pinta RGB sem alterar o alfa.
- Mesclar camada vetorial com raster exige aviso de rasterização e é reversível.

### 4.6 Vetor e formas
- Caneta Bézier: clique cria canto, arraste cria alças, clique no primeiro nó fecha, Enter termina, Esc cancela.
- Formas: linha, retângulo (com cantos arredondados), elipse, polígono, estrela. Shift restringe; Alt desenha do centro. Formas permanecem paramétricas até a conversão em caminho.
- Traço vetorial à mão livre com simplificação ajustável e perfil de largura vindo da pressão.
- Edição: selecionar objeto ou nó, mover nós e alças, adicionar e remover nós, converter canto/suave/simétrico, dividir e unir caminhos, largura por nó.
- Preenchimento e contorno independentes; ordem, alinhar, duplicar, transformar.
- "Converter em caminho" e "Rasterizar camada". A rasterização é explícita e reversível.
- Zoom não degrada o vetor na tela.

### 4.7 Arquivos
**Projeto `.nanquim`** (ZIP, documentado em `docs/FILE_FORMAT.md`):
```
manifest.json      # formatVersion, appVersion, canvas, ordem e propriedades das camadas
layers/<id>/tiles/<x>_<y>.zst    # RGBA8 pré-multiplicado, sem perdas
vectors/<id>.json
thumbnail.png
```
Versionamento com migrações; versão futura gera erro claro sem modificar o arquivo.

**Exportação:**
- PNG: com transparência ou fundo, escala opcional, alfa convertido corretamente para não pré-multiplicado, sem overlays de interface.
- SVG: camadas vetoriais como `<path>` limpos; largura variável expandida em contorno preenchido; recorte via `<mask>`; camadas raster opcionalmente como PNG embutido. Avise sobre modos sem equivalente fiel.
- JSON vetorial: `{ schema: "nanquim.vector", version: 1, canvas, layers: [...] }`, com JSON Schema publicado e reimportação sem perdas.

Associe `.nanquim` ao aplicativo no instalador. Suporte caminhos com acentos e espaços.

### 4.8 Atalhos padrão
`N` lápis · `B` pincel · `W` aquarela · `E` borracha · `G` balde · `M` seleção retangular · `L` laço · `V` mover · `P` caneta · `A` editar nós · `U` formas · `[` `]` tamanho · `X` trocar cores · `H` espelhar vista · `Ctrl+Z` desfazer · `Ctrl+Y`/`Ctrl+Shift+Z` refazer · `Ctrl+N/O/S` · `Ctrl+Shift+S` salvar como · `Ctrl+D` desmarcar · `Ctrl+T` transformar · `Ctrl+0` ajustar à tela.

Registro central de atalhos, remapeável, com detecção de conflito, desativado em campos de texto e compatível com teclado ABNT2.

---

## 5. i18n & Temas

### 5.1 Internacionalização
- `pt-BR` é o padrão e o fallback. Entregue também `en` completo. Preveja `es`, `ja`, `ko` e `zh-CN`.
- Namespaces: `common`, `menu`, `tools`, `layers`, `dialogs`, `errors`, `settings`.
- Cobre menus, tooltips, `aria-label`, diálogos, erros, nomes padrão ("Camada 1") e presets embutidos.
- Nenhum texto visível hardcoded: regra de lint que falha o CI.
- Chaves tipadas; teste de paridade entre idiomas (chaves e variáveis de interpolação).
- Plurais e formatação via `Intl`. Rust retorna códigos de erro e parâmetros, nunca frases.
- Troca de idioma instantânea, sem reiniciar, persistida. Nomes já definidos pelo usuário não são traduzidos.
- Adicionar idioma exige apenas uma pasta de JSON e um registro em um arquivo central.
- Fontes com fallback para CJK e compatibilidade com IME. Pseudo-locale em desenvolvimento para detectar cortes.

### 5.2 Temas
- **Claro (padrão):** painéis claros, workspace cinza muito claro, papel branco.
- **Escuro:** painéis e workspace em cinzas neutros, sem preto puro. O papel e as cores da arte não mudam.
- Tokens semânticos em variáveis CSS (`--bg-workspace`, `--bg-panel`, `--text`, `--border`, `--accent`, `--focus`); nenhuma cor literal nos componentes. Cores do workspace WebGL vêm dos mesmos tokens.
- Troca instantânea por menu e botão, sem recarregar nem perder estado.
- Persistência nas preferências via Rust, aplicada antes da primeira pintura (sem flash).
- Contraste mínimo WCAG AA.

---

## 6. Plano de Implementação em Fases

| Fase | Entrega | Portão de saída |
|---|---|---|
| 0. Fundação e risco | Scaffold, CI, limites de módulos, `InputSource`, diagnóstico da caneta, protótipo de traço WebGL2 no worker | Instalador gerado no CI; relatório de latência e pressão; itens de hardware listados |
| 1. Shell, temas, i18n | Layout, painéis, preferências, atalhos, pt-BR/en | Troca de tema e idioma persiste; lint de strings passa |
| 2. Núcleo e raster | Documento, tiles, CommandBus, histórico, navegação, lápis, borracha, pressão, estabilizador | Testes de propriedade do undo/redo e golden do traço passam |
| 3. Camadas | Todas as operações, modos, recorte, trava de alfa | Golden de cada modo e combinações de recorte |
| 4. Persistência | `.nanquim`, PNG, autosave, recuperação | Round-trip sem perda; falha durante gravação preserva o original |
| 5. Ferramentas raster | Pincel, aquarela, balde, seleção, transformação, cor, presets | Todas respeitam seleção, bloqueios e histórico |
| 6. Vetor | Caneta, formas, nós, rasterização, SVG/JSON | Round-trip JSON idêntico; SVG validado visualmente |
| 7. Endurecimento | Desempenho, acessibilidade, instalador, documentação | Todos os critérios da seção 7 verificados ou `PENDENTE-MANUAL` |

Salvar, abrir e desfazer devem continuar funcionando ao fim de cada fase a partir da que os introduz. Cada fase termina com: `pnpm check` verde, `PLAN.md` atualizado e resumo do que funciona, do que foi testado e do que falta. Se o portão passar, siga para a próxima.

---

## 7. Critérios de Aceite

### 7.1 Funcionais
- [ ] A1. Cada botão, menu e atalho executa sua ação ou aparece desabilitado com motivo. Há um teste E2E que percorre o registro de comandos.
- [ ] A2. Todas as ferramentas funcionam após qualquer sequência de troca entre elas, sem traço preso ou operação pendente.
- [ ] A3. Qualquer sequência de comandos seguida de desfazer total restaura o estado inicial, pixel a pixel; refazer total restaura o final.
- [ ] A4. Salvar, fechar e reabrir preserva pixels, vetores, ordem, propriedades e recorte.
- [ ] A5. PNG transparente tem alfa correto, sem halos, em fundos claro e escuro.
- [ ] A6. SVG abre em navegador e no Inkscape com geometria fiel; o JSON valida contra o schema.
- [ ] A7. Tema e idioma mudam instantaneamente e persistem após reiniciar.
- [ ] A8. Após matar o processo, o app oferece recuperar o último autosave.

### 7.2 Desempenho (máquina de referência: 4 núcleos, 8 GB, GPU integrada, 1080p)
- [ ] P1. Inicialização a frio em até 3 s.
- [ ] P2. Em repouso com documento vazio, até 350 MB somando todos os processos, inclusive WebView2.
- [ ] P3. Canvas 4096×4096, 30 camadas com cerca de 30% de ocupação, pincel de 50 px: 60 FPS e processamento p95 por lote de entrada abaixo de 8 ms.
- [ ] P4. Instalador abaixo de 20 MB, sem contar o WebView2.
- [ ] P5. 30 minutos de desenho sintético sem crescimento contínuo de memória.

Meça com um script reproduzível e registre os números. Se uma meta não for atingida, informe o valor real e o gargalo; não altere a meta silenciosamente.

### 7.3 Testes automatizados
- Unitários: estabilizador, curvas, geometria Bézier, flood fill, blending, histórico, migrações, i18n.
- Propriedade: sequências aleatórias de comandos com undo/redo.
- Integração: engine + core com traços sintéticos de pressão e inclinação; arquivos corrompidos e maliciosos.
- Golden: comparação de imagens com tolerância documentada.
- E2E: criar, desenhar, organizar camadas, editar vetor, salvar, reabrir e exportar, nos dois temas e idiomas.

### 7.4 Checklist manual em Windows real (`docs/MANUAL_TESTS.md`)
- [ ] Pressão leve a máxima em Wacom e em ao menos uma Huion ou XP-Pen, com Windows Ink ligado.
- [ ] Windows Ink desligado: aviso claro ou WinTab funcionando, se implementado.
- [ ] Inclinação, ponta borracha e botões da caneta.
- [ ] Traços rápidos sem segmentos retos, pontos duplicados ou saltos no início e no fim.
- [ ] Sem atraso, círculo ou menu de "pressionar e segurar" do Windows.
- [ ] Desconectar a mesa e usar Alt+Tab durante um traço.
- [ ] Dois monitores com escalas diferentes e mesa mapeada em cada um.
- [ ] Instalar, atualizar, abrir `.nanquim` pelo Explorer e desinstalar em Windows 10 e 11.
- [ ] Caminhos com acentos e disco sem espaço durante o salvamento.

**Definição de pronto:** `pnpm check` e `pnpm tauri build` passam no Windows; instalador publicado; critérios verificados com evidência; pendências manuais listadas com honestidade; `README.md` em pt-BR com instalação, build, atalhos e configuração da mesa.

**Comece agora pela Fase 0.**