# Testes manuais em Windows x64

Todas as verificações abaixo estão **PENDENTE-MANUAL**. Use o aplicativo instalado para testar o WebView2. O navegador de desenvolvimento e a entrada sintética servem para comparação e devem ter resultados separados.

## Registro de cada execução

Registre data, versão do aplicativo, commit, origem e SHA-256 do instalador, versão do Windows e do WebView2, GPU, modelo da mesa e da caneta, versão do driver, conexão, configuração do Windows Ink, resolução, escala e frequência de cada monitor. Indique o código do teste, o resultado observado, os passos para repetir qualquer falha e o caminho das evidências.

Use desenhos de teste. Os registros podem conter coordenadas e horários que permitem reconstruir gestos. Guarde os arquivos localmente e revise o conteúdo antes de compartilhá-los.

## A3 · Renomear com a caneta · 0.2.12

1. Em um documento de teste com duas camadas, toque com a ponta da caneta no lápis da linha que não está selecionada. Confira se o nome fica selecionado para digitação.
2. Digite um nome, toque fora e verifique se apenas o nome daquela linha mudou. Repita e pressione Esc para cancelar.
3. Arraste a linha pelo nome, confirme a reordenação e confira se ainda consegue desenhar na camada selecionada.

## A2 · Desenhos de outros programas · 0.2.11

1. Em Ctrl+O, escolha um SAI ou SAI2. Cancele a orientação e confirme que o projeto permanece intacto. Repita e escolha uma cópia PSD de 8 bits exportada pelo PaintTool SAI.
2. Alterne a visibilidade das camadas, compare os contornos e recortes, edite uma camada e salve como projeto. Reabra o projeto e confira a ordem das camadas. Compare com Ctrl+I, que importa a composição.
3. Abra KRA e ORA com transparência, confira as dimensões e teste uma cópia sem composição. O último desenho válido deve permanecer aberto.

## A1 · Abrir imagens no Windows · 0.2.10

1. Pressione Ctrl+O. Confira o filtro **Todos os arquivos**, alterne para **Imagens e desenhos** e abra um JPG. Verifique o nome, as dimensões e a camada única.
2. Faça um traço, pressione Ctrl+O e cancele o aviso de alterações. Confira que o traço permanece. Com Ctrl+S, salve uma cópia em `.pincelab` e confira que o JPG original continua intacto.
3. Abra um PNG com transparência, depois use Ctrl+I para posicionar uma referência. Compare com a abertura de um projeto pelo filtro `*.pincelab`, que recupera a estrutura de camadas.

## N1 · Nome do projeto no Windows · 0.2.9

1. Clique na folha com **+**, digite **Esboço 1** e pressione Enter. Faça um traço e salve com Ctrl+S. No diálogo do Windows, altere a sugestão para **Estudo.v2.pincelab**.
2. Confira **Estudo.v2** na barra do estúdio e no título da janela. Abra esse arquivo de novo e confira o mesmo nome e o traço.
3. Clique no nome, digite **Estudo final** e confirme. Cancele o diálogo de salvamento e confira que o asterisco permanece. Salve com o novo nome e confirme no Explorador que o original continua na pasta.

## Estúdio de ilustração 0.2.0

Abra o estúdio e varie a pressão sobre a folha. Compare as opções de tamanho e opacidade por pressão. Experimente o verso da caneta, a perda de foco, o retorno ao editor e o uso com Windows Ink desligado. Teste em escalas de monitor diferentes. Salve um projeto com camadas e confira o resultado reaberto. Compare o SVG no Inkscape.

## Diagnóstico da caneta

Abra **Ajuda > Diagnóstico da caneta**.

Execute em uma Wacom e em pelo menos uma Huion ou XP-Pen. Registre cada combinação separadamente. Se um recurso físico estiver ausente, anote a limitação e mantenha o teste pendente até usar um modelo compatível.

