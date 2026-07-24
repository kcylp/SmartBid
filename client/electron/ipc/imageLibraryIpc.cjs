const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { getImageLibraryDir } = require('../utils/paths.cjs');

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.tif', '.tiff', '.ico']);

let imageSizeFn = null;
try {
  const imageSizeModule = require('image-size');
  imageSizeFn = typeof imageSizeModule === 'function' ? imageSizeModule : imageSizeModule.imageSize;
} catch (error) {
  imageSizeFn = null;
}

function readImageDimensions(filePath) {
  if (!imageSizeFn) {
    return { width: 0, height: 0 };
  }
  try {
    const result = imageSizeFn(filePath);
    return {
      width: Number(result?.width) || 0,
      height: Number(result?.height) || 0,
    };
  } catch (error) {
    return { width: 0, height: 0 };
  }
}

function registerImageLibraryIpc({ imageLibraryStore, app }) {
  ipcMain.handle(IPC_CHANNELS.IMAGE_LIBRARY_LIST, (_event, payload) => imageLibraryStore.list(payload || {}));
  ipcMain.handle(IPC_CHANNELS.IMAGE_LIBRARY_CATEGORIES, () => imageLibraryStore.listCategories());

  ipcMain.handle(IPC_CHANNELS.IMAGE_LIBRARY_UPDATE, (_event, imageId, patch) => imageLibraryStore.update(imageId, patch || {}));

  ipcMain.handle(IPC_CHANNELS.IMAGE_LIBRARY_REMOVE, (_event, imageId) => {
    const existing = imageLibraryStore.getById(imageId);
    if (existing && existing.id) {
      const root = getImageLibraryDir(app);
      const expectedDir = path.join(root, existing.id);
      try {
        if (existing.file_path && path.resolve(path.dirname(existing.file_path)) === path.resolve(expectedDir)) {
          fs.rmSync(expectedDir, { recursive: true, force: true });
        } else if (existing.file_path) {
          fs.rmSync(existing.file_path, { force: true });
        }
      } catch (error) {
        console.warn('[image-library] 删除图片文件失败', error?.message || String(error));
      }
    }
    return imageLibraryStore.remove(imageId);
  });

  ipcMain.handle(IPC_CHANNELS.IMAGE_LIBRARY_IMPORT_FILES, async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: '选择图片素材',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg', 'tif', 'tiff', 'ico'] }],
      });

      if (result.canceled || !result.filePaths.length) {
        return { success: false, message: '已取消选择', images: imageLibraryStore.list() };
      }

      const root = getImageLibraryDir(app);
      fs.mkdirSync(root, { recursive: true });
      const imported = [];

      for (const sourcePath of result.filePaths) {
        const ext = path.extname(sourcePath).toLowerCase();
        if (!IMAGE_EXTENSIONS.has(ext)) continue;

        const imageId = `img_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
        const subDir = path.join(root, imageId);
        fs.mkdirSync(subDir, { recursive: true });
        const fileName = `origin${ext || '.png'}`;
        const destPath = path.join(subDir, fileName);
        fs.copyFileSync(sourcePath, destPath);

        const stat = fs.statSync(destPath);
        const dimensions = readImageDimensions(destPath);

        const image = imageLibraryStore.create({
          id: imageId,
          name: path.basename(sourcePath, ext),
          category: '默认',
          tags: [],
          note: '',
          file_path: destPath,
          file_size: stat.size,
          width: dimensions.width,
          height: dimensions.height,
        });

        if (image) imported.push(image);
      }

      if (!imported.length) {
        return { success: false, message: '未识别到可导入的图片文件', images: imageLibraryStore.list() };
      }

      return {
        success: true,
        message: `已导入 ${imported.length} 张图片`,
        images: imageLibraryStore.list(),
        imported,
      };
    } catch (error) {
      return {
        success: false,
        message: `导入图片失败：${error?.message || String(error)}`,
        images: imageLibraryStore.list(),
      };
    }
  });
}

module.exports = { registerImageLibraryIpc };
