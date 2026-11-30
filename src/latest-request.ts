/** Only the most recent request may update its view; obsolete errors are discarded too. */
export function latestRequest() {
  let revision = 0;
  return {
    invalidate() { revision += 1; },
    async run<T>(work: () => Promise<T>, commit: (value: T) => void, fail: (error: unknown) => void) {
      const ticket = ++revision;
      try {
        const value = await work();
        if (ticket === revision) commit(value);
      } catch (error) {
        if (ticket === revision) fail(error);
      }
    },
  };
}
