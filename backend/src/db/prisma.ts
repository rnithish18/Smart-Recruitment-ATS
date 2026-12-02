import { PrismaClient } from '@prisma/client';
import pg from 'pg';
import { env } from '../config/env.js';

const connectionString =
  env.NODE_ENV === 'test' && env.TEST_DATABASE_URL ? env.TEST_DATABASE_URL : env.DATABASE_URL;

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: connectionString,
    },
  },
});

export const pgPool = new pg.Pool({
  connectionString,
});
