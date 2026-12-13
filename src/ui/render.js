/**
 * Root render: full re-render from a snapshot with focus restoration by
 * stable key, plus event delegation for every action button (RF-08, RF-26).
 */

import { isHabitArchived } from '../domain/streak.js';
import { createHabitCard } from './habit-card.js';
import { createButton, createElement } from './dom.js';
import { UI_MESSAGE } from './messages.js';

function archiveDate(habit) {
  return (
    habit.archivePeriods.find((period) => period.to === null)?.from ??
    habit.archivePeriods.at(-1)?.from ??
    ''
  );
}

function createStatusNotice(view) {
  const conflict = view.status === 'conflict';
  const unavailable = view.status === 'unavailable';
  const quota = view.storageError === 'quota';
  const dirty = view.dirty === true;

  if (!conflict && !unavailable && !quota && !dirty) return null;

  const message = conflict
    ? UI_MESSAGE.CONFLICT
    : unavailable
      ? UI_MESSAGE.UNAVAILABLE
      : quota
        ? UI_MESSAGE.QUOTA
        : UI_MESSAGE.DIRTY;

  const actions = createElement('div', {
    className: 'status-notice__actions',
    attrs: { role: 'group', 'aria-label': 'Acciones de almacenamiento' },
  });

  if (conflict) {
    actions.append(
      createButton({
        label: 'Recargar datos',
        action: 'reload',
        focusKey: 'status-reload',
        className: 'button',
      }),
      createButton({
        label: 'Exportar mis cambios',
        action: 'export',
        focusKey: 'status-export',
        className: 'button button--secondary',
      }),
    );
  } else {
    if (dirty) {
      actions.append(
        createButton({
          label: 'Reintentar guardado',
          action: 'retry-save',
          focusKey: 'retry-save',
          className: 'button',
        }),
      );
    }

    actions.append(
      createButton({
        label: 'Exportar mis cambios',
        action: 'export',
        focusKey: 'status-export',
        className: 'button button--secondary',
      }),
    );
  }

  return createElement('div', {
    className: `notice status-notice${conflict ? ' notice--error' : ''}`,
    attrs: { role: 'group', 'aria-label': 'Aviso de almacenamiento' },
    children: [createElement('p', { className: 'status-notice__message', text: message }), actions],
  });
}

function createToolbar(view, archivedCount, canEdit) {
  const toolbar = createElement('div', {
    className: 'toolbar',
    attrs: { role: 'group', 'aria-label': 'Acciones sobre tus hábitos' },
  });

  const archivedButton = createButton({
    label:
      archivedCount === 0
        ? 'Sin archivados'
        : `${view.showArchived ? 'Ocultar archivados' : 'Ver archivados'} (${archivedCount})`,
    action: 'toggle-archived',
    focusKey: 'toggle-archived',
    disabled: archivedCount === 0,
    className: 'button button--ghost',
  });

  if (archivedCount > 0) {
    archivedButton.setAttribute('aria-expanded', String(view.showArchived));
    archivedButton.setAttribute('aria-controls', 'archived-section');
  }

  toolbar.append(
    createButton({
      label: 'Nuevo hábito',
      action: 'create',
      focusKey: 'create',
      disabled: !canEdit,
      className: 'button',
    }),
    createButton({
      label: 'Exportar',
      action: 'export',
      focusKey: 'export',
      className: 'button button--secondary',
    }),
    createButton({
      label: 'Importar',
      action: 'import',
      focusKey: 'import',
      disabled: !canEdit,
      className: 'button button--secondary',
    }),
    archivedButton,
  );

  return toolbar;
}

function createEmptyState(canEdit) {
  return createElement('div', {
    className: 'empty-state',
    children: [
      createElement('h3', {
        className: 'empty-state__title',
        text: 'Aún no hay hábitos activos',
      }),
      createElement('p', {
        className: 'empty-state__text',
        text: 'Crea tu primer hábito para empezar a registrar días y rachas.',
      }),
      createButton({
        label: 'Crear el primer hábito',
        action: 'create',
        focusKey: 'create-empty',
        disabled: !canEdit,
        className: 'button',
      }),
    ],
  });
}

function createArchivedSection(view, archived, canEdit) {
  const list = createElement('div', { className: 'habit-list' });

  archived.forEach((habit, index) => {
    list.append(
      createHabitCard({
        habit,
        completions: view.state.completions[habit.id] ?? [],
        today: view.today,
        index,
        archived: true,
        readOnly: !canEdit,
      }),
    );
  });

  const section = createElement('section', {
    className: 'archived-section',
    attrs: { id: 'archived-section', 'aria-labelledby': 'archived-title' },
    children: [
      createElement('h2', {
        className: 'app-section__title',
        text: 'Archivados',
        attrs: { id: 'archived-title' },
      }),
      createElement('p', {
        className: 'app-section__text',
        text: 'Conservan su historial y sus métricas quedan congeladas mientras están en archivo.',
      }),
      list,
    ],
  });
  section.hidden = !view.showArchived;

  return section;
}

