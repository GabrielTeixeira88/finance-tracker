import { randomUUIDv7 } from 'node:crypto';

/** The 62 random bits at the end of a UUIDv7, after the version and variant bits. */
const RANDOM_TAIL = (1n << 62n) - 1n;

const toBigInt = (id: string) => BigInt(`0x${id.replaceAll('-', '')}`);

function toUuid(value: bigint): string {
  const hex = value.toString(16).padStart(32, '0');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/**
 * Makes UUIDv7 ids that always sort after the previous one, as text and in SQLite.
 *
 * A UUIDv7 starts with the time in milliseconds, but Node's `randomUUIDv7` fills the rest at
 * random, so two ids made in the same millisecond can sort either way. When a new id would
 * not sort last, this continues from the previous id plus one instead (RFC 9562, section 6.2).
 * Lists then keep the order rows were created in, such as the lines of an imported statement.
 */
export function idGenerator(random: () => string = randomUUIDv7): () => string {
  let last = '';
  return () => {
    const id = random();
    if (id > last) {
      last = id;
      return id;
    }
    const previous = toBigInt(last);
    // Only possible if the random part was within a few ids of its maximum: about 1 in 2^60.
    if ((previous & RANDOM_TAIL) === RANDOM_TAIL) {
      throw new Error('Ran out of ids for this millisecond');
    }
    last = toUuid(previous + 1n);
    return last;
  };
}

/** The server's ids. One generator per process keeps them in order. */
export const newId = idGenerator();
