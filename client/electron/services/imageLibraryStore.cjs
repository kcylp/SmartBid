const path = require('node:path');
const crypto = require('node:crypto');

function now() {
  return new Date().toISOString();
}

function generateImageId() {
  return `img_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

function safeTags(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item || '').trim()).filter(Boolean);
}

function rowToImage(row) {
  if (!row) return null;
  let tags = [];
  try {
    tags = Array.isArray(row.tags_json) ? row.tags_json : JSON.parse(row.tags_json || '[]');
  } catch {
    tags = [];
  }
  const fileName = row.file_path ? path.basename(row.file_path) : '';
  return {
    id: row.image_id,
    name: row.name,
    category: row.category,
    tags,
    note: row.note,
    file_path: row.file_path,
    file_size: row.file_size,
    width: row.width,
    height: row.height,
    asset_url: row.image_id && fileName ? `citichic-asset://image-library/${row.image_id}/${fileName}` : '',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function createImageLibraryStore({ app, db }) {
  void app;

  function list(filter = {}) {
    const category = typeof filter.category === 'string' && filter.category.trim() && filter.category !== '全部'
      ? filter.category.trim()
      : null;
    const keyword = typeof filter.keyword === 'string' ? filter.keyword.trim().toLowerCase() : '';
    const rows = category
      ? db.prepare('SELECT * FROM image_library_items WHERE category = ? ORDER BY created_at DESC').all(category)
      : db.prepare('SELECT * FROM image_library_items ORDER BY created_at DESC').all();
    const images = rows.map(rowToImage).filter(Boolean);
    if (!keyword) return images;
    return images.filter((image) => {
      return image.name.toLowerCase().includes(keyword)
        || image.category.toLowerCase().includes(keyword)
        || image.note.toLowerCase().includes(keyword)
        || image.tags.some((tag) => tag.toLowerCase().includes(keyword));
    });
  }

  function getById(imageId) {
    const row = db.prepare('SELECT * FROM image_library_items WHERE image_id = ?').get(String(imageId || ''));
    return rowToImage(row);
  }

  function create(item) {
    const id = (item && item.id) || generateImageId();
    const timestamp = now();
    db.prepare(`
      INSERT INTO image_library_items (
        image_id, name, category, tags_json, note, file_path, file_size, width, height, created_at, updated_at
      ) VALUES (
        @image_id, @name, @category, @tags_json, @note, @file_path, @file_size, @width, @height, @created_at, @updated_at
      )
    `).run({
      image_id: id,
      name: String((item && item.name) || ''),
      category: String((item && item.category) || '默认') || '默认',
      tags_json: JSON.stringify(safeTags(item && item.tags)),
      note: String((item && item.note) || ''),
      file_path: String((item && item.file_path) || ''),
      file_size: Number((item && item.file_size) || 0) || 0,
      width: Number((item && item.width) || 0) || 0,
      height: Number((item && item.height) || 0) || 0,
      created_at: timestamp,
      updated_at: timestamp,
    });
    return getById(id);
  }

  function update(imageId, patch = {}) {
    const current = getById(imageId);
    if (!current) {
      throw new Error('图片不存在或已被删除');
    }
    const nextTags = Array.isArray(patch.tags) ? safeTags(patch.tags) : current.tags;
    db.prepare(`
      UPDATE image_library_items
      SET name = @name,
          category = @category,
          tags_json = @tags_json,
          note = @note,
          updated_at = @updated_at
      WHERE image_id = @image_id
    `).run({
      image_id: current.id,
      name: patch.name !== undefined ? String(patch.name) : current.name,
      category: patch.category !== undefined ? (String(patch.category) || '默认') : current.category,
      tags_json: JSON.stringify(nextTags),
      note: patch.note !== undefined ? String(patch.note) : current.note,
      updated_at: now(),
    });
    return getById(current.id);
  }

  function remove(imageId) {
    db.prepare('DELETE FROM image_library_items WHERE image_id = ?').run(String(imageId || ''));
    return { success: true };
  }

  function listCategories() {
    const rows = db.prepare('SELECT category, COUNT(*) AS count FROM image_library_items GROUP BY category ORDER BY category ASC').all();
    return rows.map((row) => ({ category: row.category, count: Number(row.count) || 0 }));
  }

  return { list, getById, create, update, remove, listCategories };
}

module.exports = { createImageLibraryStore };
