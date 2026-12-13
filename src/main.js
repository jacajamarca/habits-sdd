/**
 * Composition root: create the store, mount the renderer, delegate actions,
 * schedule the midnight refresh, import/export backups and react to
 * cross-tab storage events.
 */

import { STORE_ERROR, STORE_STATUS, createStore } from './data/store.js';
import { STORAGE_KEY } from './data/storage.js';
import {
  MAX_BACKUP_BYTES,
  createBackupEnvelope,
  importBackup,
  serializeBackup,
} from './domain/backup.js';
import { validateHabitName } from './domain/habits.js';
import { CALENDAR_STATUS, isHabitArchived } from './domain/streak.js';
import {
  confirmDelete,
  confirmImport,
  confirmReload,
  confirmResetData,
  promptHabitName,
} from './ui/dialogs.js';
import { downloadText } from './ui/download.js';
import { UI_MESSAGE } from './ui/messages.js';
import { createRenderer } from './ui/render.js';

const MAX_MEGABYTES = MAX_BACKUP_BYTES / (1024 * 1024);
const IMPORT_SIZE_MESSAGE = `El archivo supera el máximo de ${MAX_MEGABYTES} MB.`;
const IMPORT_READ_MESSAGE = 'No se pudo leer el archivo seleccionado.';
const GENERIC_ERROR_MESSAGE = 'No se pudo completar la acción.';

const root = document.querySelector('#app');
const feedback = document.querySelector('#feedback');
const importInput = document.querySelector('#import-file');
const store = createStore();

let showArchived = false;
let previousStatus = null;
let previousDirty = false;
let previousStorageError = null;

const renderer = createRenderer({
  root,
  onAction: (action, habitId) => {
    void handleAction(action, habitId);
  },
});

function showFeedback(message, tone = 'info') {
  if (feedback === null) return;

  feedback.textContent = message ?? '';
  feedback.className = 'feedback';
  if (tone === 'error') feedback.classList.add('feedback--error');
  if (tone === 'success') feedback.classList.add('feedback--success');
}

function clearFeedback() {
  showFeedback('');
}

function err(error) {
  if (error?.code === STORE_ERROR.CONFLICT) {
    showFeedback(UI_MESSAGE.CONFLICT, 'error');
    return;
  }
  if (error?.code === STORE_ERROR.CORRUPT) {
    showFeedback(UI_MESSAGE.CORRUPT, 'error');
    return;
  }
  if (error instanceof Error && typeof error.code === 'string' && error.message !== '') {
    showFeedback(error.message, 'error');
    return;
  }
  showFeedback(GENERIC_ERROR_MESSAGE, 'error');
}

function reportMutation(snapshot, successMessage) {
  if (snapshot.status === STORE_STATUS.CONFLICT) {
    showFeedback(UI_MESSAGE.CONFLICT, 'error');
    return;
  }
  if (snapshot.dirty) {
    showFeedback(
      `${successMessage} No se pudo guardar el cambio; quedará pendiente en esta sesión.`,
      'error',
    );
    return;
  }
  showFeedback(successMessage, 'success');
}

function currentView() {
  return { ...store.getSnapshot(), showArchived };
}

function renderView() {
  const snapshot = store.getSnapshot();

  if (snapshot.status !== previousStatus) {
    if (snapshot.status === STORE_STATUS.CONFLICT) showFeedback(UI_MESSAGE.CONFLICT, 'error');
    if (snapshot.status === STORE_STATUS.CORRUPT) showFeedback(UI_MESSAGE.CORRUPT, 'error');
    if (snapshot.status === STORE_STATUS.UNAVAILABLE) showFeedback(UI_MESSAGE.UNAVAILABLE, 'error');
    previousStatus = snapshot.status;
  }

  if (snapshot.storageError !== previousStorageError) {
    if (snapshot.storageError === 'quota') showFeedback(UI_MESSAGE.QUOTA, 'error');
    previousStorageError = snapshot.storageError;
  }

  if (snapshot.dirty !== previousDirty) {
    if (!snapshot.dirty && previousDirty && snapshot.status === STORE_STATUS.READY) {
      showFeedback('Cambios guardados.', 'success');
    }
    if (
      snapshot.dirty &&
      snapshot.storageError === null &&
      snapshot.status === STORE_STATUS.READY
    ) {
      showFeedback(UI_MESSAGE.DIRTY, 'error');
    }
    previousDirty = snapshot.dirty;
  }

  renderer.render(currentView());
}

function currentState() {
  const snapshot = store.getSnapshot();
  if (snapshot.state === null || snapshot.status === STORE_STATUS.CORRUPT) {
    showFeedback(UI_MESSAGE.CORRUPT, 'error');
    return null;
  }
  return snapshot.state;
}

