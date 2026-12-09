import pool from "./db.js";

async function testDatabase() {
  try {
    const result = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'rosteriq'
      ORDER BY table_name
    `);

    console.log("Database connected successfully");

    console.table(result.rows);

  } catch (error) {
    console.error("Database connection failed:", error);
    process.exitCode = 1;

  } finally {
    await pool.end();
  }
}

testDatabase();