import "server-only";

/** Test double for the Supabase client (used by adapter and composition tests only). */
export type Reply = { data: unknown; error: unknown };

/** One query as the adapter built it: the entry point and every chained call, in order. */
export interface RecordedCall {
  readonly root: readonly unknown[];
  readonly steps: unknown[][];
}

/**
 * A recording stand-in for the Supabase client: any chain of calls is accepted and logged, and awaiting it
 * (or the terminal `single()`/`maybeSingle()`) answers with `respond(call)`. Adapter tests assert on the
 * recorded calls and on how replies and errors are mapped.
 */
export function fakeSupabase(respond: (call: RecordedCall) => Reply | Promise<Reply>) {
  const calls: RecordedCall[] = [];

  function chain(call: RecordedCall): unknown {
    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, property) {
          if (property === "then") {
            return (resolve: (value: Reply) => unknown, reject: (reason: unknown) => unknown) =>
              Promise.resolve(respond(call)).then(resolve, reject);
          }
          return (...args: unknown[]) => {
            call.steps.push([property, ...args]);
            return proxy;
          };
        },
      },
    );
    return proxy;
  }

  const client = {
    from(table: string) {
      const call: RecordedCall = { root: ["from", table], steps: [] };
      calls.push(call);
      return chain(call);
    },
    rpc(fn: string, args: unknown) {
      const call: RecordedCall = { root: ["rpc", fn, args], steps: [] };
      calls.push(call);
      return chain(call);
    },
  };

  return { client: client as never, calls };
}