| ID e estado | Procedimento | Resultado esperado |
| --- | --- | --- |
| C1 · PENDENTE-MANUAL | Ative Windows Ink no perfil do aplicativo no driver. Reabra o programa. Passe a ponta sobre a área de teste e desenhe cinco linhas, aumentando aos poucos da pressão leve à máxima confortável e voltando. Repita com o mouse. | O tipo é `pen` durante o desenho com caneta. A pressão varia entre 0 e 1 e a largura acompanha a força. Não há tinta só por aproximação. O mouse desenha com pressão 1. |
| C2 · PENDENTE-MANUAL | Incline a caneta nos dois sentidos de cada eixo. Gire a ponta se houver suporte. Pressione os botões laterais um de cada vez e inverta a caneta sobre um traço. | Os eixos respondem e mudam de sinal. A rotação varia em modelos compatíveis. Os botões são identificados e voltam ao estado de repouso. A ponta invertida é reconhecida como borracha e apaga o traço. |
| C3 · PENDENTE-MANUAL | Faça dez círculos rápidos, dez zigue-zagues e pontos isolados. Mude a direção junto às bordas. Em tela sensível ao toque, encoste um dedo enquanto desenha com a caneta. | Sem atalhos retos nas curvas, duplicação de amostras por duas fontes de movimento, saltos nas pontas, linhas ligando gestos separados ou marcas do dedo durante o traço. |
| C4 · PENDENTE-MANUAL | Toque, mantenha a ponta parada por dois segundos e arraste. Repita levantando rapidamente. Filme o contato e a tela juntos se perceber atraso. | A marca começa no contato. Nenhum círculo de espera, menu de contexto ou bloqueio do primeiro movimento. |
| C5 · PENDENTE-MANUAL | Durante um traço, pressione Alt+Tab, levante a ponta fora da janela e volte. Repita saindo da área e soltando a ponta. Em outra tentativa, desconecte a mesa durante o movimento, reconecte e desenhe em outro canto. | A operação interrompida termina ou é cancelada. O cursor solto não pinta. Um novo gesto começa no local correto e não se liga ao ponto anterior. |
| C6 · PENDENTE-MANUAL | Configure dois monitores em 100% e 150% ou 200%. Mapeie a mesa para o primeiro, desenhe em cada canto e no centro, mova a janela para o segundo e refaça o mapeamento. Redimensione e volte ao primeiro monitor. | Ponta, cursor e traço se alinham nos dois monitores. Traços anteriores permanecem visíveis ao restaurar o tamanho da janela. Os controles continuam legíveis e acessíveis. |
| C7 · PENDENTE-MANUAL | Desative Windows Ink no driver, reabra o aplicativo e repita C1. Registre o tipo e a pressão detectados. Restaure a configuração original e execute C1 de novo. | Se os dados de caneta deixarem de chegar, o diagnóstico orienta a ativar Windows Ink ou o adaptador WinTab, quando disponível, preserva a pressão. A ausência de WinTab não impede a abertura. |

Se C1 falhar, confirme primeiro a variação de pressão no painel do fabricante. Repita com Windows Ink habilitado no perfil correto e compare os registros do WebView2 e do navegador. Registre uma falha reproduzível de hardware para a decisão sobre WinTab prevista na seção 2 da especificação.

## Registro, pressão e latência

1. **L1 · PENDENTE-MANUAL.** Abra uma sessão nova, desenhe por 30 segundos com pressão variável e exporte o registro. Faça outro gesto e exporte novamente. Em Downloads, confira dois arquivos `diagnostico-caneta-*.json` distintos. O primeiro deve permanecer intacto. Repita em um perfil de teste cujo caminho tenha acentos e espaços.
2. **L2 · PENDENTE-MANUAL.** No PowerShell, substitua o caminho abaixo pelo do primeiro arquivo. Confirme que o JSON abre, compare a pressão, a inclinação e os botões com o observado em C1 e C2 e confira uma sequência de início, movimento e fim. Repita para o segundo arquivo e identifique o gesto novo.

   ```powershell
   $arquivo = 'D:\Perfil de teste\João\Downloads\diagnostico-caneta-123-0.json'
   Get-FileHash -LiteralPath $arquivo -Algorithm SHA256
   $registro = Get-Content -LiteralPath $arquivo -Encoding UTF8 -Raw | ConvertFrom-Json
   $registro | Select-Object schema, version, total, strokes, droppedSamples, workerP95Ms, roundTripP95Ms
   $registro.samples | Group-Object -Property pointerType, phase | Select-Object Name, Count
   $contato = $registro.samples | Where-Object {
     $_.pointerType -eq 'pen' -and $_.phase -in 'start', 'move'
   }
   $contato | Measure-Object -Property pressure -Minimum -Maximum
   $contato | Select-Object -First 10 time, pressure, tiltX, tiltY, twist, buttons, eraser
   ```

   Confirme `schema` igual a `nanquim.diagnostic`, versão 1 e `total` igual ao número de amostras presentes somado a `droppedSamples`. Quando esse último campo for positivo, as amostras mais antigas já saíram do registro. Repita com sessões curtas para analisar um gesto completo.

