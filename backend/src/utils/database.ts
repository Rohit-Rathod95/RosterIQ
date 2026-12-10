import pool from "../config/db.js";

import type {
    PoolClient,
    QueryResult,
    QueryResultRow
} from "pg";

export async function query<
    T extends QueryResultRow = QueryResultRow
>(
    text: string,
    params: unknown[] = []
): Promise<QueryResult<T>> {
    return pool.query<T>(text, params);
}

export async function transaction<T>(
    callback: (client: PoolClient) => Promise<T>
): Promise<T> {

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const result = await callback(client);

        await client.query("COMMIT");

        return result;

    } catch (error) {

        await client.query("ROLLBACK");

        throw error;

    } finally {

        client.release();

    }
}  


export async function publishRoster(rosterId: string | number): Promise<void> {
    await transaction(async (client) => {
        await client.query(
            `UPDATE rosteriq.rosters
             SET status = 'PUBLISHED',
                 published_at = NOW()
             WHERE id = $1`,
            [rosterId]
        );

        await client.query(
            `INSERT INTO rosteriq.notification_events
             (roster_id, event_type, idempotency_key)
             VALUES ($1, $2, $3)`,
            [rosterId, "roster.published", `roster-published-${rosterId}`]
        );
    });
}