const packageJson = require('../../package.json');

function createPermanentStatus(app) {
  const version = typeof app?.getVersion === 'function' ? String(app.getVersion() || '') : String(packageJson.version || '');
  return {
    status: 'active',
    plan: 'enterprise_permanent',
    expiresAt: '',
    licenseExpiresAt: '',
    licenseStatus: 'active',
    activationMode: 'permanent_local',
    sourceTrusted: true,
    sourceTrustedText: 'true',
    untrustedReason: '',
    machineFingerprintHash: '',
    fingerprintVersion: 'permanent-local-v1',
    buildTrusted: true,
    buildChanged: false,
    buildId: `local-${version || '1.0.0'}`,
    keyId: 'kcylp-local-permanent',
    lastCheckedAt: new Date().toISOString(),
    config: {
      freeLicenseDays: 0,
      expirePopupEnabled: false,
      expirePopupDismissible: true,
    },
  };
}

function createLicenseService({ app }) {
  const status = createPermanentStatus(app);
  const activationResult = {
    success: true,
    message: '当前版本为永久本地授权，无需导入或激活授权文件。',
    status,
  };

  return {
    getLicenseFilePath() {
      return '';
    },
    getBuildAttestation() {
      return {
        productName: packageJson.build?.productName || '中信重工开诚智能投标专用',
        version: packageJson.version || '1.0.0',
        channel: 'local-permanent',
      };
    },
    async getStatus() {
      return status;
    },
    async refresh() {
      return status;
    },
    async importOfflineFile() {
      return activationResult;
    },
    async activateOfflineCode() {
      return activationResult;
    },
    async refreshOnStartup() {
      return status;
    },
    getCurrentStatus() {
      return status;
    },
  };
}

module.exports = {
  createLicenseService,
};