3. **L3 · PENDENTE-MANUAL.** Faça três sessões de 30 segundos por dispositivo. Registre a fonte de movimento, a taxa de amostragem em Hz durante o movimento, a pressão mínima e máxima durante o contato e os valores `workerP95Ms` e `roundTripP95Ms`. O primeiro mede o processamento de lotes no worker. O segundo vai da amostra até o retorno da mensagem à janela. Um valor nulo significa que não houve medição.

   Anote separadamente a latência de ponta a tela se houver filmagem em alta velocidade. Conte os quadros entre o primeiro contato e a primeira marca visível e multiplique por 1.000 dividido pelos quadros por segundo da câmera. A carga de referência P3 exige o editor e suas 30 camadas.

## Instalador NSIS e WebView2

Execute I1 a I4 em ambientes de teste independentes de **Windows 10 x64** e **Windows 11 x64**. Guarde os números das duas versões instaladas e a origem dos artefatos. Use máquinas descartáveis para simular a ausência do runtime.

| ID e estado | Procedimento | Resultado esperado |
| --- | --- | --- |
| I1 · PENDENTE-MANUAL | Baixe o instalador do artefato de CI, confira o hash e o tamanho em bytes. Em conta padrão com WebView2 instalado, desconecte a rede, instale, abra pelo menu Iniciar, desenhe e exporte o diagnóstico. | Instalação para o usuário atual. O aplicativo inicia e exporta localmente sem rede. Compare o tamanho com P4, abaixo de 20 MB sem contar o runtime. |
| I2 · PENDENTE-MANUAL | Em imagem limpa sem WebView2 e com internet, execute o instalador. Verifique a instalação do runtime, desconecte a rede e reabra o aplicativo. | O instalador obtém o WebView2. O diagnóstico funciona offline após a instalação. |
| I3 · PENDENTE-MANUAL | Guarde o hash de um registro exportado. Feche o aplicativo, instale uma versão posterior sobre a anterior e abra PinceLab pelo menu Iniciar. Verifique as associações de `.pincelab` e `.nanquim` em Aplicativos padrão. | A versão nova abre, o registro conserva o hash e as associações estão disponíveis. A abertura do conteúdo do projeto é verificada em A1. |
| I4 · PENDENTE-MANUAL | Desinstale pelo painel de aplicativos do Windows. Confira a lista de aplicativos, os atalhos, a associação e o arquivo exportado. | O programa e seus atalhos são removidos. A associação não aponta para um executável ausente. Os arquivos do usuário permanecem intactos. |

## Atalhos da caneta

- **B3 · PENDENTE-MANUAL · One by Wacom CTL-472.** Com Panorâmica/Rolagem no botão perto da ponta e clique direito no mais distante, mantenha a ponta em suspensão sobre a folha. Partindo de 100% e 0°, pressione vermelho, azul, Ctrl + vermelho e Ctrl + azul. Espere 125%, 100%, −15° e 0°. Confira que segurar o vermelho e mover a caneta não dispara uma sequência de zoom. Verifique que outro programa mantém as funções configuradas no driver.

- **B1 · PENDENTE-MANUAL.** Na mesa física, aproxime a ponta de uma marca fora do centro da folha. Sem encostar, pressione cada botão e mantenha-o por dois segundos. Espere um único passo de zoom por pressão. Repita com Ctrl e confira 15° em cada direção, com a marca sob a ponta e o histórico intacto. Desenhe, teste a borracha e repita com a vista espelhada.
- **B2 · PENDENTE-MANUAL.** Confira os sinais em Ajuda > Diagnóstico da caneta. Teste a preferência Inverter botões após reiniciar. Em um perfil de teste da mesa, atribua F8 e F7 aos botões e confira as combinações com Ctrl. Repita com Windows Ink desligado quando o driver permitir.

## Linhas vetoriais

