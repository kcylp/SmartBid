const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const { createSqliteDatabase, runMigrationBatch, schemaVersion } = require('./sqliteDatabase.cjs');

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

test('runMigrationBatch can retry the same pending migrations after a rolled-back failure', () => {
  const db = createBaseline();
  let failOnce = true;
  const migrations = [
    { version: 2, description: 'second', up: (database) => database.exec('CREATE TABLE migration_two (id INTEGER PRIMARY KEY);') },
    {
      version: 3,
      description: 'third',
      up(database) {
        database.exec('CREATE TABLE migration_three (id INTEGER PRIMARY KEY);');
        if (failOnce) throw new Error('fail once');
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
    /v3 third.*fail once/,
  );
  assert.equal(db.pragma('user_version', { simple: true }), 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name LIKE 'migration_%'").get().count, 0);

  failOnce = false;
  runMigrationBatch(db, {
    currentVersion: 1,
    targetVersion: 3,
    migrationList: migrations,
    ensureHealth: () => {},
  });

  assert.equal(db.pragma('user_version', { simple: true }), 3);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('migration_two', 'migration_three')").get().count, 2);
  db.close();
});

test('createSqliteDatabase migrates a real on-disk schema from version 0 through the current version', () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-schema-zero-'));
  const databasePath = path.join(userDataDir, 'workspace', 'citichic.sqlite');
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const emptyDatabase = new Database(databasePath);
  assert.equal(emptyDatabase.pragma('user_version', { simple: true }), 0);
  emptyDatabase.close();

  const app = {
    getPath(name) {
      assert.equal(name, 'userData');
      return userDataDir;
    },
    once() {},
  };
  const sqlite = createSqliteDatabase(app);
  try {
    assert.equal(sqlite.db.pragma('user_version', { simple: true }), schemaVersion);
    const tables = new Set(sqlite.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
    for (const tableName of [
      'technical_plan_meta',
      'duplicate_check_meta',
      'rejection_check_meta',
      'knowledge_documents',
      'technical_plan_global_fact_groups',
      'export_templates',
      'image_library_items',
      'ai_evaluation_meta',
      'platform_admins',
      'mt_brand_configs',
    ]) {
      assert.ok(tables.has(tableName), `missing migrated table: ${tableName}`);
    }

    const technicalPlanColumns = new Set(sqlite.db.prepare('PRAGMA table_info(technical_plan_meta)').all().map((row) => row.name));
    for (const columnName of [
      'project_id',
      'workflow_kind',
      'selected_section_id',
      'pending_tender_markdown_path',
      'bid_analysis_selected_task_ids_json',
      'outline_expansion_mode',
      'tender_original_markdown_path',
      'tender_files_json',
      'content_illustration_plan_json',
      'original_plan_usage',
      'bid_analysis_skipped',
      'bid_analysis_skipped_at',
    ]) {
      assert.ok(technicalPlanColumns.has(columnName), `missing migrated technical_plan_meta column: ${columnName}`);
    }
    assert.ok(!sqlite.db.prepare('PRAGMA table_info(technical_plan_content_plans)').all().some((row) => row.name === 'illustration_type'));
  } finally {
    sqlite.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('createSqliteDatabase upgrades schema 21 technical plan rows with skip defaults', () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartbid-schema-21-'));
  const databasePath = path.join(userDataDir, 'workspace', 'citichic.sqlite');
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const legacyDatabase = new Database(databasePath);
  const timestamp = new Date().toISOString();
  legacyDatabase.exec(`
    CREATE TABLE technical_plan_meta (
      project_id TEXT PRIMARY KEY,
      id INTEGER NOT NULL DEFAULT 1 CHECK (id = 1),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    PRAGMA user_version = 21;
  `);
  legacyDatabase.prepare(`
    INSERT INTO technical_plan_meta (project_id, id, created_at, updated_at)
    VALUES ('legacy-project', 1, ?, ?)
  `).run(timestamp, timestamp);
  legacyDatabase.close();

  const app = {
    getPath(name) {
      assert.equal(name, 'userData');
      return userDataDir;
    },
    once() {},
  };
  const sqlite = createSqliteDatabase(app);
  try {
    assert.equal(sqlite.db.pragma('user_version', { simple: true }), 22);
    const row = sqlite.db.prepare(`
      SELECT bid_analysis_skipped, bid_analysis_skipped_at
      FROM technical_plan_meta
      WHERE project_id = 'legacy-project'
    `).get();
    assert.deepEqual(row, {
      bid_analysis_skipped: 0,
      bid_analysis_skipped_at: null,
    });
  } finally {
    sqlite.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});
