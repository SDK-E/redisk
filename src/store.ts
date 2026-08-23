export interface Entry {
  value: string;
  expiresAt: number | null;
}

export class RedisStore {
  private map = new Map<string, Entry>();

  isExpired(entry: Entry): boolean {
    return entry.expiresAt !== null && entry.expiresAt <= Date.now();
  }

  get(key: string): Entry | undefined {
    const entry = this.map.get(key);
    if (entry && this.isExpired(entry)) {
      this.map.delete(key);
      return undefined;
    }
    return entry;
  }

  set(key: string, value: string, expiresAt: number | null = null): void {
    this.map.set(key, { value, expiresAt });
  }

  delete(key: string): boolean {
    return this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  keys(): string[] {
    return [...this.map.keys()].filter((key) => this.get(key) !== undefined);
  }
}
