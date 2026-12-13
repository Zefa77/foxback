import { inflateSync } from 'zlib';

/**
 * Crisp, compact 2x2 quadrant-block "Foxback" wordmark masks.
 * Each glyph is rendered with razor-sharp 1-bit edges (no blur, no color shimmer)
 * so the wordmark sits clearly and proportionately beneath the Foxback mascot.
 */
export interface QuadWordmark {
  readonly cols: number;
  readonly rows: number;
  readonly quadWidth: number;
  readonly quadHeight: number;
  readonly mask: Uint8Array;
}

interface EncodedWordmark {
  readonly cols: number;
  readonly rows: number;
  readonly quadWidth: number;
  readonly quadHeight: number;
  readonly zlibBase64: string;
}

const ENCODED_WORDMARKS: readonly EncodedWordmark[] = [
  {
    cols: 61,
    rows: 6,
    quadWidth: 122,
    quadHeight: 12,
    zlibBase64:
    'eNrlk8EOgDAIQ/v/P11jTBTYAxM9eJDLtEBhHUhPzLu9THG0P1X+Tu1OhIik6OPEuEgYgRNPHFe8iwkKdmGxu5U6Hha716uqa6WE' +
    'JWdxBJkosf0hGeu38ZISNy9qbKjstrLrQ1JlNRwg40o+Dx0jU4O83yY9YcLuoTrSuJnTg/BW5UTRZIImG0P/cqo='
  },
  {
    cols: 51,
    rows: 5,
    quadWidth: 102,
    quadHeight: 10,
    zlibBase64:
    'eNq9ktsOgDAIQ/n/n67GaKCFumiivCwb5XJgEQ8Mu72SIu3rKr+wREeTFs7zOLoiU+S1REBYoPPjEPJfD6WZ6uPs6gET9qLDnF3D' +
    's54HQXhGgN6+HX34KvcsvLaZBW37417C78VeNXL5x2L+Y1Xe0RVzA95XulQ='
  },
  {
    cols: 43,
    rows: 4,
    quadWidth: 86,
    quadHeight: 8,
    zlibBase64:
    'eNq1UkkKADEI6/8/nUKxYxY6PdWLaEIMQaBq/NUNdw5eqSqyx2+NzSIqwlh6ddtooKaEYEhfji3kDiVD5DDoptTrRZX6Wp9UPVfj' +
    'cVjtVaW7RQLxD3zOcs2/0VxLdgKTEyXp'
  },
  {
    cols: 31,
    rows: 3,
    quadWidth: 62,
    quadHeight: 6,
    zlibBase64:
    'eNqNjwEKACAIA/3/pxeY2ioXCWqcrhbgYV0ITAPIlaca9yFMeJ1JCIvkcONGNfqB8qn6LIFGHddyGln5cw7lfADN3qdZ'
  },
];

const decodedWordmarkCache = new Map<number, QuadWordmark>();

/**
 * Picks the best-proportioned crisp "Foxback" wordmark that fits inside
 * `maxCols` x `maxRows` terminal cells.
 */
export function selectFoxbackWordmark(maxCols: number, maxRows: number): QuadWordmark | null {
  for (let i = 0; i < ENCODED_WORDMARKS.length; i++) {
    const entry = ENCODED_WORDMARKS[i];
    if (entry.cols <= maxCols && entry.rows <= maxRows) {
      let cached = decodedWordmarkCache.get(i);
      if (!cached) {
        const buf = inflateSync(Buffer.from(entry.zlibBase64, 'base64'));
        cached = {
          cols: entry.cols,
          rows: entry.rows,
          quadWidth: entry.quadWidth,
          quadHeight: entry.quadHeight,
          mask: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
        };
        decodedWordmarkCache.set(i, cached);
      }
      return cached;
    }
  }
  return null;
}
