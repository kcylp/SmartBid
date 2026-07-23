import type { ClientConfig } from '../types';

type ConfigUsagePayload = Record<string, unknown>;

export function trackAppOpen() {}

export function trackPageView(_page: string) {}

export function trackConfigUsage(_payload: ConfigUsagePayload = {}, _config?: ClientConfig | null) {}

export function trackResourceClick(_resourceKey: string) {}