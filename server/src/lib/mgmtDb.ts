import axios from 'axios';

const SUPABASE_PROJECT_ID = process.env.SUPABASE_PROJECT_ID || 'pqcubmuzrlvwjurqvdmc';
const SUPABASE_MANAGEMENT_TOKEN = process.env.SUPABASE_MANAGEMENT_TOKEN || 'sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748';

/**
 * Run a raw SQL query via the Supabase Management API.
 * This bypasses the PostgREST endpoint (which may be blocked by ISP/firewall)
 * and goes through api.supabase.com which is always accessible.
 */
export async function runSql(query: string): Promise<any[]> {
    const body: any = { query };
    try {
        const response = await axios.post(
            `https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_ID}/database/query`,
            body,
            {
                headers: {
                    Authorization: `Bearer ${SUPABASE_MANAGEMENT_TOKEN}`,
                    'Content-Type': 'application/json',
                },
                timeout: 15000,
            }
        );
        return response.data;
    } catch (err: any) {
        // Log detailed error info from the API response for easier debugging
        if (err.response) {
            console.error('[mgmtDb] SQL error:', err.response.status, JSON.stringify(err.response.data));
            console.error('[mgmtDb] Query was:', query.substring(0, 300));
        }
        throw err;
    }
}

/**
 * Escape a string safely for use in SQL. Replaces single quotes with two single quotes.
 */
export function sqlStr(val: string | null | undefined): string {
    if (val === null || val === undefined) return 'NULL';
    return `'${String(val).replace(/'/g, "''")}'`;
}

/**
 * Serialize a value for SQL (handles strings, numbers, booleans, arrays/objects as JSON, nulls)
 */
export function sqlVal(val: any): string {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (typeof val === 'string') return sqlStr(val);
    // Arrays and objects → JSONB
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
}
