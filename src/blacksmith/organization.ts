import { LocalStorage } from "@raycast/api";

const STORAGE_KEY = "blacksmith.selectedOrganization";

/**
 * The selected organization persists across sessions and is explicitly passed
 * as `--org` on every CLI request, rather than relying on ambient
 * BLACKSMITH_ORG configuration.
 */
export async function getSelectedOrganization(): Promise<string | undefined> {
  const value = await LocalStorage.getItem<string>(STORAGE_KEY);
  return value || undefined;
}

export async function setSelectedOrganization(slug: string): Promise<void> {
  await LocalStorage.setItem(STORAGE_KEY, slug);
}

export async function clearSelectedOrganization(): Promise<void> {
  await LocalStorage.removeItem(STORAGE_KEY);
}
