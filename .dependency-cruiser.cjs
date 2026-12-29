module.exports = {
  forbidden: [
    { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'core-is-pure',
      severity: 'error',
      from: { path: '^src/core/' },
      to: { pathNot: '^src/core/' },
    },
    {
      name: 'ui-through-application',
      severity: 'error',
      from: { path: '^src/ui/' },
      to: { path: '^src/(core|engine|platform)/' },
    },
    {
      name: 'engine-isolated',
      severity: 'error',
      from: { path: '^src/engine/' },
      to: { path: '^src/(application|ui|platform)/|(^|/)(react|react-dom|@tauri-apps)(/|$)' },
    },
    {
      name: 'tauri-only-in-platform',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/platform/' },
      to: { path: '(^|/)@tauri-apps/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
}
