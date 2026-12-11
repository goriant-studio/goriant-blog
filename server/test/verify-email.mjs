// Test helper: marks an account's email as verified, straight in the database (the API has no mail-free way).
// Admin rights (COMMENT_ADMIN_EMAILS) and Ko-fi matching only count verified addresses. Needs DATABASE_URL.
import pg from 'pg';

export const markEmailVerified = async (email) => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('update "user" set "emailVerified" = true where lower(email) = lower($1)', [email]);
  } finally {
    await db.end();
  }
};
