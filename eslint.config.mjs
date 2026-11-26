import firebaseSecurityRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', '.gmp_cache/**'],
  },
  firebaseSecurityRules.configs['flat/recommended'],
];