function findHabit(habitId) {
  const state = store.getSnapshot().state;
  return state?.habits.find((habit) => habit.id === habitId) ?? null;
}

async function createHabit() {
  const state = currentState();
  if (state === null) return;

  const name = await promptHabitName({
    title: 'Nuevo hábito',
    submitLabel: 'Crear hábito',
    validate: (value) => validateHabitName(value, state.habits),
  });
  if (name === null) return;

  try {
    const snapshot = store.createHabit(name);
    if (snapshot.status === STORE_STATUS.CONFLICT) {
      reportMutation(snapshot, '');
      return;
    }
    const createdId = snapshot.state.habits[0]?.id;
    if (createdId !== undefined) renderer.focusNow(`toggle:${createdId}`);
    reportMutation(snapshot, `Hábito «${name}» creado.`);
  } catch (error) {
    err(error);
  }
}

async function renameHabit(habitId) {
  const state = currentState();
  if (state === null) return;

  const habit = state.habits.find((candidate) => candidate.id === habitId);
  if (habit === undefined) return;

  const name = await promptHabitName({
    title: 'Renombrar hábito',
    submitLabel: 'Guardar nombre',
    initialValue: habit.name,
    validate: (value) => validateHabitName(value, state.habits, { excludeHabitId: habitId }),
  });
  if (name === null) return;

  try {
    const snapshot = store.renameHabit(habitId, name);
    if (snapshot.status === STORE_STATUS.CONFLICT) {
      reportMutation(snapshot, '');
      return;
    }
    renderer.focusNow(`rename:${habitId}`);
    reportMutation(snapshot, 'Nombre actualizado.');
  } catch (error) {
    err(error);
  }
}

async function deleteHabit(habitId) {
  const habit = findHabit(habitId);
  if (habit === null) return;

  const confirmed = await confirmDelete({ habitName: habit.name });
  if (!confirmed) return;

  renderer.focusNext('create');
  try {
    const snapshot = store.deleteHabit(habitId);
    reportMutation(snapshot, `Hábito «${habit.name}» eliminado.`);
  } catch (error) {
    renderer.clearFocusNext();
    err(error);
  }
}

function archiveHabit(habitId) {
  const habit = findHabit(habitId);
  renderer.focusNext('toggle-archived');
  try {
    const snapshot = store.archiveHabit(habitId);
    reportMutation(
      snapshot,
      habit === null ? 'Hábito archivado.' : `Hábito «${habit.name}» archivado.`,
    );
  } catch (error) {
    renderer.clearFocusNext();
    err(error);
  }
}

function unarchiveHabit(habitId) {
  const habit = findHabit(habitId);
  renderer.focusNext(`toggle:${habitId}`);
  try {
    const snapshot = store.unarchiveHabit(habitId);
    reportMutation(
      snapshot,
      habit === null ? 'Hábito desarchivado.' : `Hábito «${habit.name}» desarchivado.`,
    );
  } catch (error) {
    renderer.clearFocusNext();
    err(error);
  }
}

function toggleToday(habitId) {
  try {
    const metrics = store.getHabitMetrics(habitId);
    const unmark = metrics.todayStatus === CALENDAR_STATUS.COMPLETED;
    const snapshot = unmark ? store.unmarkHabit(habitId) : store.markHabit(habitId);
    reportMutation(snapshot, unmark ? 'Marca de hoy eliminada.' : 'Día marcado como completado.');
  } catch (error) {
    err(error);
  }
}

function moveHabit(habitId, direction) {
  try {
    store.moveHabit(habitId, direction);
  } catch (error) {
    err(error);
  }
}

function exportState() {
  const snapshot = store.getSnapshot();
  if (snapshot.state === null || snapshot.status === STORE_STATUS.CORRUPT) {
    showFeedback(UI_MESSAGE.CORRUPT, 'error');
    return;
  }

  try {
    const envelope = createBackupEnvelope(snapshot.state);
    downloadText(serializeBackup(envelope), {
      filename: `habitos-${snapshot.today}.json`,
    });
    showFeedback('Backup exportado.', 'success');
  } catch (error) {
    err(error);
  }
}

function exportRawData() {
  const snapshot = store.getSnapshot();
  if (snapshot.rawBackup === null || snapshot.rawBackup === undefined) {
    showFeedback('No hay contenido crudo para exportar.', 'error');
    return;
  }

  try {
    downloadText(snapshot.rawBackup, {
      filename: `habitos-datos-crudos-${snapshot.today}.txt`,
      type: 'text/plain;charset=utf-8',
    });
    showFeedback('Contenido crudo exportado.', 'success');
  } catch (error) {
    err(error);
  }
}

function openImportPicker() {
  if (importInput === null) return;
  importInput.value = '';
  importInput.click();
}

