const MANAGED_BRAND_PROTOCOL_PREFIX = 'citichic-asset://branding/';

export function toBrandLogoUrl(logoPath: string): string {
  const value = String(logoPath || '').trim();
  if (!value) return '';

  if (value.startsWith(MANAGED_BRAND_PROTOCOL_PREFIX)) return value;

  const normalized = value.replace(/\\/g, '/');
  const marker = '/branding/';
  const markerIndex = normalized.toLowerCase().lastIndexOf(marker);
  if (markerIndex < 0) return '';

  const relativePath = normalized.slice(markerIndex + marker.length);
  const segments = relativePath.split('/').filter(Boolean);
  if (!segments.length || segments.some((segment) => segment === '.' || segment === '..')) return '';

  return `${MANAGED_BRAND_PROTOCOL_PREFIX}${segments.map(encodeURIComponent).join('/')}`;
}

export function getBrandInitials(shortName: string): string {
  const compact = String(shortName || '').trim().replace(/\s+/g, '');
  return (compact || 'SB').slice(0, 2).toUpperCase();
}
