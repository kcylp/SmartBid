import { lazy } from 'react';

export function createRetryableLazyRoute(importer) {
  let currentAttempt = -1;
  let currentComponent = null;

  return {
    getComponent(attempt) {
      if (!Number.isInteger(attempt) || attempt < 0) {
        throw new TypeError('Lazy route attempt must be a non-negative integer');
      }
      if (!currentComponent || currentAttempt !== attempt) {
        currentAttempt = attempt;
        currentComponent = lazy(importer);
      }
      return currentComponent;
    },
  };
}
