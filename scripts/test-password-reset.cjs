const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = readFileSync(path.join(__dirname, '../src/validation/passwordResetFields.ts'), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleExports = {};
vm.runInNewContext(output, { exports: moduleExports });
const validate = moduleExports.validatePasswordResetFields;

test('missing confirmation is attributed to the confirmation field, not the code', () => {
  assert.deepEqual({ ...validate('123456', 'NewPassword123!', '') }, {
    confirmation: 'Re-enter your new password.',
  });
});

test('mismatched passwords cannot proceed even with a valid code', () => {
  assert.deepEqual({ ...validate('123456', 'NewPassword123!', 'Different123!') }, {
    confirmation: 'Passwords do not match.',
  });
});

test('valid code and matching passwords pass client validation', () => {
  assert.deepEqual({ ...validate('123456', 'NewPassword123!', 'NewPassword123!') }, {});
});

test('invalid code and short password point to their own fields', () => {
  assert.ok(validate('ABC123', 'NewPassword123!', 'NewPassword123!').code);
  assert.ok(validate('123456', 'short', 'short').password);
});
