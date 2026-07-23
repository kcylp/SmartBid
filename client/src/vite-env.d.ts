/// <reference types="vite/client" />

import type { CitichicBridge } from './shared/types';

declare global {
  interface Window {
    citichic?: CitichicBridge;
    citichicClient?: {
      appName: string;
      platform: string;
    };
  }
}

export {};
