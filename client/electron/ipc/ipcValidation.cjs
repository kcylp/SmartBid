const path = require('node:path');

function assertSafePath(value, options = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new TypeError('路径不能为空');
  if (raw.includes('\0')) throw new TypeError('路径包含非法字符');
  if (raw.length > (options.maxLength || 4096)) throw new RangeError('路径长度超出限制');
  if (!path.isAbsolute(raw)) throw new TypeError('路径必须是绝对路径');
  const resolved = path.resolve(raw);
  if (options.allowedRoots?.length) {
    const allowed = options.allowedRoots.some((root) => {
      const relative = path.relative(path.resolve(root), resolved);
      return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
    });
    if (!allowed) throw new TypeError('路径不在允许范围内');
  }
  return resolved;
}

function assertSafeUrl(value, options = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new TypeError('URL 不能为空');
  if (raw.length > (options.maxLength || 2048)) throw new RangeError('URL 长度超出限制');
  let parsed;
  try { parsed = new URL(/^www\./i.test(raw) ? 'https://' + raw : raw); } catch { throw new TypeError('URL 格式无效'); }
  const protocols = options.protocols || ['http:', 'https:'];
  if (!protocols.includes(parsed.protocol)) throw new TypeError('URL 协议不允许');
  if (parsed.username || parsed.password) throw new TypeError('URL 不得包含身份信息');
  return parsed.toString();
}

function assertMaxBytes(value, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new TypeError('大小上限无效');
  const bytes = Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value ?? null), 'utf8');
  if (bytes > maxBytes) throw new RangeError('内容大小超出限制（' + bytes + ' > ' + maxBytes + ' 字节）');
  return bytes;
}

function assertEnum(value, allowedValues) {
  if (!Array.isArray(allowedValues) || !allowedValues.includes(value)) throw new TypeError('枚举值无效：' + String(value));
  return value;
}

function validateArgs(validators, handler) {
  if (!Array.isArray(validators) || typeof handler !== 'function') throw new TypeError('IPC 校验器配置无效');
  return async (event, ...args) => {
    const validated = args.map((value, index) => validators[index] ? validators[index](value) : value);
    return handler(event, ...validated);
  };
}

function validateArgsAsResult(validators, handler, options = {}) {
  if (!Array.isArray(validators) || typeof handler !== 'function') throw new TypeError('IPC 校验器配置无效');
  const failureMessage = String(options.failureMessage || '操作失败');
  return async (event, ...args) => {
    try {
      const validated = args.map((value, index) => validators[index] ? validators[index](value) : value);
      return await handler(event, ...validated);
    } catch (error) {
      if (typeof options.onError === 'function') options.onError(error, args);
      return { success: false, message: failureMessage };
    }
  };
}

module.exports = { assertSafePath, assertSafeUrl, assertMaxBytes, assertEnum, validateArgs, validateArgsAsResult };
