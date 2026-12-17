import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { bindLayoutSize } from '../packages/ui/components/layout-size.js';
import { setLanguage } from '../packages/ui/i18n/index.js';

// This blocking head script runs before the controls or the app module exist.
const initial = readFileSync(new URL('../packages/ui/components/initial-theme.js', import.meta.url), 'utf8');

function initialSize(preferences) {
  const root = {dataset: {}};
  const document = Object.assign(new EventTarget(), {
    documentElement: root, querySelector: () => ({}),
  });
  runInNewContext(initial, {
    document, window: new EventTarget(), matchMedia: () => new EventTarget(),
    localStorage: {getItem(key) {
      if (!preferences) throw new Error('Storage is unavailable');
      return preferences[key.slice('slurm-panel.'.length)] ?? null;
    }},
  });
  return root.dataset.layoutSize;
}

test('the first paint defaults to medium and keeps previously enabled compact mode', () => {
  assert.equal(initialSize({}), 'medium');
  assert.equal(initialSize({compactLayout: 'false'}), 'medium');
  assert.equal(initialSize({compactLayout: 'true'}), 'small');
  assert.equal(initialSize({layoutSize: 'invalid'}), 'medium');
  assert.equal(initialSize(null), 'medium');
});

test('an explicit layout size always supersedes the previous compact switch', () => {
  for (const layoutSize of ['large', 'medium', 'small']) {
    for (const compactLayout of ['true', 'false'])
      assert.equal(initialSize({layoutSize, compactLayout}), layoutSize);
  }
});

test('dragging previews a localized size, release and +/- clicks apply one step at a time', t => {
  t.after(() => setLanguage('en'));
  const setAttribute = function (key, value) { this[key] = value; };
  const slider = Object.assign(new EventTarget(), {
    max: '2', valueAsNumber: 2, setAttribute, style: {setProperty: setAttribute},
  });
  const value = {}, smaller = {}, larger = {};
  const row = {querySelector: selector => ({
    '#layoutSize': slider, '#layoutSizeValue': value,
    '#layoutSmaller': smaller, '#layoutLarger': larger,
  })[selector]};
  const applied = [];
  const render = bindLayoutSize(row, 'medium', size => applied.push(size));
  assert.equal(slider.valueAsNumber, 1);
  assert.equal(slider.style['--position'], '50%');
  assert.equal(value.textContent, 'Medium');
  assert.ok(!smaller.disabled && !larger.disabled);
  setLanguage('zh-CN');
  render();
  assert.equal(slider['aria-valuetext'], '中');
  slider.valueAsNumber = 0;
  slider.dispatchEvent(new Event('input'));
  assert.equal(slider.style['--position'], '0%');
  assert.equal(value.textContent, '小');
  assert.ok(smaller.disabled && !larger.disabled);
  assert.deepEqual(applied, []);
  slider.dispatchEvent(new Event('change'));
  larger.onclick();
  larger.onclick();
  assert.equal(slider.style['--position'], '100%');
  assert.equal(slider['aria-valuetext'], '大');
  assert.ok(!smaller.disabled && larger.disabled);
  smaller.onclick();
  assert.equal(value.textContent, '中');
  assert.deepEqual(applied, ['small', 'medium', 'large', 'medium']);
});
