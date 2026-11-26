import js from '@eslint/js'
import { existsSync } from 'node:fs'
import compat from 'eslint-plugin-compat'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const noComments = {
  meta: { type: 'suggestion', schema: [], messages: { comment: 'Pas de commentaire : renomme plutôt.' } },
  create(context) {
    return {
      Program() {
        context.sourceCode.getAllComments().forEach((comment) => context.report({ loc: comment.loc, messageId: 'comment' }))
      },
    }
  },
}

const stringComparison = 'BinaryExpression[operator=/^[=!]==?$/]:not([left.operator="typeof"]) > Literal[raw=/^[\'"]/]'
const restrictedImports = (groups, message) => ['error', { patterns: [{ group: groups, message }] }]
const citizenfx = '@citizenfx/*'
const forbidden = (...names) => names.flatMap((name) => [`**/${name}`, `**/${name}/**`])
const pureLayers = ['src/shared/**/*.ts']
const projects = ['pure', 'client', 'server', 'test', 'test.client', 'test.server'].map((name) => `./tsconfig.${name}.json`).filter((file) => existsSync(new URL(file, import.meta.url)))

export default defineConfig(
  { ignores: ['**/node_modules/', '**/coverage/', '**/tools/', 'eslint.config.js', '**/vitest.config.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: projects,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { local: { rules: { 'no-comments': noComments } } },
    rules: {
      'local/no-comments': 'error',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-magic-numbers': ['error', { ignore: [0, 1, -1], ignoreEnums: true, ignoreReadonlyClassProperties: true, ignoreTypeIndexes: true, detectObjects: false }],
      'no-restricted-syntax': ['error',
        { selector: stringComparison, message: 'Compare avec un membre de vocabulaire, pas une chaîne.' },
        { selector: 'SwitchCase > Literal[raw=/^[\'"]/]', message: 'Utilise un membre de vocabulaire dans les case.' },
        { selector: 'Literal[regex.flags=/v/]', message: 'Drapeau v absent de Chromium 103' },
      ],
      'id-length': ['error', { min: 3, properties: 'never', exceptions: ['x', 'y', 'z', 'id', 'ui', 'on', 'to', 'at', 'ok', 'v', '_'] }],
      'id-denylist': ['error', 'ctx', 'idx', 'msg', 'err', 'cb', 'evt', 'tmp', 'val', 'obj', 'arr', 'str', 'num', 'res', 'req', 'fn', 'm', 'e'],
      'max-lines': ['error', { max: 250, skipBlankLines: true }],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true }],
      'prefer-const': 'error',
      'no-param-reassign': ['error', { props: true }],
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true, allowTypedFunctionExpressions: true }],
    },
  },
  {
    files: ['**/*.ts'],
    ignores: ['src/{client,server}/**', 'test/{client,server}/**'],
    rules: { 'no-restricted-imports': restrictedImports([citizenfx], 'Les natives restent dans les côtés client et serveur.') },
  },
  { files: pureLayers, rules: { 'no-restricted-imports': restrictedImports([citizenfx, ...forbidden('client', 'server', 'infrastructure', 'sdk')], 'Shared reste pur.') } },
  { ...compat.configs['flat/recommended'], files: pureLayers, settings: { lintAllEsApis: true } },
  { files: ['test/**/*.ts'], rules: { 'max-lines-per-function': 'off' } },
  {
    files: ['src/{client,server}/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
    },
  },
)
