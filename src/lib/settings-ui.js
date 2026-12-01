// Settings sections shared by the popup (compact, one section per screen) and the full options page.
import { t, errorText } from './i18n.js';
import { h, icon, solidIcon } from './dom.js';
import { toast, confirmDialog, passwordField, avatar, applyTheme } from './ui.js';
import * as vault from './vault.js';
import { updateSettings } from './settings.js';
import { helloAvailable, enableHello } from './hello.js';
import { passwordScore } from './crypto.js';

const lang = () => (chrome.i18n?.getUILanguage?.().startsWith('id') ? 'id' : 'en');

export function settingRow(title, hint, control) {
  return h('div', { class: 'setting' }, h('div', { class: 'setting-text' }, h('div', { class: 'setting-title' }, title), hint && h('div', { class: 'muted small' }, hint)), control);
}

export function select(options, value, onChange) {
  return h('select', { class: 'input compact', onChange: (e) => onChange(Number(e.target.value)) },
    options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
}

export function toggle(value, onChange) {
  const input = h('input', { type: 'checkbox', checked: value, onChange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'switch' }, input, h('span'));
}

function ago(ts) {
  const rtf = new Intl.RelativeTimeFormat(lang(), { numeric: 'auto' });
  const days = Math.round((ts - Date.now()) / 86_400_000);
  return days === 0 ? rtf.format(Math.round((ts - Date.now()) / 3_600_000), 'hour') : rtf.format(days, 'day');
}

export function openFullSettings(hash = '') {
  chrome.tabs.create({ url: chrome.runtime.getURL(`src/options/options.html${hash ? `#${hash}` : ''}`) });
}

/**
 * opts: { settings, popup, refresh(sectionId), onReset() }
 * In the popup, steps that would close it (Windows Hello prompt) hand off to the full page.
 */
export function settingsUI(opts) {
  const ctx = { settings: opts.settings };
  const popup = !!opts.popup;

  const save = async (patch) => {
    ctx.settings = await updateSettings(patch);
    toast(t('saved'), { kind: 'ok', duration: 1400 });
  };

  const panel = (id, ic, title, hint, ...body) => (popup
    ? h('section', { class: 'pane', id }, hint && h('p', { class: 'muted small pane-hint' }, hint), ...body)
    : h('section', { class: 'panel', id },
      h('div', { class: 'panel-head' }, h('div', { class: 'panel-icon' }, solidIcon(ic, 22)), h('div', {}, h('h2', {}, title), hint && h('p', { class: 'muted' }, hint))),
      ...body));

  function appearance() {
    const s = ctx.settings;
    const choices = [['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]];
    const seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('theme') },
      choices.map(([value, label]) => h('button', {
        type: 'button', role: 'radio', class: s.theme === value ? 'on' : '', 'aria-checked': String(s.theme === value),
        onClick: async (e) => {
          seg.querySelectorAll('button').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); });
          e.currentTarget.classList.add('on');
          e.currentTarget.setAttribute('aria-checked', 'true');
          applyTheme(value);
          await save({ theme: value });
        },
      }, label)));
    return panel('appearance', 'palette', t('navAppearance'), null,
      settingRow(t('theme'), t('themeHint'), seg),
      settingRow(t('blurLabels'), t('blurLabelsHint'), toggle(s.blurLabels, (v) => save({ blurLabels: v }))),
      settingRow(t('showNext'), t('showNextHint'), toggle(s.showNext, (v) => save({ showNext: v }))));
  }

  async function security() {
    const s = ctx.settings;
    const lockOpts = [[1, t('oneMinute')], [5, t('minutes', 5)], [15, t('minutes', 15)], [30, t('minutes', 30)], [60, t('oneHour')], [0, t('onlyOnClose')]];
    const clipOpts = [[15, t('seconds', 15)], [30, t('seconds', 30)], [60, t('seconds', 60)], [0, t('never')]];

    const helloBox = h('div', { class: 'setting' });
    const paintHello = async () => {
      const on = await vault.hasPrf();
      const available = await helloAvailable();
      let control;
      if (on) {
        control = h('div', { class: 'row' }, h('span', { class: 'badge ok' }, icon('check', 14), t('helloOn')),
          h('button', { class: 'btn ghost small', type: 'button', onClick: async () => { await vault.disablePrf(); paintHello(); } }, t('helloDisable')));
      } else if (!available) {
        control = h('span', { class: 'muted small' }, t('helloUnavailable'));
      } else {
        control = h('button', { class: 'btn primary small', type: 'button', onClick: async (e) => {
          // The Windows Hello prompt would close the popup, so set it up from the full page.
          if (popup) return openFullSettings('security');
          e.currentTarget.disabled = true;
          try {
            await enableHello();
            toast(t('helloOn'), { kind: 'ok' });
          } catch (ex) {
            toast(ex?.name === 'NotAllowedError' ? t('helloCancelled') : errorText(ex), { kind: 'error', duration: 4000 });
          }
          paintHello();
        } }, icon('fingerprint', 16), t('helloEnable'));
      }
      helloBox.replaceChildren(h('div', { class: 'setting-text' }, h('div', { class: 'setting-title' }, t('helloTitle')), h('div', { class: 'muted small' }, t('helloHint'))), control);
    };
    await paintHello();

    const cur = passwordField(t('currentPw'));
    const next = passwordField(t('newPw'), 'new-password');
    const next2 = passwordField(t('setupConfirmPh'), 'new-password');
    const pwErr = h('p', { class: 'form-error' });
    const pwForm = h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      pwErr.textContent = '';
      if (next.input.value !== next2.input.value) return (pwErr.textContent = t('setupMismatch'));
      if (passwordScore(next.input.value) < 2 || next.input.value.length < 8) return (pwErr.textContent = t('err_weak_password'));
      try {
        await vault.changePassword(cur.input.value, next.input.value);
        pwForm.reset();
        toast(t('pwChanged'), { kind: 'ok' });
      } catch (ex) {
        pwErr.textContent = errorText(ex);
      }
    } }, h('div', { class: 'grid3' }, cur.el, next.el, next2.el), pwErr, h('div', {}, h('button', { class: 'btn ghost small', type: 'submit' }, t('changePw'))));

    return panel('security', 'shield', t('navSecurity'), t('lockoutInfo'),
      settingRow(t('autoLock'), t('autoLockHint'), select(lockOpts, s.autoLockMin, (v) => save({ autoLockMin: v }))),
      settingRow(t('clipClear'), t('clipClearHint'), select(clipOpts, s.clipboardClearSec, (v) => save({ clipboardClearSec: v }))),
      helloBox,
      h('div', { class: 'setting column' }, h('div', { class: 'setting-title' }, t('changePw')), pwForm));
  }

  function trash(data) {
    const list = data.trash.length
      ? h('ul', { class: 'acct-list' }, data.trash.map(({ entry, deletedAt }) => h('li', {}, h('div', { class: 'acct' },
        avatar(entry),
        h('div', { class: 'grow' }, h('div', { class: 'setting-title' }, entry.issuer || entry.account), h('div', { class: 'muted small' }, `${entry.account ? `${entry.account} · ` : ''}${t('deletedAgo', ago(deletedAt))}`)),
        h('button', { class: 'btn ghost small', type: 'button', title: t('restore'), onClick: async () => {
          await vault.updateData((d) => {
            const i = d.trash.findIndex((x) => x.entry.id === entry.id);
            if (i >= 0) d.entries.push(d.trash.splice(i, 1)[0].entry);
          });
          toast(t('restored', entry.issuer || entry.account), { kind: 'ok' });
          await opts.refresh('trash');
        } }, icon('restore', 15), popup ? null : t('restore')),
        h('button', { class: 'btn danger-ghost small', type: 'button', title: t('deleteForever'), onClick: async () => {
          const ok = await confirmDialog({ title: t('deleteForever'), body: t('deleteForeverBody', entry.issuer || entry.account), confirm: t('deleteForever'), danger: true });
          if (!ok) return;
          await vault.updateData((d) => { d.trash = d.trash.filter((x) => x.entry.id !== entry.id); });
          await opts.refresh('trash');
        } }, icon('trash', 15))))))
      : h('p', { class: 'muted small' }, t('trashEmpty'));
    const n = data.trash.length;
    const bulk = n > 1 && h('div', { class: 'row trash-bulk' },
      h('button', { class: 'btn ghost small', type: 'button', onClick: async () => {
        await vault.updateData((d) => {
          d.entries.push(...d.trash.map((x) => x.entry));
          d.trash = [];
        });
        toast(t('restoredN', n), { kind: 'ok' });
        await opts.refresh('trash');
      } }, icon('restore', 15), t('restoreAll')),
      h('button', { class: 'btn danger-ghost small', type: 'button', onClick: async () => {
        const ok = await confirmDialog({ title: t('emptyTrash'), body: t('emptyTrashBody', n), confirm: t('emptyTrash'), danger: true });
        if (!ok) return;
        await vault.updateData((d) => { d.trash = []; });
        await opts.refresh('trash');
      } }, icon('trash', 15), t('emptyTrash')));
    return panel('trash', 'trash', t('navTrash'), t('trashHint'), bulk, list);
  }

  function danger() {
    const row = settingRow(t('resetTitle'), t('resetHint'), h('button', { class: 'btn danger small', type: 'button', onClick: async () => {
      const ok = await confirmDialog({ title: t('resetTitle'), body: t('resetConfirmBody'), confirm: t('resetTitle'), danger: true, typeToConfirm: t('resetWord') });
      if (!ok) return;
      await vault.resetVault();
      await chrome.storage.local.remove('settings');
      opts.onReset();
    } }, t('resetTitle')));
    return h('section', { class: popup ? 'pane danger-panel' : 'panel danger-panel' }, row);
  }

  function about() {
    const version = chrome.runtime.getManifest?.().version || 'dev';
    const shortcut = h('kbd', {}, 'Alt+Shift+K');
    chrome.commands?.getAll?.().then((cmds) => {
      const c = cmds.find((x) => x.name === '_execute_action');
      if (c?.shortcut) shortcut.textContent = c.shortcut;
    });
    return panel('about', 'info', t('navAbout'), null,
      h('p', { class: 'about' }, t('aboutBody')),
      h('dl', { class: 'facts' },
        h('dt', {}, t('version')), h('dd', {}, version),
        h('dt', {}, t('shortcut')), h('dd', {}, shortcut, h('div', { class: 'muted small' }, t('shortcutHint')))),
      h('div', { class: 'row wrap' },
        h('a', { class: 'link', href: 'https://github.com/daengxmoonz/kode.in', target: '_blank', rel: 'noopener' }, t('sourceCode'), icon('external', 13)),
        h('a', { class: 'link', href: 'https://github.com/daengxmoonz/kode.in/blob/main/PRIVACY.md', target: '_blank', rel: 'noopener' }, t('privacyPolicy'), icon('external', 13))));
  }

  return {
    get settings() { return ctx.settings; },
    set settings(v) { ctx.settings = v; },
    panel, appearance, security, trash, danger, about,
  };
}
