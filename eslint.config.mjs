import eslint from '@eslint/js'
import ts from 'typescript-eslint'
export default [
  {
    ignores: [
      'dist/**',
      'src-tauri/**',
      '.tools/**',
      'test-results/**',
      'artifacts/**',
      'playwright-report/**',
    ],
  },
  eslint.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'document',
        'window',
        'navigator',
        'WebGL2RenderingContext',
        'HTMLElement',
        'OffscreenCanvas',
      ],
    },
  },
  {
    files: ['src/ui/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'JSXText[value=/\\S/]', message: 'Use i18next.' },
        {
          selector:
            'JSXAttribute[name.name=/^(title|aria-label|placeholder|alt)$/] > Literal[value=/\\S/]',
          message: 'Use i18next.',
        },
      ],
    },
  },
]
