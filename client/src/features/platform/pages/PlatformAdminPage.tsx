import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConfirm, useToast } from '../../../shared/ui';
import type {
  PlatformBrandConfig,
  PlatformCompany,
  PlatformDepartment,
  PlatformEntitlementRecord,
  PlatformUserRole,
  PlatformUser,
} from '../types';

type Tab = 'companies' | 'departments' | 'users' | 'entitlements' | 'brand';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'companies', label: '公司' },
  { id: 'departments', label: '部门' },
  { id: 'users', label: '用户' },
  { id: 'entitlements', label: '授权' },
  { id: 'brand', label: '品牌' },
];

/** 品牌模块开关可选清单（键对应 menuConfig 顶层组） */
const MODULE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'bid-generation', label: '标书生成' },
  { id: 'template-settings', label: '模版设置' },
  { id: 'knowledge-base', label: '知识库' },
  { id: 'bid-check', label: '标书检查' },
  { id: 'bid-opportunity', label: '投标机会' },
];

const EMPTY_COMPANY_FORM = { full_name: '', short_name: '', user_capacity: 100 };
const EMPTY_USER_FORM = { username: '', password: '', display_name: '', role: 'user' as PlatformUserRole, department_id: '' };
const EMPTY_DEPT_FORM = { name: '' };

function PlatformAdminPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('companies');
  const [companies, setCompanies] = useState<PlatformCompany[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [loadingList, setLoadingList] = useState(false);

  const reloadCompanies = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await window.citichic!.tenant.listCompanies();
      setCompanies(list);
      if (!selectedCompanyId && list.length > 0) {
        setSelectedCompanyId(list[0].company_id);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载公司列表失败', 'error');
    } finally {
      setLoadingList(false);
    }
  }, [selectedCompanyId, showToast]);

  useEffect(() => {
    void reloadCompanies();
  }, [reloadCompanies]);

  return (
    <div className="page-stack">
      <section className="panel platform-admin">
        <div className="platform-admin-header">
          <div>
            <h2>平台管理控制台</h2>
            <p>管理部门、用户、功能授权与品牌配置。该入口仅超级管理员可见。</p>
          </div>
        </div>

        <div className="platform-admin-tabs" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`platform-admin-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loadingList ? (
          <div className="platform-admin-empty">加载中…</div>
        ) : (
          <>
            {tab === 'companies' && (
              <CompaniesTab
                companies={companies}
                selectedCompanyId={selectedCompanyId}
                onSelect={setSelectedCompanyId}
                reload={reloadCompanies}
              />
            )}
            {tab === 'departments' && (
              <DepartmentsTab companyId={selectedCompanyId} companies={companies} />
            )}
            {tab === 'users' && (
              <UsersTab companyId={selectedCompanyId} companies={companies} />
            )}
            {tab === 'entitlements' && <EntitlementsTab companies={companies} />}
            {tab === 'brand' && <BrandTab companyId={selectedCompanyId} companies={companies} />}
          </>
        )}
      </section>
    </div>
  );
}

export default PlatformAdminPage;

/* ---------------- 公司 ---------------- */

interface CompaniesTabProps {
  companies: PlatformCompany[];
  selectedCompanyId: string;
  onSelect: (id: string) => void;
  reload: () => Promise<void>;
}

function CompaniesTab({ companies, selectedCompanyId, onSelect, reload }: CompaniesTabProps) {
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_COMPANY_FORM);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!form.full_name.trim()) {
      showToast('请填写公司全称', 'error');
      return;
    }
    setBusy(true);
    try {
      await window.citichic!.tenant.createCompany({
        full_name: form.full_name.trim(),
        short_name: form.short_name.trim() || undefined,
        user_capacity: Number(form.user_capacity) || 100,
      });
      showToast('公司已创建', 'success');
      setForm(EMPTY_COMPANY_FORM);
      setCreating(false);
      await reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '创建公司失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (company: PlatformCompany) => {
    const next = company.status === 'active' ? 'disabled' : 'active';
    try {
      await window.citichic!.tenant.updateCompany(company.company_id, { status: next });
      showToast(next === 'active' ? '已启用' : '已停用', 'success');
      await reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '更新状态失败', 'error');
    }
  };

  const remove = async (company: PlatformCompany) => {
    if (!(await confirm({ message: `确认删除公司「${company.full_name}」？该操作会级联清除其部门、用户与授权，不可恢复。`, tone: 'danger', confirmLabel: '删除' }))) return;
    try {
      await window.citichic!.tenant.deleteCompany(company.company_id);
      showToast('公司已删除', 'success');
      await reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除公司失败', 'error');
    }
  };

  return (
    <>
      <div className="platform-admin-toolbar">
        <span>共 {companies.length} 家公司</span>
        <button type="button" className="platform-admin-action" onClick={() => setCreating((value) => !value)}>
          {creating ? '收起新建' : '新建公司'}
        </button>
      </div>

      {creating && (
        <div className="platform-form-card">
          <h3>新建公司</h3>
          <div className="platform-form-grid">
            <label className="platform-field platform-field--full">
              <span>公司全称 *</span>
              <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="如：中信重工开诚智能装备有限公司" />
            </label>
            <label className="platform-field">
              <span>公司简称</span>
              <input value={form.short_name} onChange={(e) => setForm({ ...form, short_name: e.target.value })} placeholder="如：中信重工" />
            </label>
            <label className="platform-field">
              <span>用户容量上限</span>
              <input type="number" min={1} value={form.user_capacity} onChange={(e) => setForm({ ...form, user_capacity: Number(e.target.value) })} />
            </label>
          </div>
          <div className="platform-form-actions">
            <button type="button" className="platform-admin-row-btn" onClick={() => setCreating(false)}>取消</button>
            <button type="button" className="platform-admin-row-btn platform-admin-row-btn--primary" disabled={busy} onClick={submit}>
              {busy ? '创建中…' : '创建'}
            </button>
          </div>
        </div>
      )}

      {companies.length === 0 ? (
        <div className="platform-admin-empty">暂无公司，请新建。</div>
      ) : (
        <table className="platform-admin-table">
          <thead>
            <tr>
              <th>公司全称</th>
              <th>简称</th>
              <th>状态</th>
              <th>用户容量</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((company) => (
              <tr key={company.company_id}>
                <td>{company.full_name}</td>
                <td>{company.short_name || '—'}</td>
                <td>
                  <span className={`platform-status-pill platform-status-pill--${company.status}`}>
                    {company.status === 'active' ? '启用' : '停用'}
                  </span>
                </td>
                <td>{company.user_capacity}</td>
                <td className="col-actions">
                  <button type="button" className="platform-admin-row-btn" onClick={() => onSelect(company.company_id)}>
                    {selectedCompanyId === company.company_id ? '已选' : '选择'}
                  </button>
                  <button type="button" className="platform-admin-row-btn" onClick={() => toggleStatus(company)}>
                    {company.status === 'active' ? '停用' : '启用'}
                  </button>
                  <button type="button" className="platform-admin-row-btn platform-admin-row-btn--danger" onClick={() => remove(company)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ---------------- 部门 ---------------- */

interface DepartmentsTabProps {
  companyId: string;
  companies: PlatformCompany[];
}

function DepartmentsTab({ companyId, companies }: DepartmentsTabProps) {
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [departments, setDepartments] = useState<PlatformDepartment[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(EMPTY_DEPT_FORM);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      setDepartments(await window.citichic!.tenant.listDepartments(companyId));
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载部门失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [companyId, showToast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const submit = async () => {
    if (!form.name.trim()) {
      showToast('请填写部门名称', 'error');
      return;
    }
    setBusy(true);
    try {
      await window.citichic!.tenant.createDepartment({ company_id: companyId, name: form.name.trim() });
      setForm(EMPTY_DEPT_FORM);
      await reload();
      showToast('部门已创建', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '创建部门失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (dept: PlatformDepartment) => {
    if (!(await confirm({ message: `确认删除部门「${dept.name}」？`, tone: 'danger', confirmLabel: '删除' }))) return;
    try {
      await window.citichic!.tenant.deleteDepartment(dept.department_id);
      await reload();
      showToast('部门已删除', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除部门失败', 'error');
    }
  };

  if (!companyId) {
    return <div className="platform-admin-empty">请先在「公司」标签选择一家公司。</div>;
  }
  const companyName = companies.find((c) => c.company_id === companyId)?.full_name || companyId;

  return (
    <>
      <div className="platform-admin-toolbar">
        <span>{companyName} · 共 {departments.length} 个部门</span>
      </div>
      <div className="platform-form-card">
        <h3>新建部门</h3>
        <div className="platform-form-grid">
          <label className="platform-field platform-field--full">
            <span>部门名称</span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="如：自动化技术部" />
          </label>
        </div>
        <div className="platform-form-actions">
          <button type="button" className="platform-admin-row-btn platform-admin-row-btn--primary" disabled={busy} onClick={submit}>
            {busy ? '创建中…' : '创建部门'}
          </button>
        </div>
      </div>
      {loading ? (
        <div className="platform-admin-empty">加载中…</div>
      ) : departments.length === 0 ? (
        <div className="platform-admin-empty">该公司暂无部门。</div>
      ) : (
        <table className="platform-admin-table">
          <thead>
            <tr>
              <th>部门名称</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {departments.map((dept) => (
              <tr key={dept.department_id}>
                <td>{dept.name}</td>
                <td>{dept.created_at?.slice(0, 10) || '—'}</td>
                <td className="col-actions">
                  <button type="button" className="platform-admin-row-btn platform-admin-row-btn--danger" onClick={() => remove(dept)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ---------------- 用户 ---------------- */

interface UsersTabProps {
  companyId: string;
  companies: PlatformCompany[];
}

function UsersTab({ companyId, companies }: UsersTabProps) {
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [departments, setDepartments] = useState<PlatformDepartment[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(EMPTY_USER_FORM);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const [u, d] = await Promise.all([
        window.citichic!.tenant.listUsers(companyId),
        window.citichic!.tenant.listDepartments(companyId),
      ]);
      setUsers(u);
      setDepartments(d);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载用户失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [companyId, showToast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const submit = async () => {
    if (!form.username.trim() || !form.password) {
      showToast('请填写用户名与初始密码', 'error');
      return;
    }
    setBusy(true);
    try {
      await window.citichic!.tenant.createUser({
        company_id: companyId,
        username: form.username.trim(),
        password: form.password,
        display_name: form.display_name.trim() || undefined,
        role: form.role,
        department_id: form.department_id || null,
      });
      setForm(EMPTY_USER_FORM);
      await reload();
      showToast('用户已创建', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '创建用户失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const patchUser = async (user: PlatformUser, patch: Partial<PlatformUser>) => {
    try {
      await window.citichic!.tenant.updateUser(user.user_id, patch);
      await reload();
      showToast('已更新', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '更新失败', 'error');
    }
  };

  const remove = async (user: PlatformUser) => {
    if (!(await confirm({ message: `确认删除用户「${user.display_name || user.username}」？`, tone: 'danger', confirmLabel: '删除' }))) return;
    try {
      await window.citichic!.tenant.deleteUser(user.user_id);
      await reload();
      showToast('用户已删除', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '删除失败', 'error');
    }
  };

  if (!companyId) {
    return <div className="platform-admin-empty">请先在「公司」标签选择一家公司。</div>;
  }
  const companyName = companies.find((c) => c.company_id === companyId)?.full_name || companyId;

  return (
    <>
      <div className="platform-admin-toolbar">
        <span>{companyName} · 共 {users.length} 名用户</span>
      </div>
      <div className="platform-form-card">
        <h3>新建用户</h3>
        <div className="platform-form-grid">
          <label className="platform-field">
            <span>用户名 *</span>
            <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </label>
          <label className="platform-field">
            <span>显示名称</span>
            <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
          </label>
          <label className="platform-field">
            <span>初始密码 *</span>
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </label>
          <label className="platform-field">
            <span>角色</span>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as PlatformUserRole })}>
              <option value="user">普通用户</option>
              <option value="company-admin">公司管理员</option>
            </select>
          </label>
          <label className="platform-field platform-field--full">
            <span>所属部门</span>
            <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
              <option value="">（未分配）</option>
              {departments.map((dept) => (
                <option key={dept.department_id} value={dept.department_id}>{dept.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="platform-form-actions">
          <button type="button" className="platform-admin-row-btn platform-admin-row-btn--primary" disabled={busy} onClick={submit}>
            {busy ? '创建中…' : '创建用户'}
          </button>
        </div>
      </div>
      {loading ? (
        <div className="platform-admin-empty">加载中…</div>
      ) : users.length === 0 ? (
        <div className="platform-admin-empty">该公司暂无用户。</div>
      ) : (
        <table className="platform-admin-table">
          <thead>
            <tr>
              <th>用户名</th>
              <th>显示名称</th>
              <th>角色</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.user_id}>
                <td>{user.username}</td>
                <td>{user.display_name || '—'}</td>
                <td>{user.role === 'company-admin' ? '公司管理员' : '普通用户'}</td>
                <td>
                  <span className={`platform-status-pill platform-status-pill--${user.status}`}>
                    {user.status === 'active' ? '启用' : '停用'}
                  </span>
                </td>
                <td className="col-actions">
                  <button type="button" className="platform-admin-row-btn" onClick={() => patchUser(user, { status: user.status === 'active' ? 'disabled' : 'active' })}>
                    {user.status === 'active' ? '停用' : '启用'}
                  </button>
                  <button type="button" className="platform-admin-row-btn" onClick={() => patchUser(user, { role: user.role === 'company-admin' ? 'user' : 'company-admin' })}>
                    {user.role === 'company-admin' ? '降为用户' : '升为司管'}
                  </button>
                  <button type="button" className="platform-admin-row-btn platform-admin-row-btn--danger" onClick={() => remove(user)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ---------------- 授权 ---------------- */

function EntitlementsTab({ companies }: { companies: PlatformCompany[] }) {
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [targetType, setTargetType] = useState<'company' | 'user'>('company');
  const [companyId, setCompanyId] = useState('');
  const [username, setUsername] = useState('');
  const [records, setRecords] = useState<PlatformEntitlementRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [features, setFeatures] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [busy, setBusy] = useState(false);

  const targetId = targetType === 'company' ? companyId : username.trim();

  const reload = useCallback(async () => {
    if (!targetId) {
      setRecords([]);
      return;
    }
    setLoading(true);
    try {
      setRecords(await window.citichic!.tenant.listEntitlements(targetType, targetId));
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载授权失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [targetType, targetId, showToast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const grant = async () => {
    if (!targetId) {
      showToast('请先选择授权对象', 'error');
      return;
    }
    setBusy(true);
    try {
      await window.citichic!.tenant.grantEntitlement({
        targetType,
        targetId,
        features: features.split(/[，,\s]+/).map((s) => s.trim()).filter(Boolean),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      });
      setFeatures('');
      setExpiresAt('');
      await reload();
      showToast('授权已下发', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '授权失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (record: PlatformEntitlementRecord) => {
    if (!(await confirm({ message: '确认撤销该授权？', tone: 'danger', confirmLabel: '撤销' }))) return;
    try {
      await window.citichic!.tenant.revokeEntitlement(record.entitlement_id);
      await reload();
      showToast('授权已撤销', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '撤销失败', 'error');
    }
  };

  return (
    <>
      <div className="platform-form-card">
        <h3>授权对象</h3>
        <div className="platform-form-grid">
          <label className="platform-field">
            <span>对象类型</span>
            <select value={targetType} onChange={(e) => setTargetType(e.target.value as 'company' | 'user')}>
              <option value="company">公司</option>
              <option value="user">用户</option>
            </select>
          </label>
          {targetType === 'company' ? (
            <label className="platform-field">
              <span>公司</span>
              <select value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">请选择</option>
                {companies.map((c) => (
                  <option key={c.company_id} value={c.company_id}>{c.full_name}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="platform-field">
              <span>用户名</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="精确用户名" />
            </label>
          )}
          <label className="platform-field">
            <span>功能特性（逗号分隔）</span>
            <input value={features} onChange={(e) => setFeatures(e.target.value)} placeholder="如：bid-generation, knowledge-base" />
          </label>
          <label className="platform-field">
            <span>到期时间（可选）</span>
            <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </label>
        </div>
        <div className="platform-form-actions">
          <button type="button" className="platform-admin-row-btn platform-admin-row-btn--primary" disabled={busy} onClick={grant}>
            {busy ? '下发中…' : '下发授权'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="platform-admin-empty">加载中…</div>
      ) : records.length === 0 ? (
        <div className="platform-admin-empty">该对象暂无显式授权记录（默认继承公司或平台级授权）。</div>
      ) : (
        <table className="platform-admin-table">
          <thead>
            <tr>
              <th>授权对象</th>
              <th>功能特性</th>
              <th>到期时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.entitlement_id}>
                <td>{record.target_type} · {record.target_id}</td>
                <td>{record.features_json || '—'}</td>
                <td>{record.expires_at ? record.expires_at.slice(0, 10) : '长期'}</td>
                <td className="col-actions">
                  <button type="button" className="platform-admin-row-btn platform-admin-row-btn--danger" onClick={() => revoke(record)}>撤销</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ---------------- 品牌 ---------------- */

function BrandTab({ companyId, companies }: { companyId: string; companies: PlatformCompany[] }) {
  const { showToast } = useToast();
  const [brand, setBrand] = useState<PlatformBrandConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setBrand(await window.citichic!.tenant.getBrand(companyId || undefined));
    } catch (error) {
      showToast(error instanceof Error ? error.message : '加载品牌失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [companyId, showToast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const setField = <K extends keyof PlatformBrandConfig>(key: K, value: PlatformBrandConfig[K]) => {
    setBrand((current) => (current ? { ...current, [key]: value } : current));
  };

  const toggleModule = (id: string, enabled: boolean) => {
    setBrand((current) => (current ? { ...current, modules: { ...current.modules, [id]: enabled } } : current));
  };

  const save = async () => {
    if (!brand) return;
    setBusy(true);
    try {
      const patch: Partial<PlatformBrandConfig> = {
        full_name: brand.full_name,
        short_name: brand.short_name,
        product_name: brand.product_name,
        primary_color: brand.primary_color,
        secondary_color: brand.secondary_color,
        accent_color: brand.accent_color,
        logo_path: brand.logo_path,
        footer_text: brand.footer_text,
        modules: brand.modules,
      };
      const saved = await window.citichic!.tenant.upsertBrand(companyId, patch);
      setBrand(saved);
      showToast('品牌配置已保存（下次启动或刷新后生效）', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '保存失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const scopeLabel = useMemo(() => {
    if (!companyId) return '默认品牌（平台级）';
    return companies.find((c) => c.company_id === companyId)?.full_name || companyId;
  }, [companyId, companies]);

  if (loading || !brand) {
    return <div className="platform-admin-empty">加载中…</div>;
  }

  return (
    <>
      <div className="platform-admin-toolbar">
        <span>编辑范围：{scopeLabel}</span>
        {!companyId && <span style={{ color: 'var(--yb-text-muted)' }}>未选择公司时编辑平台默认品牌。</span>}
      </div>
      <div className="platform-form-card">
        <h3>品牌信息</h3>
        <div className="platform-form-grid">
          <label className="platform-field platform-field--full">
            <span>公司全称</span>
            <input value={brand.full_name} onChange={(e) => setField('full_name', e.target.value)} />
          </label>
          <label className="platform-field">
            <span>公司简称</span>
            <input value={brand.short_name} onChange={(e) => setField('short_name', e.target.value)} />
          </label>
          <label className="platform-field">
            <span>产品名称</span>
            <input value={brand.product_name} onChange={(e) => setField('product_name', e.target.value)} />
          </label>
          <label className="platform-field platform-field--full">
            <span>页脚文案</span>
            <input value={brand.footer_text} onChange={(e) => setField('footer_text', e.target.value)} />
          </label>
        </div>
      </div>

      <div className="platform-form-card">
        <h3>品牌配色</h3>
        <div className="platform-form-grid">
          {([
            ['primary_color', '主色'],
            ['secondary_color', '辅色'],
            ['accent_color', '强调色'],
          ] as const).map(([key, label]) => (
            <label key={key} className="platform-field">
              <span>{label}</span>
              <div className="platform-color-row">
                <input type="color" value={brand[key]} onChange={(e) => setField(key, e.target.value)} />
                <input value={brand[key]} onChange={(e) => setField(key, e.target.value)} />
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="platform-form-card">
        <h3>功能模块开关</h3>
        <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--yb-text-muted)' }}>
          关闭的模块对该公司用户隐藏侧边栏入口；未勾选视为开启。
        </p>
        <div className="platform-modules-grid">
          {MODULE_OPTIONS.map((option) => {
            const checked = brand.modules[option.id] !== false;
            return (
              <label key={option.id} className="platform-module-toggle">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => toggleModule(option.id, e.target.checked)}
                />
                {option.label}
              </label>
            );
          })}
        </div>
        <div className="platform-form-actions">
          <button type="button" className="platform-admin-row-btn platform-admin-row-btn--primary" disabled={busy} onClick={save}>
            {busy ? '保存中…' : '保存品牌配置'}
          </button>
        </div>
      </div>
    </>
  );
}
