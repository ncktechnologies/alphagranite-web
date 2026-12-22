import { describe, expect, it } from 'vitest';
import { MENU_SIDEBAR } from '@/config/menu.config';
import { MenuItem } from '@/config/types';
import { getPermissionKey, normalizePermissionKey, permissionKeysToTry } from './menu-permissions';

const findByPath = (items: MenuItem[], path: string): MenuItem | undefined => {
  for (const item of items) {
    if (item.path === path) return item;
    const child = item.children ? findByPath(item.children, path) : undefined;
    if (child) return child;
  }
  return undefined;
};

// The login response lists each permission by its action menu's name and code;
// the user slice stores both, raw and normalised.
const storedKeys = (menuName: string, menuCode: string) =>
  new Set([menuName, menuCode, normalizePermissionKey(menuName), normalizePermissionKey(menuCode)]);

describe('menu permission keys', () => {
  it('checks the Accounts menu item against the "accounts" permission the API issues (P2-10)', () => {
    const item = findByPath(MENU_SIDEBAR, '/accounts');
    expect(item).toBeDefined();
    const key = getPermissionKey(item!);
    expect(key).not.toBeNull();
    const granted = storedKeys('Accounts', 'accounts');
    expect(permissionKeysToTry(key!).some((k) => granted.has(k))).toBe(true);
  });

  it('falls back to the title, then the path, when no permission key is set', () => {
    expect(getPermissionKey({ title: 'Shop Planning', path: '/shop' } as MenuItem)).toBe('Shop Planning');
    expect(getPermissionKey({ path: '/job/draft' } as MenuItem)).toBe('job_draft');
  });

  it('tries the normalised forms of a key', () => {
    expect(permissionKeysToTry('SlabSmith Request')).toContain('slabsmith_request');
  });
});
