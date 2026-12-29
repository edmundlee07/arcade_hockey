/** Settings that survive between visits. */
export function load(key: string): string | null {
  try {
    return localStorage.getItem(`arcade-hockey-${key}`);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(`arcade-hockey-${key}`, value);
  } catch {
    // Private browsing: the setting just won't be remembered.
  }
}
