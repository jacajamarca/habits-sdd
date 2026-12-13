/**
 * User-facing messages shared by the composition root and the renderer so
 * storage and conflict notices stay consistent (RF-20, RF-21, RF-22, RF-26).
 */

export const UI_MESSAGE = Object.freeze({
  CONFLICT:
    'Otra pestaña ha cambiado los datos. La edición está bloqueada para no sobrescribir nada. Recarga para cargar la versión más reciente o exporta tus cambios.',
  CORRUPT:
    'Los datos guardados no se pueden leer o no son válidos. La edición está bloqueada para no sobrescribirlos.',
  UNAVAILABLE:
    'No se pueden guardar los cambios en este navegador. Puedes seguir usando la app, pero se perderán al cerrar.',
  QUOTA:
    'No se pudo guardar el último cambio: el almacenamiento está lleno. Los cambios siguen en memoria.',
  DIRTY: 'Hay cambios sin guardar en este navegador.',
});
