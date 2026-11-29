import { db } from '../infrastructure/database/drizzle';
import { MysqlRateLimitStore } from './mysql-rate-limit-store';

/** Create a process-shared rate-limit store with an isolated key namespace. */
export function createMysqlRateLimitStore(prefix: string): MysqlRateLimitStore {
  const store = new MysqlRateLimitStore(db.query.bind(db), process.env.JWT_SECRET ?? '');
  store.prefix = prefix;
  return store;
}
