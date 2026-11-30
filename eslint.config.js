import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'fixtures-private/', 'training/', 'public/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['src/track/**/*.ts', 'src/game/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'error' },
  },
  prettier,
);
