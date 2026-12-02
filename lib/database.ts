import postgres, { type Sql } from 'postgres';
import { DatabaseConflictError } from './database-conflict.ts';

export type DatabaseRunResult = { meta: { changes: number } };

export interface DatabaseStatement {
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<DatabaseRunResult>;
}

export interface AppDatabase {
  prepare(query: string): {
    bind(...args: unknown[]): DatabaseStatement;
  };
  batch(
    statements: DatabaseStatement[],
    expectedChanges?: readonly number[],
  ): Promise<DatabaseRunResult[]>;
}

type Executor = Pick<Sql, 'unsafe'>;

function postgresPlaceholders(query: string) {
  let index = 0;
  return query.replace(/\?/g, () => `$${++index}`);
}

class PostgresStatement implements DatabaseStatement {
  constructor(
    private readonly database: PostgresDatabase,
    private readonly query: string,
    private readonly args: unknown[],
  ) {}

  private async rows(executor: Executor = this.database.client) {
    return executor.unsafe(
      postgresPlaceholders(this.query),
      this.args as any[],
    );
  }

  async first<T = Record<string, unknown>>() {
    const rows = await this.rows();
    return (rows[0] as T | undefined) ?? null;
  }

  async all<T = Record<string, unknown>>() {
    const rows = await this.rows();
    return { results: [...rows] as T[] };
  }

  async run() {
    return this.runWith(this.database.client);
  }

  async runWith(executor: Executor): Promise<DatabaseRunResult> {
    const rows = await this.rows(executor);
    return { meta: { changes: Number(rows.count ?? rows.length) } };
  }

  belongsTo(database: PostgresDatabase) {
    return this.database === database;
  }
}

export class PostgresDatabase implements AppDatabase {
  readonly client: Sql;

  constructor(connectionString: string) {
    this.client = postgres(connectionString, {
      prepare: false,
      max: 2,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: 'require',
    });
  }

  prepare(query: string) {
    return {
      bind: (...args: unknown[]) => new PostgresStatement(this, query, args),
    };
  }

  async batch(
    statements: DatabaseStatement[],
    expectedChanges?: readonly number[],
  ) {
    return this.client.begin(async (transaction) => {
      const results: DatabaseRunResult[] = [];
      for (const statement of statements) {
        if (
          !(statement instanceof PostgresStatement) ||
          !statement.belongsTo(this)
        ) {
          throw new Error('Invalid database statement.');
        }
        const result = await statement.runWith(transaction);
        if (
          expectedChanges &&
          result.meta.changes !== expectedChanges[results.length]
        )
          throw new DatabaseConflictError();
        results.push(result);
      }
      return results;
    }) as Promise<DatabaseRunResult[]>;
  }
}
