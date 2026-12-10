import createDebugMessages from 'debug';
import { Pool } from 'pg';

import { BaseVectorDatabase, ExtractChunkData, InsertChunkData } from '@llm-tools/embedjs-interfaces';
import { truncateCenterString } from '@llm-tools/embedjs-utils';

/**
 * Vector database backed by Postgres with the pgvector extension.
 *
 * Works with any Postgres that has pgvector available, including the
 * managed Postgres that comes with a Floo app: pass that database's
 * connection string (or set it as DATABASE_URL).
 */
export class PostgresDb implements BaseVectorDatabase {
    private readonly debug = createDebugMessages('embedjs:vector:PostgresDb');
    private readonly tableName: string;
    private readonly pool: Pool;

    constructor({ connectionString, tableName }: { connectionString?: string; tableName?: string }) {
        const url = connectionString ?? process.env.DATABASE_URL;
        if (!url) {
            throw new Error(
                'PostgresDb requires a connectionString or a DATABASE_URL environment variable ' +
                    '(for example, the connection string of your Floo managed Postgres database).',
            );
        }

        const table = tableName ?? 'vectors';
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) {
            throw new Error(`Invalid tableName '${table}': use letters, digits and underscores only.`);
        }
        this.tableName = table;
        this.pool = new Pool({ connectionString: url });
    }

    async init({ dimensions }: { dimensions: number }) {
        if (!Number.isInteger(dimensions) || dimensions <= 0) {
            throw new Error(`Invalid dimensions '${dimensions}'.`);
        }

        await this.pool.query('CREATE EXTENSION IF NOT EXISTS vector;');
        await this.pool.query(`CREATE TABLE IF NOT EXISTS "${this.tableName}" (
            id              TEXT PRIMARY KEY,
            "pageContent"   TEXT UNIQUE,
            "uniqueLoaderId" TEXT NOT NULL,
            source          TEXT NOT NULL,
            vector          vector(${dimensions}),
            metadata        JSONB
        );`);
        this.debug(`Initialized table '${this.tableName}' with ${dimensions} dimensions`);
    }

    async insertChunks(chunks: InsertChunkData[]): Promise<number> {
        let inserted = 0;

        for (const chunk of chunks) {
            this.debug(
                `Inserting chunk - ${truncateCenterString(JSON.stringify(chunk.metadata), 300)}`,
            );
            const result = await this.pool.query(
                `INSERT INTO "${this.tableName}" (id, "pageContent", "uniqueLoaderId", source, vector, metadata)
                 VALUES ($1, $2, $3, $4, $5::vector, $6::jsonb)
                 ON CONFLICT DO NOTHING;`,
                [
                    chunk.metadata.id,
                    chunk.pageContent,
                    chunk.metadata.uniqueLoaderId,
                    chunk.metadata.source,
                    `[${chunk.vector.join(',')}]`,
                    JSON.stringify(chunk.metadata),
                ],
            );
            inserted += result.rowCount ?? 0;
        }

        return inserted;
    }

    async similaritySearch(query: number[], k: number): Promise<ExtractChunkData[]> {
        const results = await this.pool.query(
            `SELECT "pageContent", metadata,
                    1 - (vector <=> $1::vector) AS score
             FROM "${this.tableName}"
             ORDER BY vector <=> $1::vector ASC
             LIMIT $2;`,
            [`[${query.join(',')}]`, k],
        );

        return results.rows.map((result) => ({
            metadata: result.metadata,
            pageContent: result.pageContent,
            score: Number(result.score),
        }));
    }

    async getVectorCount(): Promise<number> {
        const results = await this.pool.query(`SELECT count(id) AS count FROM "${this.tableName}";`);
        return Number.parseInt(results.rows[0].count.toString());
    }

    async deleteKeys(uniqueLoaderId: string): Promise<boolean> {
        await this.pool.query(`DELETE FROM "${this.tableName}" WHERE "uniqueLoaderId" = $1;`, [uniqueLoaderId]);
        return true;
    }

    async reset(): Promise<void> {
        await this.pool.query(`DELETE FROM "${this.tableName}";`);
    }
}
