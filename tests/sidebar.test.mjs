import assert from 'node:assert/strict';
import test from 'node:test';
import {setupSidebar} from '../packages/ui/components/sidebar.js';

function setup(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const sidebar = new EventTarget(), layoutSize = new EventTarget();
  const handle = {setAttribute(key, value) { this[key] = String(value); }};
  const toggle = {dataset: {}, setAttribute: handle.setAttribute};
  const classes = new Set(), style = new Map();
  const saved = new Map([['slurm-panel.sidebarWidth', '72'], ['slurm-panel.sidebarExpandedWidth', '250']]);
  sidebar.classList = {
    contains: name => classes.has(name),
    toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
  };
  sidebar.contains = node => node === sidebar || node === handle;
  sidebar.querySelector = selector => selector === '.workspace-nav' ? {scrollTop: 0} : null;
  const document = new EventTarget();
  document.querySelector = selector => ({
    '#sidebar': sidebar, '#sidebarHandle': handle, '#sidebarToggle': toggle, '#layoutSize': layoutSize,
    '#openMenu': {}, '#closeMenu': {}, '#menuBackdrop': {}, main: {},
  })[selector];
  document.body = {classList: {contains: () => false}, style: {
    setProperty: (key, value) => style.set(key, value), removeProperty: key => style.delete(key),
  }};
  const window = Object.assign(new EventTarget(), {innerWidth: 1200});
  let rail = 56;
  const globals = {
    window, document, getComputedStyle: () => ({getPropertyValue: () => rail + 'px'}),
    matchMedia: query => Object.assign(new EventTarget(), {matches: query.includes('min-width')}),
    ResizeObserver: class { observe() {} },
    localStorage: {
      getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, String(value)),
      removeItem: key => saved.delete(key),
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {configurable: true, value});
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  let layouts = 0;
  setupSidebar(() => layouts++);
  function hover(pointerType = 'mouse') {
    sidebar.dispatchEvent(Object.assign(new Event('pointerover'), {pointerType, buttons: 0}));
  }
  return {
    handle, resizeRail(width) {
      rail = width;
      layoutSize.dispatchEvent(new Event('change'));
    },
    hover, leave: () => sidebar.dispatchEvent(new Event('pointerleave')),
    escape: () => document.dispatchEvent(Object.assign(new Event('keydown'), {key: 'Escape'})),
    key: key => handle.onkeydown({key, preventDefault() {}}),
    settle: () => t.mock.timers.tick(500),
    preview: () => classes.has('preview'), collapsed: () => classes.has('icons-only'),
    width: () => saved.get('slurm-panel.sidebarWidth'), layouts: () => layouts, toggle, style,
  };
}

test('layout changes update the collapsed divider without losing its expanded width', t => {
  const bar = setup(t);
  for (const width of [72, 64, 56]) {
    bar.resizeRail(width);
    assert.equal(bar.handle['aria-valuemin'], String(width));
    assert.equal(bar.handle['aria-valuenow'], String(width));
    assert.equal(bar.width(), '72');
  }
  bar.toggle.onclick();
  assert.equal(bar.width(), '250');
});

test('hover reveals labels without resizing the page or overwriting the saved width', t => {
  const bar = setup(t);
  assert.ok(bar.collapsed());
  bar.hover();
  bar.settle();
  assert.ok(bar.preview());
  assert.equal(bar.toggle['aria-label'], 'Pin sidebar');
  assert.equal(bar.toggle.title, '');
  assert.equal(bar.width(), '72');
  bar.leave();
  bar.settle();
  assert.ok(!bar.preview());
  assert.equal(bar.toggle['aria-expanded'], 'false');
  assert.equal(bar.toggle.title, 'Expand sidebar');
  assert.equal(bar.layouts(), 1);
  bar.hover();
  bar.settle();
  bar.toggle.onclick();
  bar.leave();
  bar.settle();
  assert.ok(!bar.preview() && !bar.collapsed());
  assert.equal(bar.width(), '250');
  assert.equal(bar.style.get('--sidebar-width'), '250px');
});

test('touch, a quick pass and Escape do not leave the sidebar open', t => {
  const bar = setup(t);
  bar.hover('touch');
  bar.settle();
  assert.ok(!bar.preview());
  bar.hover();
  bar.leave();
  bar.settle();
  assert.ok(!bar.preview());
  bar.hover();
  bar.settle();
  bar.escape();
  assert.ok(!bar.preview());
  assert.equal(bar.layouts(), 1);
});

test('the divider resizes from the rail even while labels are visible', t => {
  const bar = setup(t);
  bar.hover();
  bar.settle();
  bar.key('ArrowRight');
  assert.equal(bar.width(), '178');
  assert.ok(!bar.preview() && !bar.collapsed());
  bar.key('Home');
  assert.ok(bar.collapsed());
  bar.toggle.onclick();
  assert.equal(bar.width(), '178');
  bar.key('Enter');
  assert.equal(bar.width(), undefined);
  assert.ok(!bar.style.has('--sidebar-width'));
});
