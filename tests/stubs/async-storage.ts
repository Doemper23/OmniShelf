const mem = new Map<string, string>();
export default {
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
  removeItem: async (k: string) => void mem.delete(k),
  getAllKeys: async () => [...mem.keys()],
  multiRemove: async (keys: string[]) => keys.forEach((k) => mem.delete(k)),
};
