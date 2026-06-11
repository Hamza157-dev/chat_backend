/**
 * Convert snake_case keys to camelCase for a single row.
 * Use this so services get a consistent JS object shape (e.g. isBanned, createdAt)
 * without touching the DB column names.
 */
export function rowToCamel(row) {
    if (!row || typeof row !== 'object') return row;
    const out = {};
    for (const [key, value] of Object.entries(row)) {
        const camel = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
        out[camel] = value;
    }
    return out;
}

/** Map an array of rows to camelCase. */
export function rowsToCamel(rows) {
    return (rows || []).map(rowToCamel);
}
