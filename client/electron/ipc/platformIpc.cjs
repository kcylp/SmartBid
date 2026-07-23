const { ipcMain } = require('electron');

function registerPlatformIpc({ authService, entitlementService, brandService, userAdminService }) {
  // 登录与会话
  ipcMain.handle('tenant:login', (_event, payload) => authService.login(payload || {}));
  ipcMain.handle('tenant:logout', (_event, token) => authService.logout(token));
  ipcMain.handle('tenant:validate-session', (_event, token) => authService.validateSession(token));
  ipcMain.handle('tenant:has-admin', () => authService.hasAdmin());
  ipcMain.handle('tenant:ensure-default-admin', (_event, payload) => authService.ensureDefaultAdmin(payload || {}));
  ipcMain.handle('tenant:reset-admin-password', (_event, payload) => authService.resetAdminPassword(payload || {}));

  // 授权
  ipcMain.handle('tenant:check-entitlement', (_event, payload) => entitlementService.check(payload || {}));
  ipcMain.handle('tenant:get-entitlement', (_event, payload) => entitlementService.getEffective(payload || {}));
  ipcMain.handle('tenant:grant-entitlement', (_event, payload) => entitlementService.grant(payload || {}));
  ipcMain.handle('tenant:revoke-entitlement', (_event, id) => entitlementService.revoke(id));
  ipcMain.handle('tenant:list-entitlements', (_event, targetType, targetId) => entitlementService.listFor(targetType, targetId));

  // 品牌
  ipcMain.handle('tenant:get-brand', (_event, companyId) => brandService.getBrand(companyId));
  ipcMain.handle('tenant:upsert-brand', (_event, companyId, patch) => brandService.upsertBrand(companyId, patch || {}));
  ipcMain.handle('tenant:get-default-brand', () => brandService.getDefaultBrand());

  // 公司
  ipcMain.handle('tenant:list-companies', () => userAdminService.listCompanies());
  ipcMain.handle('tenant:get-company', (_event, id) => userAdminService.getCompany(id));
  ipcMain.handle('tenant:create-company', (_event, payload) => userAdminService.createCompany(payload || {}));
  ipcMain.handle('tenant:update-company', (_event, id, patch) => userAdminService.updateCompany(id, patch || {}));
  ipcMain.handle('tenant:delete-company', (_event, id) => userAdminService.deleteCompany(id));

  // 部门
  ipcMain.handle('tenant:list-departments', (_event, companyId) => userAdminService.listDepartments(companyId));
  ipcMain.handle('tenant:create-department', (_event, payload) => userAdminService.createDepartment(payload || {}));
  ipcMain.handle('tenant:delete-department', (_event, id) => userAdminService.deleteDepartment(id));

  // 用户
  ipcMain.handle('tenant:list-users', (_event, companyId) => userAdminService.listUsers(companyId));
  ipcMain.handle('tenant:create-user', (_event, payload) => userAdminService.createUser(payload || {}));
  ipcMain.handle('tenant:update-user', (_event, id, patch) => userAdminService.updateUser(id, patch || {}));
  ipcMain.handle('tenant:delete-user', (_event, id) => userAdminService.deleteUser(id));
}

module.exports = { registerPlatformIpc };
