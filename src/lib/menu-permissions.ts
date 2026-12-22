import { MenuItem } from '@/config/types';

export const normalizePermissionKey = (key: string) =>
  key
    .toString()
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();

/** The permission keys a menu item is checked against, most specific first. */
export const permissionKeysToTry = (permissionKey: string): string[] => [
  permissionKey,
  normalizePermissionKey(permissionKey),
  permissionKey.toLowerCase(),
  permissionKey.replace(/_/g, ' '),
  normalizePermissionKey(permissionKey.replace(/_/g, ' ')),
];

export const getPermissionKey = (item: MenuItem): string | null => {
  if (item.permissionKey) return item.permissionKey;
  if (item.title) return item.title;
  if (item.path) {
    const pathSegments = item.path.split('/').filter(Boolean);
    if (pathSegments.length) return pathSegments.join('_');
  }
  return null;
};
