export interface School {
  id: string;
  company_id: number | string;
  name: string;
  code: string;
  main_branch_id?: number | string;
  status: 'Active' | 'Inactive' | 'Suspended' | 'UnderConstruction';
  settings?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string;
  
  // Relationships
  company?: {
    id: string;
    name: string;
    code: string;
  };
  main_branch?: {
    id: string;
    name: string;
    code: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    pincode?: string;
    phone?: string;
    email?: string;
    website?: string;
    principal_name?: string;
    principal_contact?: string;
    principal_email?: string;
  };
  branches?: {
    id: string;
    name: string;
    code: string;
  }[];
  admin_user?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone?: string;
    role: string;
  };
  branch_admin?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone?: string;
    role: string;
  };
  
  // Stats
  branches_count?: number;
  active_branches_count?: number;
  total_students?: number;
  total_teachers?: number;
}

export interface BranchPermissionRow {
  id: string;
  school_id: string;
  branch_id: string;
  campus_name: string;
  campus_code: string;
  company_name?: string;
  branch_name: string;
  branch_code: string;
  enabled_count: number;
  disabled_count: number;
  total_count: number;
  status?: string;
}

export interface BranchPermissionItem {
  id: string | number;
  name: string;
  slug: string;
  action?: string;
  description?: string;
  module?: string;
  module_name?: string;
  module_icon?: string;
  enabled: boolean;
}

export interface BranchPermissionAccess {
  school?: { id: string; name: string; code: string };
  branch: { id: string; name: string; code: string; school_id?: string; status?: string };
  company?: { id: string; name: string; code: string };
  permissions: BranchPermissionItem[];
  enabled_permissions: Record<string, boolean>;
  enabled_features: Record<string, boolean>;
}

export interface Company {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  tax_id?: string;
  website?: string;
  status: 'Active' | 'Inactive' | 'Suspended';
  settings?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
  
  // Stats
  schools_count?: number;
  active_schools_count?: number;
}

