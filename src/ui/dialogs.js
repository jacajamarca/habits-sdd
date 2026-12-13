/**
 * Native dialogs for name entry and destructive confirmation. They keep the
 * focus trapped by the browser, close with Escape and return focus to the
 * control that opened them (RF-06, RF-10, RF-26).
 */

import { createElement } from './dom.js';

let dialogCounter = 0;

function makeButton({ label, className = 'button', type = 'button' }) {
  return createElement('button', {
    className,
    text: label,
    attrs: { type },
  });
}

/**
 * Keep Tab and Shift+Tab cycling inside the dialog. Native `showModal()` makes
 * the rest of the page inert, but Chromium still sends focus to `body` after
 * the last control, so an explicit wrap keeps the trap complete (RF-26).
 *
 * @param {HTMLDialogElement} dialog Dialog to trap focus in.
 * @returns {void}
 */
function trapFocus(dialog) {
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;

    const items = [...dialog.querySelectorAll('button, input, select, textarea, [href]')].filter(
      (element) => !element.disabled && element.offsetParent !== null,
    );
    if (items.length === 0) return;

    const first = items[0];
    const last = items.at(-1);
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
      return;
    }

    if (active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  });
}

/**
 * Open a native modal dialog and restore focus to the control that opened it
 * when it closes (RF-26). The browser traps the focus inside `showModal()`
 * dialogs and closes them with Escape.
 *
 * @param {HTMLDialogElement} dialog Dialog to open.
 * @param {{ initialFocus?: HTMLElement | null }} options Initial focus target.
 * @returns {void}
 */
function openModal(dialog, { initialFocus = null } = {}) {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  trapFocus(dialog);

  dialog.addEventListener(
    'close',
    () => {
      dialog.remove();
      if (opener !== null && opener.isConnected) opener.focus();
    },
    { once: true },
  );

  document.body.append(dialog);
  dialog.showModal();
  initialFocus?.focus();
}

/**
 * Ask for a habit name with in-dialog validation.
 *
 * @param {{
 *   title: string,
 *   description?: string,
 *   submitLabel: string,
 *   initialValue?: string,
 *   validate: (value: string) => string | void,
 * }} options Dialog data. `validate` may throw; the message is shown without
 *   closing the dialog and may return the normalized value.
 * @returns {Promise<string | null>} Entered value, or `null` when cancelled.
 */
export function promptHabitName({
  title,
  description = 'Entre 1 y 60 caracteres. Se recortan los espacios y no puede repetirse otro hábito.',
  submitLabel,
  initialValue = '',
  validate,
}) {
  return new Promise((resolve) => {
    dialogCounter += 1;
    const suffix = String(dialogCounter);
    const titleId = `dialog-title-${suffix}`;
    const descriptionId = `dialog-description-${suffix}`;
    const inputId = `habit-name-${suffix}`;
    const errorId = `dialog-error-${suffix}`;

    const input = createElement('input', {
      className: 'input',
      attrs: {
        id: inputId,
        name: 'habit-name',
        type: 'text',
        autocomplete: 'off',
        required: true,
        'aria-describedby': `${descriptionId} ${errorId}`,
      },
    });
    input.value = initialValue;

    const error = createElement('p', {
      className: 'dialog__error notice notice--error',
      attrs: { id: errorId, role: 'alert', hidden: true },
    });

    const cancelButton = makeButton({
      label: 'Cancelar',
      className: 'button button--secondary',
    });
    const submitButton = makeButton({ label: submitLabel, type: 'submit' });

    const form = createElement('form', {
      className: 'dialog__form',
      attrs: { novalidate: true },
      children: [
        createElement('h2', {
          className: 'dialog__title',
          text: title,
          attrs: { id: titleId },
        }),
        createElement('p', {
          className: 'dialog__text',
          text: description,
          attrs: { id: descriptionId },
        }),
        createElement('label', {
          className: 'field',
          text: 'Nombre del hábito',
          attrs: { for: inputId },
        }),
        input,
        error,
        createElement('div', {
          className: 'dialog__actions',
          children: [cancelButton, submitButton],
        }),
      ],
    });

    const dialog = createElement('dialog', {
      className: 'dialog',
      attrs: { 'aria-labelledby': titleId, 'aria-describedby': descriptionId },
    });
    dialog.append(form);

    let result = null;

    dialog.addEventListener('close', () => {
      resolve(result);
    });

    function clearError() {
      error.hidden = true;
      error.textContent = '';
      input.removeAttribute('aria-invalid');
    }

    input.addEventListener('input', () => {
      if (!error.hidden) clearError();
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      let normalized;
      try {
        normalized = validate(input.value) ?? input.value;
      } catch (caught) {
        error.textContent = caught instanceof Error ? caught.message : 'El nombre no es válido.';
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }

      result = normalized;
      dialog.close();
    });

    cancelButton.addEventListener('click', () => {
      result = null;
      dialog.close();
    });

    openModal(dialog, { initialFocus: input });
    input.select();
  });
}

/**
 * Ask for explicit confirmation before deleting a habit.
 *
 * @param {{ habitName: string }} options Habit name to show.
 * @returns {Promise<boolean>} `true` only when the user confirms.
 */
