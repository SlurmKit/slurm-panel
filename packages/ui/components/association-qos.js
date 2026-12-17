import { t } from '../i18n/index.js';
import { commands, parentAssociation, parseRawLine, readRules, sameAssociation, sameQos } from '../slurm/association-qos.js';

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function describeRules(rules) {
  if (!rules) return t('Unknown authorization source');
  if (rules.inherited) return t('Inherited');
  if (rules.fixed) return t('Explicit list') + ' · ' + rules.fixed.join(', ');
  const labels = [];
  if (rules.added.length) labels.push(t('Added locally') + ' · ' + rules.added.join(', '));
  if (rules.excluded.length) labels.push(t('Excluded locally') + ' · ' + rules.excluded.join(', '));
  return labels.join('\n');
}

export function associationQos({ row, rows, op, read, writable, restore, changed }) {
  const section = element('section');
  section.className = 'association-qos';
  const fields = element('dl');
  function field(label, value) {
    const node = element('dd', value);
    fields.append(element('dt', t(label)), node);
    return node;
  }
  const effective = field('Effective QoS', Array.isArray(row.qos) ? row.qos.join(', ') || '—' : '—');
  const defaultQos = row.default?.qos;
  field('Default QoS', defaultQos || '—');
  const source = field('Authorization source', t('Loading…'));
  source.setAttribute('aria-live', 'polite');
  const parent = parentAssociation(row, rows);
  const cli = commands(row);
  const inspect = element('details');
  const input = element('input');
  input.autocomplete = 'off';
  input.placeholder = t('Paste the single output line');
  input.setAttribute('aria-label', input.placeholder);
  const restoreBox = element('details');
  restoreBox.className = 'restore-qos';
  const status = element('p');
  status.setAttribute('role', 'status');
  section.append(fields, inspect, restoreBox, status);
  inspect.hidden = !cli;
  input.onkeydown = event => {
    if (event.key === 'Enter') event.preventDefault();
  };
  if (cli) inspect.append(element('summary', t('Check local rules with sacctmgr')),
    element('code', cli.inspect), input);
  let apiRules;
  let submitted = false;
  const allowed = writable && row.account && row.cluster && parent && Array.isArray(parent.qos) && Array.isArray(row.qos) &&
    defaultQos != null && (!defaultQos || parent.qos.includes(defaultQos));
  const verify = element('button');
  verify.type = 'button';
  function render() {
    const rules = input.value.trim() ? parseRawLine(row, input.value) : apiRules;
    source.textContent = input.value.trim() && !rules ? t('Invalid rules or different association') : describeRules(rules);
    const direct = Boolean(restore && apiRules && !submitted);
    inspect.hidden = !cli || direct;
    restoreBox.hidden = !allowed || apiRules?.inherited || (!cli && !direct);
    restoreBox.replaceChildren(element('summary', t('Restore inheritance')));
    if (restoreBox.hidden) {
      restoreBox.open = false;
      return;
    }
    restoreBox.append(element('p', t('Clear local rules and follow future parent changes.')),
      element('strong', (row.qos.join(', ') || '—') + ' → ' + (parent.qos.join(', ') || '—')),
      element('p', t('Default QoS') + ' · ' + (defaultQos || '—')));
    if (!direct) {
      restoreBox.append(element('p', t('Run this command on the cluster, confirm the target, then repeat the check above and paste the new output.')),
        element('code', cli.restore));
    }
    verify.textContent = t(direct ? 'Apply and verify' : 'Recheck association');
    restoreBox.append(verify);
  }
  restoreBox.hidden = true;
  input.oninput = () => {
    status.textContent = '';
    render();
  };
  readRules(op, row, read).catch(() => undefined).then(rules => {
    apiRules = rules;
    render();
  });
  function staleAssociation() {
    changed();
    throw Error(t('Association changed. Reopen and review it.'));
  }
  async function snapshot() {
    const result = await read(op.path);
    const items = result.associations || [];
    const matches = items.filter(item => sameAssociation(item, row));
    const current = matches[0];
    if (result.warnings?.length) throw Error(t('Inheritance unverified. Check the local rules and effective QoS.'));
    if (matches.length !== 1 || current.id !== row.id || current.default?.qos !== defaultQos ||
        !sameQos(parentAssociation(current, items)?.qos, parent.qos)) staleAssociation();
    return current;
  }
  verify.onclick = async () => {
    verify.disabled = input.disabled = true;
    section.setAttribute('aria-busy', 'true');
    status.textContent = t('Loading…');
    const direct = Boolean(restore && apiRules && !submitted);
    try {
      if (direct) {
        const current = await snapshot();
        if (!sameQos(current.qos, row.qos)) staleAssociation();
        const latest = await readRules(op, current, read);
        if (JSON.stringify(latest) !== JSON.stringify(apiRules)) staleAssociation();
        submitted = true;
        await restore();
      }
      const current = await snapshot();
      effective.textContent = current.qos.join(', ') || '—';
      const latest = await readRules(op, current, read).catch(() => undefined);
      const rules = latest || (!direct && parseRawLine(current, input.value));
      if (!sameQos(current.qos, parent.qos) || !rules?.inherited) {
        if (!sameQos(current.qos, row.qos) || (latest && apiRules && JSON.stringify(latest) !== JSON.stringify(apiRules)))
          staleAssociation();
        throw Error(t('Inheritance unverified. Check the local rules and effective QoS.'));
      }
      changed();
      inspect.hidden = true;
      source.textContent = describeRules(rules);
      restoreBox.hidden = true;
      status.textContent = t('Inheritance verified. Default QoS preserved.');
    } catch (error) {
      if (submitted) {
        restoreBox.hidden = true;
        source.textContent = t('Unknown authorization source');
      }
      status.textContent = error.message;
    } finally {
      section.removeAttribute('aria-busy');
      verify.disabled = false;
      input.disabled = false;
    }
  };
  return section;
}
