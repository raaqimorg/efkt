/** An expected failure: the CLI prints its message after `efkt: ` and exits 1. */
export class EfktError extends Error {
  override readonly name = 'EfktError';
}
