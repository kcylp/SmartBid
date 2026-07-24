/// <reference types="vite/client" />

import type { CitichicBridge } from './shared/types';

declare global {
  interface Window {
    citichic?: CitichicBridge;
    smartbid?: CitichicBridge;
    citichicClient?: {
      appName: string;
      platform: string;
    };
  }
}

export {};
