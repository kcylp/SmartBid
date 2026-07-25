const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Database = require('better-sqlite3');

const { createSqliteDatabase, schemaVersion } = require('./sqliteDatabase.cjs');
const { createTechnicalPlanStore } = require('./technicalPlanStore.cjs');
const { getGeneratedImagesDir } = require('../utils/paths.cjs');

function createHarness() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-technical-plan-project-'));
  const app = {
    getPath(name) {
      assert.equal(name, 'userData');
      return userDataDir;
    },
    once() {},
  };
  const sqlite = createSqliteDatabase(app);
  const store = createTechnicalPlanStore({ app, db: sqlite.db, fileService: null });

  return {
    app,
    db: sqlite.db,
    store,
    userDataDir,
    cleanup() {
      sqlite.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

function resolveGeneratedAssetUrl(app, assetUrl) {
  const url = new URL(assetUrl);
  assert.equal(url.protocol, 'citichic-asset:');
  assert.equal(url.hostname, 'generated-images');
  const relativePath = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  return path.resolve(getGeneratedImagesDir(app), relativePath);
}

function successfulTask(type, taskId) {
  const timestamp = new Date().toISOString();
  return {
    type,
    task_id: taskId,
    status: 'success',
    progress: 100,
    logs: ['done'],
    started_at: timestamp,
    updated_at: timestamp,
  };
}

test('technical plan state is isolated when switching between bid-writing projects', () => {
  const harness = createHarness();
  try {
    harness.store.loadTechnicalPlan('project-a');
    harness.store.updateTechnicalPlan({
      bidAnalysisTask: successfulTask('bid-analysis', 'task-a'),
      referenceKnowledgeDocumentIds: ['reference-a'],
      outlineData: {
        project_name: 'A project',
        outline: [{ id: 'shared-chapter', title: 'A chapter', content: 'A content' }],
      },
      contentGenerationSections: {
        'shared-chapter': { status: 'success' },
      },
    });

    const emptyProjectB = harness.store.loadTechnicalPlan('project-b');
    assert.equal(emptyProjectB.outlineData, null);
    assert.deepEqual(emptyProjectB.referenceKnowledgeDocumentIds, []);
    assert.equal(emptyProjectB.bidAnalysisTask, undefined);

    harness.store.updateTechnicalPlan({
      bidAnalysisTask: successfulTask('bid-analysis', 'task-b'),
      referenceKnowledgeDocumentIds: ['reference-b'],
      outlineData: {
        project_name: 'B project',
        outline: [{ id: 'shared-chapter', title: 'B chapter', content: 'B content' }],
      },
      contentGenerationSections: {
        'shared-chapter': { status: 'success' },
      },
    });

    const projectA = harness.store.loadTechnicalPlan('project-a');
    const projectB = harness.store.loadTechnicalPlan('project-b');

    assert.equal(projectA.outlineData.project_name, 'A project');
    assert.equal(projectA.outlineData.outline[0].content, 'A content');
    assert.deepEqual(projectA.referenceKnowledgeDocumentIds, ['reference-a']);
    assert.equal(projectA.bidAnalysisTask.task_id, 'task-a');

    assert.equal(projectB.outlineData.project_name, 'B project');
    assert.equal(projectB.outlineData.outline[0].content, 'B content');
    assert.deepEqual(projectB.referenceKnowledgeDocumentIds, ['reference-b']);
    assert.equal(projectB.bidAnalysisTask.task_id, 'task-b');
  } finally {
    harness.cleanup();
  }
});

test('bid analysis skipped state persists and defaults per project', () => {
  const harness = createHarness();
  try {
    const initialProjectA = harness.store.loadTechnicalPlan('project-a');
    assert.equal(initialProjectA.bidAnalysisSkipped, false);
    assert.equal(initialProjectA.bidAnalysisSkippedAt, null);

    const skippedAt = '2026-07-25T12:34:56.000Z';
    harness.store.updateTechnicalPlan({
      bidAnalysisSkipped: true,
      bidAnalysisSkippedAt: skippedAt,
    });

    const reloadedProjectA = harness.store.loadTechnicalPlan('project-a');
    assert.equal(reloadedProjectA.bidAnalysisSkipped, true);
    assert.equal(reloadedProjectA.bidAnalysisSkippedAt, skippedAt);

    const projectB = harness.store.loadTechnicalPlan('project-b');
    assert.equal(projectB.bidAnalysisSkipped, false);
    assert.equal(projectB.bidAnalysisSkippedAt, null);
  } finally {
    harness.cleanup();
  }
});

test('bid analysis not_found status survives a store reload', () => {
  const harness = createHarness();
  try {
    harness.store.loadTechnicalPlan('project-a');
    harness.store.updateTechnicalPlan({
      bidAnalysisMode: 'custom',
      bidAnalysisSelectedTaskIds: ['projectOverview'],
      bidAnalysisTasks: {
        projectOverview: {
          id: 'projectOverview',
          label: '项目概述',
          status: 'not_found',
          content: '',
        },
      },
    });

    const reloaded = harness.store.loadTechnicalPlan('project-a');
    assert.equal(reloaded.bidAnalysisTasks.projectOverview.status, 'not_found');
    assert.equal(reloaded.bidAnalysisProgress, 100);
  } finally {
    harness.cleanup();
  }
});

test('project illustration asset URL resolves to the PNG file that was actually written', () => {
  const harness = createHarness();
  try {
    const result = harness.store.forProject('project-x').saveIllustrationPng({
      revision: 'revision-1',
      itemId: 'quality-structure',
      buffer: Buffer.from('project-x-png'),
    });

    assert.equal(resolveGeneratedAssetUrl(harness.app, result.assetUrl), path.resolve(result.filePath));
    assert.equal(result.assetUrl.includes('..'), false);
    assert.equal(fs.readFileSync(result.filePath, 'utf8'), 'project-x-png');
  } finally {
    harness.cleanup();
  }
});

test('project illustration asset URLs remain isolated between projects', () => {
  const harness = createHarness();
  try {
    const input = {
      revision: 'revision-1',
      itemId: 'quality-structure',
      buffer: Buffer.from('png'),
    };
    const projectA = harness.store.forProject('project-a').saveIllustrationPng(input);
    const projectB = harness.store.forProject('project-b').saveIllustrationPng(input);

    assert.notEqual(projectA.filePath, projectB.filePath);
    assert.notEqual(projectA.assetUrl, projectB.assetUrl);
  } finally {
    harness.cleanup();
  }
});


function createLegacyV20Database(userDataDir) {
  const databasePath = path.join(userDataDir, 'workspace', 'citichic.sqlite');
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE technical_plan_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      workflow_kind TEXT NOT NULL DEFAULT 'technical-plan',
      step TEXT NOT NULL DEFAULT 'document-analysis',
      outline_project_name TEXT,
      outline_project_overview TEXT,
      original_plan_usage TEXT NOT NULL DEFAULT 'unknown',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE technical_plan_tasks (
      type TEXT PRIMARY KEY, task_id TEXT NOT NULL, status TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0, logs_json TEXT, stats_json TEXT, error TEXT,
      pause_requested INTEGER NOT NULL DEFAULT 0, started_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE technical_plan_bid_items (
      item_id TEXT PRIMARY KEY, label TEXT NOT NULL, status TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '', error TEXT, sort_order INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL
    );
    CREATE TABLE technical_plan_reference_docs (document_id TEXT PRIMARY KEY, sort_order INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE technical_plan_outline_nodes (
      node_id TEXT PRIMARY KEY, parent_node_id TEXT, sort_order INTEGER NOT NULL, level INTEGER NOT NULL,
      title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', source_requirement_id TEXT,
      source_requirement_title TEXT, knowledge_item_ids_json TEXT, content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      FOREIGN KEY (parent_node_id) REFERENCES technical_plan_outline_nodes(node_id) ON DELETE CASCADE
    );
    CREATE TABLE technical_plan_content_sections (
      node_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'idle', error TEXT, updated_at TEXT NOT NULL,
      FOREIGN KEY (node_id) REFERENCES technical_plan_outline_nodes(node_id) ON DELETE CASCADE
    );
    CREATE TABLE technical_plan_content_plans (
      node_id TEXT PRIMARY KEY, plan_json TEXT NOT NULL, updated_at TEXT NOT NULL,
      FOREIGN KEY (node_id) REFERENCES technical_plan_outline_nodes(node_id) ON DELETE CASCADE
    );
    CREATE TABLE technical_plan_global_fact_groups (
      group_id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    PRAGMA user_version = 20;
  `);
  const timestamp = new Date().toISOString();
  db.prepare(`INSERT INTO technical_plan_meta
    (id, workflow_kind, step, outline_project_name, outline_project_overview, original_plan_usage, created_at, updated_at)
    VALUES (1, 'technical-plan', 'content-generation', 'Legacy project', 'Legacy overview', 'unknown', ?, ?)`).run(timestamp, timestamp);
  db.prepare(`INSERT INTO technical_plan_tasks
    (type, task_id, status, progress, logs_json, pause_requested, started_at, updated_at)
    VALUES ('bid-analysis', 'legacy-task', 'success', 100, '[]', 0, ?, ?)`).run(timestamp, timestamp);
  db.prepare("INSERT INTO technical_plan_bid_items VALUES ('scope', 'Scope', 'success', 'Legacy scope', NULL, 0, ?)").run(timestamp);
  db.prepare("INSERT INTO technical_plan_reference_docs VALUES ('legacy-reference', 0)").run();
  db.prepare(`INSERT INTO technical_plan_outline_nodes
    (node_id, parent_node_id, sort_order, level, title, description, content, created_at, updated_at)
    VALUES ('legacy-chapter', NULL, 0, 1, 'Legacy chapter', '', 'Legacy content', ?, ?)`).run(timestamp, timestamp);
  db.prepare("INSERT INTO technical_plan_content_sections VALUES ('legacy-chapter', 'success', NULL, ?)").run(timestamp);
  db.prepare("INSERT INTO technical_plan_content_plans VALUES ('legacy-chapter', ?, ?)").run(JSON.stringify({ plan_version: 1, plan: { summary: 'Legacy plan' } }), timestamp);
  db.prepare("INSERT INTO technical_plan_global_fact_groups VALUES ('legacy-fact', 'Fact', 'Legacy fact', 0, ?, ?)").run(timestamp, timestamp);
  db.close();
}

test('v20 global technical plan data is preserved and claimed by only the first real project', () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'citichic-technical-plan-v20-'));
  const app = {
    getPath(name) {
      assert.equal(name, 'userData');
      return userDataDir;
    },
    once() {},
  };
  createLegacyV20Database(userDataDir);
  const sqlite = createSqliteDatabase(app);
  const store = createTechnicalPlanStore({ app, db: sqlite.db, fileService: null });
  try {
    assert.equal(sqlite.db.pragma('user_version', { simple: true }), schemaVersion);
    assert.deepEqual(
      sqlite.db.prepare('SELECT DISTINCT project_id FROM technical_plan_outline_nodes').all(),
      [{ project_id: '__legacy_global__' }],
    );

    const projectA = store.loadTechnicalPlan('project-a');
    assert.equal(projectA.outlineData.project_name, 'Legacy project');
    assert.equal(projectA.outlineData.outline[0].content, 'Legacy content');
    assert.deepEqual(projectA.referenceKnowledgeDocumentIds, ['legacy-reference']);
    assert.equal(projectA.bidAnalysisTask.task_id, 'legacy-task');

    const projectB = store.loadTechnicalPlan('project-b');
    assert.equal(projectB.outlineData, null);
    assert.deepEqual(projectB.referenceKnowledgeDocumentIds, []);
    assert.equal(projectB.bidAnalysisTask, undefined);

    for (const tableName of [
      'technical_plan_tasks',
      'technical_plan_bid_items',
      'technical_plan_reference_docs',
      'technical_plan_outline_nodes',
      'technical_plan_content_sections',
      'technical_plan_content_plans',
      'technical_plan_global_fact_groups',
    ]) {
      assert.deepEqual(
        sqlite.db.prepare(`SELECT DISTINCT project_id FROM ${tableName}`).all(),
        [{ project_id: 'project-a' }],
        tableName,
      );
    }
  } finally {
    sqlite.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});
