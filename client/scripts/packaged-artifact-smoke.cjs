const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const archivePath = path.resolve(process.argv[2] || path.join(clientRoot, 'release', 'win-unpacked', 'resources', 'app.asar'));
const catalogPath = path.join(archivePath, 'shared', 'ipc-channels.json');

assert.ok(fs.existsSync(archivePath), '找不到打包产物 app.asar：' + archivePath);
assert.ok(fs.existsSync(catalogPath), '打包产物缺少 shared/ipc-channels.json：' + catalogPath);

const channels = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const channelValues = Object.values(channels);
assert.ok(channelValues.length > 0, '打包产物中的 IPC 通道目录为空');
assert.equal(new Set(channelValues).size, channelValues.length, '打包产物中的 IPC 通道存在重复值');

process.stdout.write('Packaged artifact smoke passed: ' + channelValues.length + ' IPC channels found in ' + archivePath + '\n');
process.exit(0);
