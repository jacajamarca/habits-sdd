/**
 * Small DOM helpers used by the render layer. They create elements and set
 * user text through textContent so imported or typed content is never parsed
 * as HTML.
 */

/**
 * Create an element with optional classes, text, attributes and children.
 *
 * @param {string} tagName HTML tag.
 * @param {{
 *   className?: string,
 *   text?: string,
 *   attrs?: Record<string, string | number | boolean | null | undefined>,
 *   dataset?: Record<string, string | number | null | undefined>,
 *   children?: Node[],
 * }} [options] Element options.
 * @returns {HTMLElement} Created element.
 */
export function createElement(tagName, options = {}) {
  const { className, text, attrs = {}, dataset = {}, children = [] } = options;
  const node = document.createElement(tagName);

  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;

  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }

  for (const [key, value] of Object.entries(dataset)) {
    if (value === undefined || value === null) continue;
    node.dataset[key] = String(value);
  }

  node.append(...children.filter(Boolean));
  return node;
}

/**
 * Create a button wired to the delegated action handler.
 *
 * @param {{
 *   label: string,
 *   action?: string,
 *   habitId?: string,
 *   focusKey?: string,
 *   focusFallback?: string,
 *   className?: string,
 *   ariaLabel?: string,
 *   pressed?: boolean,
 *   disabled?: boolean,
 * }} options Button options.
 * @returns {HTMLButtonElement} Created button.
 */
export function createButton({
  label,
  action,
  habitId,
  focusKey,
  focusFallback,
  className = 'button',
  ariaLabel,
  pressed,
  disabled = false,
}) {
  const button = createElement('button', {
    className,
    text: label,
    attrs: { type: 'button' },
  });

  if (action !== undefined) button.dataset.action = action;
  if (habitId !== undefined) button.dataset.habitId = habitId;
  if (focusKey !== undefined) button.dataset.focusKey = focusKey;
  if (focusFallback !== undefined) button.dataset.focusFallback = focusFallback;
  if (ariaLabel !== undefined) button.setAttribute('aria-label', ariaLabel);
  if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
  button.disabled = disabled;

  return button;
}
