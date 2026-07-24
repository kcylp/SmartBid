const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerPlatformIpc({ authService, entitlementService, brandService, userAdminService }) {
  // 登录与会话
  ipcMain.handle(IPC_CHANNELS.TENANT_LOGIN, (_event, payload) => authService.login(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_LOGOUT, (_event, token) => authService.logout(token));
  ipcMain.handle(IPC_CHANNELS.TENANT_VALIDATE_SESSION, (_event, token) => authService.validateSession(token));
  ipcMain.handle(IPC_CHANNELS.TENANT_HAS_ADMIN, () => authService.hasAdmin());
  ipcMain.handle(IPC_CHANNELS.TENANT_ENSURE_DEFAULT_ADMIN, (_event, payload) => authService.ensureDefaultAdmin(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_RESET_ADMIN_PASSWORD, (_event, payload) => authService.resetAdminPassword(payload || {}));

  // 授权
  ipcMain.handle(IPC_CHANNELS.TENANT_CHECK_ENTITLEMENT, (_event, payload) => entitlementService.check(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_GET_ENTITLEMENT, (_event, payload) => entitlementService.getEffective(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_GRANT_ENTITLEMENT, (_event, payload) => entitlementService.grant(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_REVOKE_ENTITLEMENT, (_event, id) => entitlementService.revoke(id));
  ipcMain.handle(IPC_CHANNELS.TENANT_LIST_ENTITLEMENTS, (_event, targetType, targetId) => entitlementService.listFor(targetType, targetId));

  // 品牌：标准接口优先，tenant:* 保留兼容旧客户端。
  ipcMain.handle(IPC_CHANNELS.BRAND_GET, (_event, companyId) => brandService.getBrand(companyId));
  ipcMain.handle(IPC_CHANNELS.BRAND_UPDATE, (_event, companyId, patch) => brandService.updateBrand(companyId, patch || {}));
  ipcMain.handle(IPC_CHANNELS.BRAND_RESET, (_event, companyId) => brandService.resetBrand(companyId));
  ipcMain.handle(IPC_CHANNELS.BRAND_PICK_LOGO, (_event, companyId) => brandService.pickLogo(companyId));
  ipcMain.handle(IPC_CHANNELS.TENANT_GET_BRAND, (_event, companyId) => brandService.getBrand(companyId));
  ipcMain.handle(IPC_CHANNELS.TENANT_UPSERT_BRAND, (_event, companyId, patch) => brandService.upsertBrand(companyId, patch || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_GET_DEFAULT_BRAND, () => brandService.getDefaultBrand());

  // 公司
  ipcMain.handle(IPC_CHANNELS.TENANT_LIST_COMPANIES, () => userAdminService.listCompanies());
  ipcMain.handle(IPC_CHANNELS.TENANT_GET_COMPANY, (_event, id) => userAdminService.getCompany(id));
  ipcMain.handle(IPC_CHANNELS.TENANT_CREATE_COMPANY, (_event, payload) => userAdminService.createCompany(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_UPDATE_COMPANY, (_event, id, patch) => userAdminService.updateCompany(id, patch || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_DELETE_COMPANY, (_event, id) => userAdminService.deleteCompany(id));

  // 部门
  ipcMain.handle(IPC_CHANNELS.TENANT_LIST_DEPARTMENTS, (_event, companyId) => userAdminService.listDepartments(companyId));
  ipcMain.handle(IPC_CHANNELS.TENANT_CREATE_DEPARTMENT, (_event, payload) => userAdminService.createDepartment(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_DELETE_DEPARTMENT, (_event, id) => userAdminService.deleteDepartment(id));

  // 用户
  ipcMain.handle(IPC_CHANNELS.TENANT_LIST_USERS, (_event, companyId) => userAdminService.listUsers(companyId));
  ipcMain.handle(IPC_CHANNELS.TENANT_CREATE_USER, (_event, payload) => userAdminService.createUser(payload || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_UPDATE_USER, (_event, id, patch) => userAdminService.updateUser(id, patch || {}));
  ipcMain.handle(IPC_CHANNELS.TENANT_DELETE_USER, (_event, id) => userAdminService.deleteUser(id));
}

module.exports = { registerPlatformIpc };