async function handleImportFile() {
  if (importInput === null || importInput.files === null) return;

  const file = importInput.files[0];
  importInput.value = '';
  if (file === undefined) return;

  clearFeedback();

  if (file.size > MAX_BACKUP_BYTES) {
    showFeedback(IMPORT_SIZE_MESSAGE, 'error');
    return;
  }

  let text;
  try {
    text = await file.text();
  } catch {
    showFeedback(IMPORT_READ_MESSAGE, 'error');
    return;
  }

  let imported;
  try {
    imported = importBackup(text, { today: store.getSnapshot().today });
  } catch (error) {
    err(error);
    return;
  }

  const currentHabitCount = store.getSnapshot().state?.habits.length ?? 0;
  const confirmed = await confirmImport({
    habitCount: imported.habits.length,
    archivedCount: imported.habits.filter(isHabitArchived).length,
    completionCount: Object.values(imported.completions).reduce(
      (total, marks) => total + marks.length,
      0,
    ),
    currentHabitCount,
  });
  if (!confirmed) return;

  renderer.focusNext('create');
  try {
    const snapshot = store.importData(text);
    reportMutation(snapshot, 'Backup importado.');
  } catch (error) {
    renderer.clearFocusNext();
    err(error);
  }
}

function retrySave() {
  try {
    const snapshot = store.retrySave();

    if (snapshot.dirty) {
      const message =
        snapshot.storageError === 'quota'
          ? UI_MESSAGE.QUOTA
          : snapshot.status === STORE_STATUS.UNAVAILABLE
            ? UI_MESSAGE.UNAVAILABLE
            : UI_MESSAGE.DIRTY;
      showFeedback(message, 'error');
      renderer.focusNow('retry-save');
      return;
    }

    showFeedback('Cambios guardados.', 'success');
    renderer.focusNow('create');
  } catch (error) {
    err(error);
  }
}

async function reloadData() {
  const snapshot = store.getSnapshot();
  if (snapshot.dirty) {
    const confirmed = await confirmReload();
    if (!confirmed) return;
  }

  renderer.focusNext('create');
  try {
    const next = store.reload();
    if (next.status === STORE_STATUS.CORRUPT) {
      renderer.clearFocusNext();
      showFeedback(UI_MESSAGE.CORRUPT, 'error');
      return;
    }
    showFeedback('Datos recargados.', 'success');
    renderer.focusNow('create');
  } catch (error) {
    renderer.clearFocusNext();
    err(error);
  }
}

async function resetDataFlow() {
  const confirmed = await confirmResetData();
  if (!confirmed) return;

  renderer.focusNext('create');
  try {
    const snapshot = store.resetData();
    reportMutation(snapshot, 'Datos reiniciados.');
  } catch (error) {
    renderer.clearFocusNext();
    err(error);
  }
}

async function handleAction(action, habitId) {
  clearFeedback();

  switch (action) {
    case 'create':
      await createHabit();
      return;
    case 'rename':
      await renameHabit(habitId);
      return;
    case 'delete':
      await deleteHabit(habitId);
      return;
    case 'archive':
      archiveHabit(habitId);
      return;
    case 'unarchive':
      unarchiveHabit(habitId);
      return;
    case 'toggle-today':
      toggleToday(habitId);
      return;
    case 'move-up':
      moveHabit(habitId, 'up');
      return;
    case 'move-down':
      moveHabit(habitId, 'down');
      return;
    case 'toggle-archived':
      showArchived = !showArchived;
      renderView();
      return;
    case 'export':
      exportState();
      return;
    case 'export-raw':
      exportRawData();
      return;
    case 'import':
      openImportPicker();
      return;
    case 'retry-save':
      retrySave();
      return;
    case 'reload':
      await reloadData();
      return;
    case 'reset':
      await resetDataFlow();
      return;
    default:
      return;
  }
}

function millisecondsUntilNextDay(now = new Date()) {
  const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, nextDay.getTime() - now.getTime() + 1000);
}

let midnightTimer = null;

function scheduleMidnightRefresh() {
  if (midnightTimer !== null) window.clearTimeout(midnightTimer);
  midnightTimer = window.setTimeout(() => {
    store.refreshDay();
    scheduleMidnightRefresh();
  }, millisecondsUntilNextDay());
}

store.subscribe(renderView);
renderView();
scheduleMidnightRefresh();

if (importInput !== null) {
  importInput.addEventListener('change', () => {
    void handleImportFile();
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') store.refreshDay();
});

window.addEventListener('focus', () => {
  store.refreshDay();
});

window.addEventListener('storage', (event) => {
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  store.handleExternalChange();
});

window.addEventListener('beforeunload', (event) => {
  if (!store.getSnapshot().dirty) return;
  event.preventDefault();
  event.returnValue = '';
});
