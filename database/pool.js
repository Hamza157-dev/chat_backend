import pg from 'pg';

const pool = new pg.Pool({
    user: process.env.PGUSER || process.env.DB_USER || 'postgres',
    host: process.env.PGHOST || process.env.DB_HOST || 'localhost',
    database: process.env.PGDATABASE || process.env.DB_NAME || 'chat_app',
    password: process.env.PGPASSWORD || process.env.DB_PASSWORD,
    port: parseInt(process.env.PGPORT || process.env.DB_PORT || 5432),
    max: 20,
    idleTimeoutMillis: 30000,
});

export default pool;