export type ScriptScope = 'machine' | 'building';

export interface VaultScript {
  id: string;
  name: string;
  source: string;
  scope: ScriptScope;
  updatedAt: number;
  description?: string;
  pinned?: boolean;
  isTemplate?: boolean;
}

const VAULT_KEY = 'reboot-script-vault-v1';

const memoryFallback: VaultScript[] = [];

function readStorage(): VaultScript[] {
  if (typeof window === 'undefined') return [...memoryFallback];
  try {
    const raw = window.localStorage.getItem(VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VaultScript[]) : [];
  } catch {
    return [];
  }
}

function writeStorage(list: VaultScript[]): void {
  if (typeof window === 'undefined') {
    memoryFallback.length = 0;
    memoryFallback.push(...list);
    return;
  }
  try {
    window.localStorage.setItem(VAULT_KEY, JSON.stringify(list));
  } catch {
    // localStorage may be unavailable in private browsing or tests
  }
}

export function loadVault(): VaultScript[] {
  return readStorage().sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt,
  );
}

export function saveToVault(input: Omit<VaultScript, 'id' | 'updatedAt'> & { id?: string }): VaultScript {
  const list = readStorage();
  const now = Date.now();
  const existingIdx = input.id
    ? list.findIndex((s) => s.id === input.id)
    : list.findIndex((s) => s.name === input.name && s.scope === input.scope && !s.isTemplate);

  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    const updated: VaultScript = {
      ...prev,
      ...input,
      id: prev.id,
      updatedAt: now,
    };
    list[existingIdx] = updated;
    writeStorage(list);
    return updated;
  }

  const created: VaultScript = {
    id: input.id ?? `vs-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim() || 'Untitled script',
    source: input.source,
    scope: input.scope,
    updatedAt: now,
    description: input.description,
    pinned: input.pinned ?? false,
    isTemplate: input.isTemplate ?? false,
  };
  list.unshift(created);
  writeStorage(list);
  return created;
}

const debounceTimers = new Map<string, number>();

export function scheduleVaultAutoSave(
  key: string,
  input: Omit<VaultScript, 'updatedAt'>,
  onSaved?: (saved: VaultScript) => void,
  delayMs = 500,
): void {
  if (typeof window === 'undefined') return;
  const prevTimer = debounceTimers.get(key);
  if (prevTimer !== undefined) window.clearTimeout(prevTimer);
  const timer = window.setTimeout(() => {
    debounceTimers.delete(key);
    const saved = saveToVault(input);
    onSaved?.(saved);
  }, delayMs);
  debounceTimers.set(key, timer);
}

export function renameVaultScript(id: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const list = readStorage().map((s) => (s.id === id ? { ...s, name: trimmed, updatedAt: Date.now() } : s));
  writeStorage(list);
}

export function duplicateVaultScript(id: string): VaultScript | null {
  const list = readStorage();
  const src = list.find((s) => s.id === id);
  if (!src) return null;
  const copy: VaultScript = {
    ...src,
    id: `vs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${src.name} (copy)`,
    pinned: false,
    isTemplate: false,
    updatedAt: Date.now(),
  };
  list.unshift(copy);
  writeStorage(list);
  return copy;
}

export function deleteVaultScript(id: string): void {
  writeStorage(readStorage().filter((s) => s.id !== id));
}

export function togglePinVaultScript(id: string): void {
  const list = readStorage().map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
  writeStorage(list);
}

export function isSavedInVault(name: string, source: string, scope: ScriptScope): boolean {
  const list = readStorage();
  return list.some((s) => s.name === name && s.scope === scope && s.source === source);
}
