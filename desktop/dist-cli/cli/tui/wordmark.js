"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectFoxbackWordmark = selectFoxbackWordmark;
const zlib_1 = require("zlib");
const ENCODED_WORDMARKS = [
    {
        cols: 61,
        rows: 6,
        quadWidth: 122,
        quadHeight: 12,
        zlibBase64: 'eNrlk8EOgDAIQ/v/P11jTBTYAxM9eJDLtEBhHUhPzLu9THG0P1X+Tu1OhIik6OPEuEgYgRNPHFe8iwkKdmGxu5U6Hha716uqa6WE' +
            'JWdxBJkosf0hGeu38ZISNy9qbKjstrLrQ1JlNRwg40o+Dx0jU4O83yY9YcLuoTrSuJnTg/BW5UTRZIImG0P/cqo='
    },
    {
        cols: 51,
        rows: 5,
        quadWidth: 102,
        quadHeight: 10,
        zlibBase64: 'eNq9ktsOgDAIQ/n/n67GaKCFumiivCwb5XJgEQ8Mu72SIu3rKr+wREeTFs7zOLoiU+S1REBYoPPjEPJfD6WZ6uPs6gET9qLDnF3D' +
            's54HQXhGgN6+HX34KvcsvLaZBW37417C78VeNXL5x2L+Y1Xe0RVzA95XulQ='
    },
    {
        cols: 43,
        rows: 4,
        quadWidth: 86,
        quadHeight: 8,
        zlibBase64: 'eNq1UkkKADEI6/8/nUKxYxY6PdWLaEIMQaBq/NUNdw5eqSqyx2+NzSIqwlh6ddtooKaEYEhfji3kDiVD5DDoptTrRZX6Wp9UPVfj' +
            'cVjtVaW7RQLxD3zOcs2/0VxLdgKTEyXp'
    },
    {
        cols: 31,
        rows: 3,
        quadWidth: 62,
        quadHeight: 6,
        zlibBase64: 'eNqNjwEKACAIA/3/pxeY2ioXCWqcrhbgYV0ITAPIlaca9yFMeJ1JCIvkcONGNfqB8qn6LIFGHddyGln5cw7lfADN3qdZ'
    },
];
const decodedWordmarkCache = new Map();
/**
 * Picks the best-proportioned crisp "Foxback" wordmark that fits inside
 * `maxCols` x `maxRows` terminal cells.
 */
function selectFoxbackWordmark(maxCols, maxRows) {
    for (let i = 0; i < ENCODED_WORDMARKS.length; i++) {
        const entry = ENCODED_WORDMARKS[i];
        if (entry.cols <= maxCols && entry.rows <= maxRows) {
            let cached = decodedWordmarkCache.get(i);
            if (!cached) {
                const buf = (0, zlib_1.inflateSync)(Buffer.from(entry.zlibBase64, 'base64'));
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
