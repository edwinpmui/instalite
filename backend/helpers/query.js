import { get_db_connection } from './rdbms.js';

/**
 * Run a parameterised query, connecting first if needed.
 *
 * @returns mysql2's [rows, fields] tuple, so callers usually destructure: const [rows] = ...
 */
export async function queryDatabase(query, params = []) {
  const db = get_db_connection();
  await db.connect();
  return db.send_sql(query, params);
}
