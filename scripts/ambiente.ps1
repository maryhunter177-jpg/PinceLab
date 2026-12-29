# Ativa as ferramentas portáteis já instaladas neste workspace somente na sessão atual.
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolRoot = Join-Path $projectRoot '.tools'
$nodeDirectory = Join-Path $toolRoot 'node-v26.15.1-win-x64'
if (-not (Test-Path -LiteralPath (Join-Path $nodeDirectory 'node.exe'))) {
    throw 'Use o ambiente de desenvolvimento descrito no README.'
}
$env:CARGO_HOME = Join-Path $toolRoot 'cargo'
$env:RUSTUP_HOME = Join-Path $toolRoot 'rustup'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $toolRoot 'browsers'
$env:Path = "$nodeDirectory;$toolRoot\bin;$env:CARGO_HOME\bin;$env:Path"
