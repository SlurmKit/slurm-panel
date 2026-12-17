import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bindTokenInput } from '../packages/ui/components/token-input.js';

test('the login form starts with both guides open and has no password control', () => {
  const html = readFileSync(new URL('../packages/ui/index.html', import.meta.url), 'utf8');
  const login = html.match(/<form id="login"[\s\S]*?<\/form>/)[0];
  assert.doesNotMatch(login, /type="password"/);
  assert.match(login, /<input id="token"[^>]+type="text"[^>]+autocomplete="off"/);
  for (const key of ['command-block', 'advancedConnection'])
    assert.match(login, new RegExp('<details[^>]*"' + key + '"[^>]*\\bopen\\b'));
});

function setup() {
  const field = new EventTarget();
  field.setSelectionRange = (start, end) => {
    field.selectionStart = start;
    field.selectionEnd = end;
  };
  field.setSelectionRange(0, 0);
  const token = bindTokenInput(field);
  const dispatch = (name, data) => field.dispatchEvent(Object.assign(new Event(name, {cancelable: true}), data));
  return {field, token, dispatch};
}

test('paste and manual input stay masked and notify existing input listeners', () => {
  const {field, token, dispatch} = setup();
  const values = [];
  field.addEventListener('input', () => values.push(field.value));
  assert.equal(dispatch('paste', {clipboardData: {getData: () => 'SLURM_JWT=abc.def.xyz\r\n'}}), false);
  assert.equal(token.get(), 'SLURM_JWT=abc.def.xyz');
  assert.equal(dispatch('beforeinput', {inputType: 'insertText', data: '1'}), false);
  assert.equal(token.get(), 'SLURM_JWT=abc.def.xyz1');
  assert.deepEqual(values, ['•'.repeat(21), '•'.repeat(22)]);
  assert.equal(field.selectionStart, 22);
  for (const name of ['copy', 'cut', 'dragstart', 'drop']) assert.equal(dispatch(name), false);
});

test('editing the mask replaces or deletes only the selected part of the token', () => {
  const {field, token, dispatch} = setup();
  token.set('abc.def.xyz');
  assert.equal(field.value, '•'.repeat(11));
  field.setSelectionRange(4, 7);
  dispatch('paste', {clipboardData: {getData: () => 'hi'}});
  assert.equal(token.get(), 'abc.hi.xyz');
  assert.equal(field.selectionStart, 6);
  field.value = '•'.repeat(9);
  field.setSelectionRange(5, 5);
  dispatch('input');
  assert.equal(token.get(), 'abc.h.xyz');
  field.value = '••••test••••';
  field.setSelectionRange(8, 8);
  dispatch('input');
  assert.equal(token.get(), 'abc.test.xyz');
  assert.equal(field.value, '•'.repeat(12));
});

test('profile changes, native replacements and the clear button keep the mask synchronized', () => {
  const {field, token, dispatch} = setup();
  token.set('previous');
  field.value = 'next';
  field.setSelectionRange(4, 4);
  dispatch('input');
  assert.equal(token.get(), 'next');
  assert.equal(field.value, '••••');
  field.value = '';
  dispatch('input');
  assert.equal(token.get(), '');
  token.set('other');
  token.set('');
  assert.equal(field.value, '');
  assert.equal(token.get(), '');
});
