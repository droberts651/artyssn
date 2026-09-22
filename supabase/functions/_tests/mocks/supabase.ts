// Queue-based Supabase mock.
//
// Every DB/RPC call the handler makes dequeues one entry. Tests push entries
// in the exact order the handler will consume them, so the queue acts as a
// positional assertion: a queue underrun means a call was made that wasn't
// expected, while a leftover entry after the response means an expected call
// was never reached.

type DbResult = { data: unknown; error: unknown };

const _queue: DbResult[] = [];
const _rpcLog: Array<{ fn: string; params: unknown }> = [];
const _insertLog: Array<{ table: string; data: unknown }> = [];
const _updateLog: Array<{ table: string; data: unknown }> = [];

export const supabaseMock = {
  queue(data: unknown, error: unknown = null): void {
    _queue.push({ data, error });
  },
  reset(): void {
    _queue.length = 0;
    _rpcLog.length = 0;
    _insertLog.length = 0;
    _updateLog.length = 0;
  },
  get rpcLog(): Array<{ fn: string; params: unknown }> {
    return [..._rpcLog];
  },
  get insertLog(): Array<{ table: string; data: unknown }> {
    return [..._insertLog];
  },
  get updateLog(): Array<{ table: string; data: unknown }> {
    return [..._updateLog];
  },
};

function dequeue(): DbResult {
  const result = _queue.shift();
  if (!result) {
    console.warn("[supabase-mock] queue underrun — returning null/null");
    return { data: null, error: null };
  }
  return result;
}

class QueryBuilder {
  constructor(private table?: string) {}

  select(_cols?: string): this { return this; }
  eq(_col: string, _val: unknown): this { return this; }
  neq(_col: string, _val: unknown): this { return this; }
  not(_col: string, _op: string, _val: unknown): this { return this; }
  gt(_col: string, _val: unknown): this { return this; }
  gte(_col: string, _val: unknown): this { return this; }
  lte(_col: string, _val: unknown): this { return this; }
  in(_col: string, _vals: unknown[]): this { return this; }
  is(_col: string, _val: unknown): this { return this; }
  order(_col: string, _opts?: unknown): this { return this; }
  limit(_n: number): this { return this; }
  single(): this { return this; }
  maybeSingle(): this { return this; }
  insert(data: unknown): this {
    if (this.table) _insertLog.push({ table: this.table, data });
    return this;
  }
  update(data: unknown): this {
    if (this.table) _updateLog.push({ table: this.table, data });
    return this;
  }
  delete(): this { return this; }
  upsert(_data: unknown): this { return this; }

  then<T>(resolve: (v: DbResult) => T, reject?: (e: unknown) => T): Promise<T> {
    return Promise.resolve(dequeue()).then(resolve, reject);
  }
}

class MockAdminAuth {
  getUserById(_id: string): Promise<DbResult> {
    return Promise.resolve(dequeue());
  }

  mfa = {
    listFactors(_params: { userId: string }): Promise<DbResult> {
      return Promise.resolve(dequeue());
    },
    deleteFactor(_params: { id: string; userId: string }): Promise<DbResult> {
      return Promise.resolve(dequeue());
    },
  };
}

class MockAuth {
  admin = new MockAdminAuth();

  getUser(_token: string): Promise<DbResult> {
    return Promise.resolve(dequeue());
  }
}

class MockClient {
  auth = new MockAuth();

  from(table: string): QueryBuilder {
    return new QueryBuilder(table);
  }

  rpc(fn: string, params?: unknown): QueryBuilder {
    _rpcLog.push({ fn, params });
    return new QueryBuilder();
  }
}

export function createClient(
  _url: string,
  _key: string,
  _opts?: unknown,
): MockClient {
  return new MockClient();
}
