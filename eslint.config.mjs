import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

const eslintConfig = [
  {
    ignores: ['.next/**', 'out/**', 'coverage/**', 'node_modules/**', 'public/**', 'next-env.d.ts'],
  },
  ...nextVitals,
  ...nextTypescript,
  {
    files: ['scripts/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
];

export default eslintConfig;
