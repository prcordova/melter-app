import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Cache da primeira página das telas de lista (stale-while-revalidate):
 * a tela mostra o último resultado na hora e atualiza em segundo plano.
 * Chaves devem incluir o id do usuário. Conteúdo privado (ex.: mensagens) usa `persist: false`.
 */
const STORAGE_PREFIX = 'melter_screen_cache_v1:';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const memory = new Map<string, unknown>();

export async function readScreenCache<T>(key: string): Promise<T | null> {
  if (memory.has(key)) return memory.get(key) as T;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: T };
    if (!parsed || Date.now() - parsed.savedAt > MAX_AGE_MS) return null;
    memory.set(key, parsed.data);
    return parsed.data;
  } catch {
    return null;
  }
}

export function peekScreenCache<T>(key: string): T | null {
  return memory.has(key) ? (memory.get(key) as T) : null;
}

export function writeScreenCache<T>(key: string, data: T, options?: { persist?: boolean }): void {
  memory.set(key, data);
  if (options?.persist === false) return;
  void AsyncStorage.setItem(
    STORAGE_PREFIX + key,
    JSON.stringify({ savedAt: Date.now(), data })
  ).catch(() => undefined);
}

export async function clearScreenCache(): Promise<void> {
  memory.clear();
  try {
    const keys = await AsyncStorage.getAllKeys();
    const ours = keys.filter((k) => k.startsWith(STORAGE_PREFIX));
    if (ours.length) await AsyncStorage.multiRemove(ours);
  } catch {
    /* ignore */
  }
}
