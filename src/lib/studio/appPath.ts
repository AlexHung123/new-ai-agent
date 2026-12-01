/** Public pathname prefix from next.config.mjs `basePath`. Browser fetch() does not add it. */
export const APP_BASE_PATH = '/itms/ai';

export function appApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized.startsWith(`${APP_BASE_PATH}/`) || normalized === APP_BASE_PATH) {
    return normalized;
  }
  return `${APP_BASE_PATH}${normalized}`;
}
