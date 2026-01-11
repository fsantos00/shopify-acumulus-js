/**
 * Prettier Configuration
 *
 * Enforces consistent code formatting.
 *
 * Run: npm run format
 */

module.exports = {
  // Line width
  printWidth: 100,

  // Indentation
  tabWidth: 2,
  useTabs: false,

  // Semicolons at end of statements
  semi: true,

  // Single quotes for strings
  singleQuote: true,

  // Quote props only when necessary
  quoteProps: 'as-needed',

  // Trailing commas in multi-line (ES5 compatible)
  trailingComma: 'es5',

  // Spaces inside braces: { foo: bar }
  bracketSpacing: true,

  // Parentheses around single arrow function parameter
  arrowParens: 'always',

  // Line endings (auto-detect, prefer LF)
  endOfLine: 'lf',

  // JSX quotes
  jsxSingleQuote: false,

  // Bracket same line for HTML/JSX
  bracketSameLine: false,

  // Prose wrapping for markdown
  proseWrap: 'preserve',

  // HTML whitespace sensitivity
  htmlWhitespaceSensitivity: 'css',

  // Overrides for specific files
  overrides: [
    {
      files: '*.json',
      options: {
        printWidth: 200,
        tabWidth: 2,
      },
    },
    {
      files: '*.md',
      options: {
        proseWrap: 'always',
        printWidth: 80,
      },
    },
    {
      files: '*.sql',
      options: {
        printWidth: 120,
      },
    },
  ],
};