- **V1 · PENDENTE-MANUAL.** Com a One by Wacom, desenhe uma diagonal em Linha. Puxe o meio com a ponta e confira três pontos no mesmo traço. Segure Ctrl e mova o ponto central para criar uma curva. Ajuste uma alça e repita em outro trecho com o botão azul configurado para clique direito. Fora do traço, confira o zoom e a rotação com Ctrl. Confira o cancelamento por Esc, o histórico e a reabertura do projeto em uma cópia de teste.

## Camadas e borracha

- **C1 · PENDENTE-MANUAL.** Na Camada 1, importe uma imagem a 30% de opacidade, pinte com a caneta e trace uma curva com Linha. Passe a borracha pelo meio da curva. Verifique que há apenas uma camada, que os dois lados são editáveis e que Ctrl+Z restaura o trecho. Repita com a ponta borracha, se disponível.
- **C2 · PENDENTE-MANUAL.** Crie duas camadas pelos botões. Segure o nome de uma delas com a ponta da caneta e solte acima e abaixo da outra. Confira o indicador, o cancelamento com Esc, a rolagem em uma lista longa e a restauração da ordem com Ctrl+Z.
- **C3 · PENDENTE-MANUAL.** Com a caneta física, use Linha em preto a 70% de zoom. Trace duas diagonais separadas na Camada 1. Confira as duas na folha e no navegador, inclusive ao trocar para Pincel. Verifique a indicação Pixels + vetor, o olho da camada e a cor durante a edição de nós. Crie uma camada vazia e desfaça a criação. Os dois traços devem permanecer visíveis.

## Pressão vetorial 0.2.7

- **V2 · PENDENTE-MANUAL.** Na Wacom, com Windows Ink ligado, use Linha a 30 px na Camada 1. Comece de leve, pressione mais no meio e alivie. Verifique o afinamento dos extremos e a presença de apenas dois pontos. Repita com Shift. Salve e reabra. Puxe o meio com Ctrl e confira se surge um único ponto novo com duas alças. Verifique a espessura após desfazer e refazer.
- **V3 · PENDENTE-MANUAL.** Na Caneta Bézier, marque três pontos com forças diferentes e arraste para formar alças. Finalize com Enter. Compare a folha, o projeto reaberto e o SVG. Desative Pressão na espessura e confira a largura fixa dos traços novos. Repita com mouse e com a pressão do driver desativada. Confira os atalhos dos botões laterais.

## Importação pelo Windows

- **R1 · PENDENTE-MANUAL.** Arraste uma imagem de teste do Explorador para o estúdio. Reduza a escala, ajuste a opacidade e importe com a camada de desenho marcada. Desenhe e oculte a referência. Apenas o traço novo deve permanecer visível. Repita colando uma imagem copiada de outro aplicativo.
- **R2 · PENDENTE-MANUAL.** Com e sem um codec HEIF instalado, importe uma fotografia HEIC de teste. Confira a prévia quando houver suporte e a preservação do documento em caso de falha.

## Arquivos do projeto a partir da fase 4

- **A1 · PENDENTE-MANUAL.** Salve uma cópia de teste em `Ilustração de João\Céu azul.pincelab`, feche o aplicativo e abra o arquivo pelo Explorer em Windows 10 e 11. Verifique se o documento correto foi carregado com dimensões, pixels, ordem e propriedades das camadas preservados. Repita com a extensão de compatibilidade e após a atualização I3. Inclua objetos vetoriais quando a fase 6 estiver disponível.
- **A2 · PENDENTE-MANUAL.** Use um volume virtual descartável com cota pequena e um projeto de teste já salvo. Registre o SHA-256 do arquivo original. Reduza o espaço livre desse volume até faltar espaço para a nova versão e tente salvar alterações. Espere um erro claro, mantenha as alterações em memória e compare o hash do original. Salve em outro volume e valide as duas versões após reabrir. Nunca esgote o disco do sistema ou um volume de trabalho.
- **A3 · PENDENTE-MANUAL.** Em ambiente de teste, faça uma alteração identificável, espere mais de dois minutos e confirme a criação da cópia de recuperação. Encerre apenas o processo de teste pelo Gerenciador de Tarefas. Reabra o aplicativo, aceite a recuperação e salve em novo caminho. Confira a alteração recuperada e a integridade do arquivo original.
