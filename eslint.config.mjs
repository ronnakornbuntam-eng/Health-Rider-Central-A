import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'docs/**/*', 'public/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
