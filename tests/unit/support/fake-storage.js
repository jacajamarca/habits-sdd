const STORAGE_KEY = 'habits-sdd:v1';

/**
 * In-memory Storage-like object with controllable failures per method.
 *
 * @returns {object} Fake storage plus test helpers.
 */
export function createFakeStorage() {
  const data = new Map();
  let nextReadFailure = null;
  let nextWriteFailure = null;
  let nextRemoveFailure = null;

  return {
    data,

    getItem(key) {
      if (nextReadFailure !== null) {
        const failure = nextReadFailure;
        nextReadFailure = null;
        throw failure;
      }
      return data.has(key) ? data.get(key) : null;
    },

    setItem(key, value) {
      if (nextWriteFailure !== null) {
        const failure = nextWriteFailure;
        nextWriteFailure = null;
        throw failure;
      }
      data.set(key, String(value));
    },

    removeItem(key) {
      if (nextRemoveFailure !== null) {
        const failure = nextRemoveFailure;
        nextRemoveFailure = null;
        throw failure;
      }
      data.delete(key);
    },

    failNextRead(error) {
      nextReadFailure = error;
    },

    failNextWrite(error) {
      nextWriteFailure = error;
    },

    failNextRemove(error) {
      nextRemoveFailure = error;
    },

    readState() {
      const raw = data.get(STORAGE_KEY);
      return raw === undefined ? null : JSON.parse(raw);
    },
  };
}

/**
 * Storage-like object where every operation throws, as in blocked contexts.
 *
 * @returns {object} Blocked storage.
 */
export function createBlockedStorage() {
  const blocked = () => {
    throw new Error('blocked');
  };

  return { getItem: blocked, setItem: blocked, removeItem: blocked };
}

/**
 * Error shaped like the browser quota error.
 *
 * @returns {Error} Quota error.
 */
export function quotaError() {
  const error = new Error('quota exceeded');
  error.name = 'QuotaExceededError';
  return error;
}
