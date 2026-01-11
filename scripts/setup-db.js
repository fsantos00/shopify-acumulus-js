/**
 * Database Setup Script
 *
 * Creates the database schema by running all migration files.
 * Run this once after creating your PostgreSQL database.
 *
 * Usage: node scripts/setup-db.js
 */

const fs = require('fs');
const path = require('path');

const { Pool } = require('pg');

const config = require('../src/config/config');

console.log('🗄️  Database Setup Script\n');
console.log('='.repeat(70));
console.log(`Database: ${config.database.database}`);
console.log(`Host: ${config.database.host}:${config.database.port}`);
console.log(`User: ${config.database.user}`);
console.log('='.repeat(70) + '\n');

// Create database connection pool
const pool = new Pool(config.database);

/**
 * Run a SQL migration file
 */
async function runMigration(filename) {
  const migrationPath = path.join(__dirname, '..', 'src', 'db', 'migrations', filename);

  if (!fs.existsSync(migrationPath)) {
    console.log(`❌ Migration file not found: ${filename}`);
    return false;
  }

  const sql = fs.readFileSync(migrationPath, 'utf8');

  try {
    console.log(`Running migration: ${filename}...`);
    await pool.query(sql);
    console.log(`✅ ${filename} completed successfully\n`);
    return true;
  } catch (error) {
    console.log(`❌ ${filename} failed:`);
    console.log(`   ${error.message}\n`);
    return false;
  }
}

/**
 * Main setup function
 */
async function setup() {
  try {
    // Test connection
    console.log('Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');

    // Run migrations in order
    const migrations = ['001_initial_schema.sql', '002_add_indexes.sql'];

    console.log(`Found ${migrations.length} migration(s) to run\n`);

    for (const migration of migrations) {
      // eslint-disable-next-line no-await-in-loop -- migrations must run sequentially
      const success = await runMigration(migration);
      if (!success) {
        console.log('⚠️  Migration failed. Stopping here.');
        process.exit(1);
      }
    }

    // Verify tables created
    console.log('Verifying tables...');
    const tablesResult = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);

    console.log('\n📋 Tables created:');
    tablesResult.rows.forEach((row) => {
      console.log(`   ✅ ${row.table_name}`);
    });

    // Verify indexes created
    const indexesResult = await pool.query(`
      SELECT tablename, indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname
    `);

    console.log(`\n🔍 Indexes created: ${indexesResult.rows.length} total`);

    console.log('\n' + '='.repeat(70));
    console.log('✅ DATABASE SETUP COMPLETE!');
    console.log('='.repeat(70));
    console.log('\n📝 Next Steps:');
    console.log('   1. Run: node scripts/test-connection.js (test all connections)');
    console.log('   2. Run: npm start (start the webhook server)\n');
  } catch (error) {
    console.error('\n❌ Database setup failed:');
    console.error(`   ${error.message}`);
    console.error('\n💡 Troubleshooting:');
    console.error('   - Ensure PostgreSQL is running');
    console.error('   - Check that the database exists (create it first if needed)');
    console.error('   - Verify credentials in .env file');
    console.error('   - Check that the user has CREATE TABLE permissions\n');
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run setup
setup();
