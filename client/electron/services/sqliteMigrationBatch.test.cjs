const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { runMigrationBatch } = require('./sqliteDatabase.cjs');

function createBaseline() {
  const db = new Database(':memory:');
  db.exec("CREATE TABLE baseline (id TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT INTO baseline VALUES ('keep', 'original');");
  db.pragma('user_version = 1');
  return db;
}

test('runMigrationBatch rolls back every pending migration and preserves user_version on failure', () => {
  const db = createBaseline();
  const migrations = [
    {
      version: 2,
      description: 'create first artifact',
      up(database) {
        database.exec('CREATE TABLE migration_two (id INTEGER PRIMARY KEY); INSERT INTO migration_two VALUES (1);');
        database.prepare('UPDATE baseline SET value = ? WHERE id = ?').run('changed', 'keep');
      },
    },
    {
      version: 3,
      description: 'fail after DDL',
      up(database) {
        database.exec('CREATE TABLE migration_three (id INTEGER PRIMARY KEY);');
        throw new Error('injected migration failure');
      },
    },
  ];

  assert.throws(
    () => runMigrationBatch(db, {
      currentVersion: 1,
      targetVersion: 3,
      migrationList: migrations,
      ensureHealth: () => {},
    }),
    /v3 fail after DDL.*injected migration failure/,
  );

  assert.equal(db.pragma('user_version', { simple: true }), 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('migration_two', 'migration_three')").get().count, 0);
  assert.equal(db.prepare('SELECT value FROM baseline WHERE id = ?').get('keep').value, 'original');
  db.close();
});

test('runMigrationBatch commits all migrations only after validation succeeds', () => {
  const db = createBaseline();
  const validatedVersions = [];
  const migrations = [
    { version: 2, description: 'second', up: (database) => database.exec('CREATE TABLE migration_two (id INTEGER PRIMARY KEY);') },
    { version: 3, description: 'third', up: (database) => database.exec('CREATE TABLE migration_three (id INTEGER PRIMARY KEY);') },
  ];

  runMigrationBatch(db, {
    currentVersion: 1,
    targetVersion: 3,
    migrationList: migrations,
    ensureHealth: (_database, version) => validatedVersions.push(version),
  });

  assert.equal(db.pragma('user_version', { simple: true }), 3);
  assert.deepEqual(validatedVersions, [1, 2, 2, 3, 3]);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('migration_two', 'migration_three')").get().count, 2);
  db.close();
});
