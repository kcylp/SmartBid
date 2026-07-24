import type { ComponentType, LazyExoticComponent } from 'react';

export interface RetryableLazyRoute<Props> {
  getComponent(attempt: number): LazyExoticComponent<ComponentType<Props>>;
}

export function createRetryableLazyRoute<Props>(
  importer: () => Promise<{ default: ComponentType<Props> }>,
): RetryableLazyRoute<Props>;