export function confirmDelete({ habitName }) {
  return new Promise((resolve) => {
    const cancelButton = makeButton({
      label: 'Cancelar',
      className: 'button button--secondary',
    });
    const confirmButton = makeButton({
      label: 'Eliminar hábito',
      className: 'button button--danger',
    });

    const dialog = createElement('dialog', {
      className: 'dialog',
      children: [
        createElement('h2', { className: 'dialog__title', text: 'Eliminar hábito' }),
        createElement('p', {
          className: 'dialog__text',
          text: `¿Seguro que quieres eliminar «${habitName}»? Se borrará también todo su historial y no se puede deshacer.`,
        }),
        createElement('div', {
          className: 'dialog__actions',
          children: [cancelButton, confirmButton],
        }),
      ],
    });

    let result = false;

    dialog.addEventListener('close', () => {
      resolve(result);
    });

    cancelButton.addEventListener('click', () => {
      result = false;
      dialog.close();
    });

    confirmButton.addEventListener('click', () => {
      result = true;
      dialog.close();
    });

    openModal(dialog, { initialFocus: cancelButton });
  });
}

function formatCount(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Generic destructive confirmation.
 *
 * @param {{
 *   title: string,
 *   message: string,
 *   confirmLabel: string,
 *   cancelLabel?: string,
 *   danger?: boolean,
 * }} options Dialog data.
 * @returns {Promise<boolean>} `true` only when the user confirms.
 */
export function confirmAction({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = true,
}) {
  return new Promise((resolve) => {
    const cancelButton = makeButton({
      label: cancelLabel,
      className: 'button button--secondary',
    });
    const confirmButton = makeButton({
      label: confirmLabel,
      className: danger ? 'button button--danger' : 'button',
    });

    const dialog = createElement('dialog', {
      className: 'dialog',
      children: [
        createElement('h2', { className: 'dialog__title', text: title }),
        createElement('p', { className: 'dialog__text', text: message }),
        createElement('div', {
          className: 'dialog__actions',
          children: [cancelButton, confirmButton],
        }),
      ],
    });

    let result = false;

    dialog.addEventListener('close', () => {
      resolve(result);
    });

    cancelButton.addEventListener('click', () => {
      result = false;
      dialog.close();
    });

    confirmButton.addEventListener('click', () => {
      result = true;
      dialog.close();
    });

    openModal(dialog, { initialFocus: cancelButton });
  });
}

/**
 * Show what a valid backup will replace and ask for confirmation (RF-24).
 *
 * @param {{
 *   habitCount: number,
 *   archivedCount: number,
 *   completionCount: number,
 *   currentHabitCount: number,
 * }} options Import summary.
 * @returns {Promise<boolean>} `true` only when the user confirms.
 */
export function confirmImport({ habitCount, archivedCount, completionCount, currentHabitCount }) {
  return new Promise((resolve) => {
    const cancelButton = makeButton({
      label: 'Cancelar',
      className: 'button button--secondary',
    });
    const confirmButton = makeButton({
      label: 'Sustituir datos',
      className: 'button button--danger',
    });

    const archivedText =
      archivedCount === 0
        ? ''
        : archivedCount === 1
          ? ' (1 archivado)'
          : ` (${archivedCount} archivados)`;
    const currentText =
      currentHabitCount === 0
        ? 'No hay hábitos guardados actualmente.'
        : currentHabitCount === 1
          ? 'Se sustituirá 1 hábito actual.'
          : `Se sustituirán ${currentHabitCount} hábitos actuales.`;

    const dialog = createElement('dialog', {
      className: 'dialog',
      children: [
        createElement('h2', { className: 'dialog__title', text: 'Importar backup' }),
        createElement('p', {
          className: 'dialog__text',
          text: 'Revisa el contenido del archivo. Solo se sustituirán tus datos si confirmas.',
        }),
        createElement('ul', {
          className: 'dialog__summary',
          children: [
            createElement('li', {
              text: `Hábitos: ${formatCount(habitCount, 'hábito', 'hábitos')}${archivedText}`,
            }),
            createElement('li', {
              text: `Marcas: ${formatCount(completionCount, 'marca', 'marcas')}`,
            }),
            createElement('li', { text: currentText }),
          ],
        }),
        createElement('div', {
          className: 'dialog__actions',
          children: [cancelButton, confirmButton],
        }),
      ],
    });

    let result = false;

    dialog.addEventListener('close', () => {
      resolve(result);
    });

    cancelButton.addEventListener('click', () => {
      result = false;
      dialog.close();
    });

    confirmButton.addEventListener('click', () => {
      result = true;
      dialog.close();
    });

    openModal(dialog, { initialFocus: cancelButton });
  });
}

/**
 * Confirm the reset of unreadable stored data (RF-22).
 *
 * @returns {Promise<boolean>} `true` only when the user confirms.
 */
export function confirmResetData() {
  return confirmAction({
    title: 'Reiniciar datos',
    message:
      'Se borrarán los datos guardados que no se pueden leer y se empezará con una lista vacía. Exporta antes el contenido crudo si quieres conservarlo. Esta acción no se puede deshacer.',
    confirmLabel: 'Reiniciar datos',
  });
}

/**
 * Confirm discarding local unsaved changes to load the latest stored data.
 *
 * @returns {Promise<boolean>} `true` only when the user confirms.
 */
export function confirmReload() {
  return confirmAction({
    title: 'Recargar datos',
    message:
      'Se descartarán los cambios locales que no se han guardado y se cargará la versión más reciente del almacenamiento. Exporta antes tus cambios si quieres conservarlos.',
    confirmLabel: 'Recargar datos',
  });
}