function createRecoveryView(view) {
  const actions = createElement('div', {
    className: 'toolbar',
    attrs: { role: 'group', 'aria-label': 'Acciones de recuperación' },
  });

  if (view.rawBackup !== null && view.rawBackup !== undefined) {
    actions.append(
      createButton({
        label: 'Exportar datos crudos',
        action: 'export-raw',
        focusKey: 'export-raw',
        className: 'button button--secondary',
      }),
    );
  }

  actions.append(
    createButton({
      label: 'Importar backup',
      action: 'import',
      focusKey: 'import-recovery',
      className: 'button',
    }),
    createButton({
      label: 'Reiniciar datos',
      action: 'reset',
      focusKey: 'reset',
      className: 'button button--danger',
    }),
  );

  return createElement('section', {
    className: 'app-section',
    attrs: { 'aria-labelledby': 'recovery-title' },
    children: [
      createElement('h2', {
        className: 'app-section__title',
        text: 'No se pudieron leer los datos',
        attrs: { id: 'recovery-title' },
      }),
      createElement('p', {
        className: 'app-section__text',
        text: UI_MESSAGE.CORRUPT,
      }),
      createElement('p', {
        className: 'notice notice--error',
        text: 'No se ha modificado nada. Exporta el contenido crudo, importa un backup válido o reinicia los datos con confirmación.',
      }),
      actions,
    ],
  });
}

/**
 * Render the app view.
 *
 * @param {{
 *   state: object | null,
 *   status: string,
 *   today: string,
 *   dirty: boolean,
 *   storageError: string | null,
 *   rawBackup: string | null,
 *   showArchived: boolean,
 * }} view View model from the store plus local UI state.
 * @returns {HTMLElement} Wrapper to mount in the root.
 */
export function renderApp(view) {
  if (view.status === 'corrupt' || !view.state) return createRecoveryView(view);

  const canEdit = view.status !== 'conflict';
  const active = view.state.habits.filter((habit) => !isHabitArchived(habit));
  const archived = view.state.habits
    .filter(isHabitArchived)
    .sort((left, right) => archiveDate(right).localeCompare(archiveDate(left)));

  const activeList = createElement('div', { className: 'habit-list' });

  if (active.length === 0) {
    activeList.append(createEmptyState(canEdit));
  } else {
    active.forEach((habit, index) => {
      activeList.append(
        createHabitCard({
          habit,
          completions: view.state.completions[habit.id] ?? [],
          today: view.today,
          index,
          position: { first: index === 0, last: index === active.length - 1 },
          readOnly: !canEdit,
        }),
      );
    });
  }

  const section = createElement('section', {
    className: 'app-section',
    attrs: { 'aria-labelledby': 'habits-title' },
    children: [
      createElement('div', {
        className: 'habits-header',
        children: [
          createElement('div', {
            className: 'habits-header__text',
            children: [
              createElement('h2', {
                className: 'app-section__title',
                text: 'Tus hábitos',
                attrs: { id: 'habits-title' },
              }),
              createElement('p', {
                className: 'app-section__text',
                text: 'Marca lo que completes hoy; las rachas se calculan solas.',
              }),
            ],
          }),
          createToolbar(view, archived.length, canEdit),
        ],
      }),
      activeList,
    ],
  });

  if (archived.length > 0) section.append(createArchivedSection(view, archived, canEdit));

  const wrapper = createElement('div', { className: 'app-view' });
  const statusNotice = createStatusNotice(view);
  if (statusNotice !== null) wrapper.append(statusNotice);
  wrapper.append(section);

  return wrapper;
}

function focusElement(root, key) {
  if (!key) return;

  const candidates = [...root.querySelectorAll('[data-focus-key]')];
  let target = candidates.find((element) => element.dataset.focusKey === key);
  if (target?.disabled) {
    const fallback = target.dataset.focusFallback;
    target = fallback
      ? candidates.find((element) => element.dataset.focusKey === fallback)
      : undefined;
  }

  if (target && !target.disabled && target.closest('[hidden]') === null) target.focus();
}

/**
 * Create a renderer bound to a root container and a delegated action handler.
 *
 * @param {{
 *   root: HTMLElement,
 *   onAction: (action: string, habitId: string | undefined, trigger: HTMLElement) => void,
 * }} options Renderer dependencies.
 * @returns {{
 *   render: (view: object) => void,
 *   focusNext: (key: string) => void,
 *   clearFocusNext: () => void,
 *   focusNow: (key: string) => void,
 *   destroy: () => void,
 * }} Renderer API.
 */
export function createRenderer({ root, onAction }) {
  let focusNext = null;

  function handleClick(event) {
    const trigger =
      event.target instanceof HTMLElement ? event.target.closest('[data-action]') : null;
    if (!(trigger instanceof HTMLElement) || !root.contains(trigger)) return;
    onAction(trigger.dataset.action, trigger.dataset.habitId, trigger);
  }

  root.addEventListener('click', handleClick);

  function render(view) {
    const activeKey = focusNext ?? document.activeElement?.dataset?.focusKey ?? null;
    focusNext = null;

    root.replaceChildren(renderApp(view));
    focusElement(root, activeKey);
  }

  return {
    render,
    focusNext(key) {
      focusNext = key;
    },
    clearFocusNext() {
      focusNext = null;
    },
    focusNow(key) {
      focusElement(root, key);
    },
    destroy() {
      root.removeEventListener('click', handleClick);
    },
  };
}
