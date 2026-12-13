/**
 * Local file download helper. It only uses Blob URLs, so no network request is
 * made when exporting a backup (RF-23, RF-25).
 */

/**
 * Trigger the download of a text file.
 *
 * @param {string} text File contents.
 * @param {{ filename: string, type?: string }} options Download data.
 * @returns {void}
 */
export function downloadText(text, { filename, type = 'application/json' }) {
  const blob = new window.Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
