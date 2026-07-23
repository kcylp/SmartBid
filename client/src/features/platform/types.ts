export type PlatformSubjectType = 'admin' | 'company-admin' | 'user';

export interface PlatformSession {
  token: string;
  subjectType: PlatformSubjectType;
  subjectId: string;
  displayName: string;
  role?: string;
  companyId?: string;
  companyName?: string;
  companyShortName?: string;
  departmentId?: string | null;
  expiresAt?: string;
}

export type PlatformCompanyStatus = 'active' | 'disabled';

export interface PlatformCompany {
  company_id: string;
  full_name: string;
  short_name: string;
  status: PlatformCompanyStatus;
  user_capacity: number;
  created_at: string;
  updated_at: string;
}

export interface PlatformDepartment {
  department_id: string;
  company_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export type PlatformUserRole = 'user' | 'company-admin';

export interface PlatformUser {
  user_id: string;
  company_id: string;
  department_id: string | null;
  username: string;
  display_name: string;
  role: PlatformUserRole;
  status: PlatformCompanyStatus;
  created_at: string;
  updated_at: string;
}

export interface PlatformEntitlement {
  features: string[];
  capacity: Record<string, number>;
  expiresAt: string | null;
  active: boolean;
}

export interface PlatformEntitlementCheck {
  allowed: boolean;
  reason?: string;
  entitlement: PlatformEntitlement;
}

export interface PlatformEntitlementRecord {
  entitlement_id: string;
  target_type: string;
  target_id: string;
  expires_at: string | null;
  features_json: string;
  capacity_json: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformBrandConfig {
  company_id?: string;
  full_name: string;
  short_name: string;
  product_name: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  logo_path: string;
  footer_text: string;
  modules: Record<string, boolean>;
  updated_at?: string;
}

export interface PlatformCreateCompanyPayload {
  full_name: string;
  short_name?: string;
  user_capacity?: number;
}

export interface PlatformCreateUserPayload {
  company_id: string;
  department_id?: string | null;
  username: string;
  password: string;
  display_name?: string;
  role?: PlatformUserRole;
}
