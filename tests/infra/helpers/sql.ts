// Stub: the RLS guard is implemented in task 5.2 (RED tests in rls-guard.test.ts come first).
export function stripSqlNoise(sql: string): string {
  return sql;
}

export function findPublicTablesWithoutRls(sql: string): string[] {
  void sql;
  return [];
}
