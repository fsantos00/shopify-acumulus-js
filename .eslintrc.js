/**
 * ESLint Configuration
 *
 * Enforces code quality, detects dead code, and maintains consistency.
 *
 * Run: npm run lint
 * Fix: npm run lint:fix
 */

module.exports = {
  root: true,
  env: {
    node: true,
    es2022: true,
    jest: true,
  },
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
  extends: ['eslint:recommended'],
  plugins: ['import'],
  rules: {
    // =========================================================================
    // Dead Code Detection
    // =========================================================================

    // Detect unused variables (error - must fix)
    'no-unused-vars': [
      'error',
      {
        vars: 'all',
        args: 'after-used',
        argsIgnorePattern: '^_', // Allow _unused pattern
        varsIgnorePattern: '^_',
        caughtErrors: 'all',
        caughtErrorsIgnorePattern: '^_',
        ignoreRestSiblings: true,
      },
    ],

    // Detect unreachable code
    'no-unreachable': 'error',

    // Detect dead code after return/throw/continue/break
    'no-unreachable-loop': 'error',

    // Detect constant conditions (if(true), while(false))
    'no-constant-condition': ['error', { checkLoops: false }],

    // Detect expressions with no effect
    'no-unused-expressions': [
      'error',
      {
        allowShortCircuit: true,
        allowTernary: true,
        allowTaggedTemplates: true,
      },
    ],

    // =========================================================================
    // Import/Export Rules
    // =========================================================================

    // Ensure imports point to resolvable files/modules
    'import/no-unresolved': [
      'error',
      {
        commonjs: true,
        ignore: ['^\\.\\./', '^\\./', '^@/'], // Allow relative imports
      },
    ],

    // Detect unused exports (helps find dead code)
    // Note: This is expensive, enable selectively
    // 'import/no-unused-modules': ['warn', { unusedExports: true }],

    // Prevent duplicate imports
    'import/no-duplicates': 'error',

    // Ensure named imports match exported names
    'import/named': 'error',

    // Sort imports for consistency
    'import/order': [
      'warn',
      {
        groups: [
          'builtin',
          'external',
          'internal',
          'parent',
          'sibling',
          'index',
        ],
        'newlines-between': 'always',
        alphabetize: {
          order: 'asc',
          caseInsensitive: true,
        },
      },
    ],

    // =========================================================================
    // Code Quality
    // =========================================================================

    // Limit cyclomatic complexity (too complex = hard to maintain)
    // Note: 40 allows for complex but readable XML builders and DB helpers
    complexity: ['warn', { max: 40 }],

    // Limit function length
    // Note: 175 allows for webhook handlers that follow consistent patterns
    'max-lines-per-function': [
      'warn',
      {
        max: 175,
        skipBlankLines: true,
        skipComments: true,
      },
    ],

    // Limit nesting depth
    'max-depth': ['warn', { max: 4 }],

    // Limit callback nesting
    'max-nested-callbacks': ['warn', { max: 4 }],

    // Limit parameters
    'max-params': ['warn', { max: 5 }],

    // =========================================================================
    // Best Practices
    // =========================================================================

    // Require === and !==
    eqeqeq: ['error', 'always', { null: 'ignore' }],

    // Disallow var, use let/const
    'no-var': 'error',

    // Prefer const when variable is not reassigned
    'prefer-const': [
      'error',
      {
        destructuring: 'all',
        ignoreReadBeforeAssign: true,
      },
    ],

    // Require return statements in array methods
    'array-callback-return': 'error',

    // Disallow await inside loops (usually a mistake)
    'no-await-in-loop': 'warn',

    // Disallow console (warn, not error - sometimes needed)
    // Note: console.log allowed for startup logging and scripts
    'no-console': ['warn', { allow: ['warn', 'error', 'info', 'log'] }],

    // Require default case in switch
    'default-case': 'warn',

    // Disallow empty functions
    'no-empty-function': ['warn', { allow: ['constructors'] }],

    // Disallow eval
    'no-eval': 'error',

    // Disallow implied eval via setTimeout/setInterval strings
    'no-implied-eval': 'error',

    // Disallow unnecessary catch clauses
    'no-useless-catch': 'error',

    // Disallow redundant return statements
    'no-useless-return': 'error',

    // Require radix in parseInt
    radix: 'error',

    // =========================================================================
    // Error Prevention
    // =========================================================================

    // Detect duplicate keys in objects
    'no-dupe-keys': 'error',

    // Detect duplicate case labels
    'no-duplicate-case': 'error',

    // Detect empty character classes in regex
    'no-empty-character-class': 'error',

    // Detect irregular whitespace
    'no-irregular-whitespace': 'error',

    // Disallow reassigning function parameters
    'no-param-reassign': ['warn', { props: false }],

    // Detect self-assignment
    'no-self-assign': 'error',

    // Detect self-comparison
    'no-self-compare': 'error',

    // =========================================================================
    // Async/Promise Rules
    // =========================================================================

    // Require handling promise rejections
    'no-promise-executor-return': 'error',

    // Disallow returning values from promise executor
    'require-atomic-updates': 'error',

    // Prefer async/await over .then()
    'prefer-promise-reject-errors': 'error',

    // =========================================================================
    // Style (handled by Prettier, but some semantic rules)
    // =========================================================================

    // Note: curly rule disabled - Prettier handles brace formatting
    // curly: ['error', 'multi-line', 'consistent'],

    // Require semicolons
    semi: ['error', 'always'],

    // Single quotes
    quotes: ['error', 'single', { avoidEscape: true }],
  },

  // Settings for import plugin
  settings: {
    'import/resolver': {
      node: {
        extensions: ['.js', '.json'],
        moduleDirectory: ['node_modules', 'src'],
      },
    },
  },

  // Override rules for specific file patterns
  overrides: [
    // Test files - allow console, looser complexity
    {
      files: ['**/*.test.js', '**/tests/**/*.js', '**/scripts/**/*.js'],
      rules: {
        'no-console': 'off',
        'max-lines-per-function': 'off',
        complexity: 'off',
      },
    },
    // Config files - allow require
    {
      files: ['*.config.js', '.eslintrc.js'],
      rules: {
        'import/no-commonjs': 'off',
      },
    },
  ],

  // Ignore patterns
  ignorePatterns: [
    'node_modules/',
    'coverage/',
    'logs/',
    '*.min.js',
    'dist/',
  ],
};
