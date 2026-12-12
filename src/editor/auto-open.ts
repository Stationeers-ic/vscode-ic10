export class AutoOpenGuard {
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private visualUris = new Set<string>();

  constructor(private readonly timeoutMs = 2000) {}

  suppress(uri: string): void {
    this.clear(uri);
    this.timers.set(
      uri,
      setTimeout(() => this.timers.delete(uri), this.timeoutMs),
    );
  }

  consume(uri: string): boolean {
    if (!this.timers.has(uri)) return false;
    this.clear(uri);
    return true;
  }

  clear(uri: string): void {
    const timer = this.timers.get(uri);
    if (timer) clearTimeout(timer);
    this.timers.delete(uri);
  }

  markVisual(uri: string): void {
    this.visualUris.add(uri);
  }

  wasVisual(uri: string): boolean {
    return this.visualUris.has(uri);
  }
}

export const autoOpenGuard = new AutoOpenGuard();
