# PinceLab

O nome definido pelo usuário é PinceLab. O nome provisório da especificação original foi substituído. Use `productName` de `src-tauri/tauri.conf.json` para o nome de exibição.

Ao iniciar cada tarefa, releia `docs/SPEC.md` e `docs/PLAN.md`. Respeite os portões sequenciais, registre decisões em `docs/DECISIONS.md` e faça commits por unidade lógica. Não declare testes sem evidência. Marque hardware indisponível como PENDENTE-MANUAL.

Use pnpm install --frozen-lockfile, pnpm dev, pnpm tauri dev, pnpm lint, pnpm typecheck, pnpm test, pnpm test:e2e, pnpm check e pnpm tauri build.

UI conversa com application. Core puro, mutações via comandos. Engine sem React ou Tauri, WebGL2 em worker, protocolo tipado versionado, amostras transferíveis fora do React. Tauri apenas em platform com simulação. Sem rede no app, textos localizados, dependências permissivas e travadas. Nunca descarte trabalho do usuário.
