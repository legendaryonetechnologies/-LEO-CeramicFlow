import { ModuleKey, PermissionSet, UserRole } from '../types/domain';

export interface RoleMeta {
  id: UserRole;
  label: string;
  defaultName: string;
  description: string;
  badgeColor: string;
}

export const ROLE_LIST: RoleMeta[] = [
  {
    id: 'factory_owner',
    label: 'Factory Owner',
    defaultName: 'Rajeshwari Sundaram',
    description: 'Full demonstration access across all modules, approvals, reports and settings.',
    badgeColor: 'bg-[#14213d] text-white',
  },
  {
    id: 'designer',
    label: 'Designer',
    defaultName: 'Kavitha Murugesan',
    description: 'Manages design catalogue, revisions, swatches and views order demand.',
    badgeColor: 'bg-[#c2593f] text-white',
  },
  {
    id: 'production_recorder',
    label: 'Production Recorder',
    defaultName: 'Senthil Kumar',
    description: 'Plans batches, records material issues and logs manual batch outputs.',
    badgeColor: 'bg-[#2d7d6a] text-white',
  },
  {
    id: 'quality_supervisor',
    label: 'Quality Supervisor',
    defaultName: 'Meenakshi Balasubramanian',
    description: 'Logs visual inspection records, grade splits, holds and approvals.',
    badgeColor: 'bg-[#b7791f] text-white',
  },
  {
    id: 'warehouse_clerk',
    label: 'Warehouse Clerk',
    defaultName: 'Aravindh Natarajan',
    description: 'Manages packing pallets, stock locations, allocations and distributor dispatch.',
    badgeColor: 'bg-[#334a78] text-white',
  },
];

export function getRoleMeta(role: UserRole): RoleMeta {
  return ROLE_LIST.find((r) => r.id === role) ?? ROLE_LIST[0];
}

const ALL: PermissionSet = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canApprove: true,
  canArchive: true,
  canExport: true,
  canConfigure: true,
};

const READ_ONLY: PermissionSet = {
  canRead: true,
  canCreate: false,
  canUpdate: false,
  canApprove: false,
  canArchive: false,
  canExport: true,
  canConfigure: false,
};

const CRUD_NO_APPROVE: PermissionSet = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canApprove: false,
  canArchive: false,
  canExport: true,
  canConfigure: false,
};

const CRUD_APPROVE: PermissionSet = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canApprove: true,
  canArchive: false,
  canExport: true,
  canConfigure: false,
};

const MATRIX: Record<UserRole, Record<ModuleKey, PermissionSet>> = {
  factory_owner: {
    dashboard: ALL,
    catalogue: ALL,
    orders: ALL,
    batches: ALL,
    inspections: ALL,
    stock: ALL,
    dispatch: ALL,
    reports: ALL,
    settings: ALL,
  },
  designer: {
    dashboard: READ_ONLY,
    catalogue: CRUD_NO_APPROVE,
    orders: READ_ONLY,
    batches: READ_ONLY,
    inspections: READ_ONLY,
    stock: READ_ONLY,
    dispatch: { ...READ_ONLY, canExport: false },
    reports: READ_ONLY,
    settings: { ...READ_ONLY, canConfigure: false },
  },
  production_recorder: {
    dashboard: READ_ONLY,
    catalogue: READ_ONLY,
    orders: CRUD_NO_APPROVE,
    batches: CRUD_NO_APPROVE,
    inspections: READ_ONLY,
    stock: READ_ONLY,
    dispatch: { ...READ_ONLY, canExport: false },
    reports: READ_ONLY,
    settings: { ...READ_ONLY, canConfigure: false },
  },
  quality_supervisor: {
    dashboard: READ_ONLY,
    catalogue: { ...READ_ONLY, canApprove: true },
    orders: READ_ONLY,
    batches: READ_ONLY,
    inspections: CRUD_APPROVE,
    stock: { ...READ_ONLY, canUpdate: true },
    dispatch: READ_ONLY,
    reports: READ_ONLY,
    settings: { ...READ_ONLY, canConfigure: false },
  },
  warehouse_clerk: {
    dashboard: READ_ONLY,
    catalogue: READ_ONLY,
    orders: READ_ONLY,
    batches: READ_ONLY,
    inspections: READ_ONLY,
    stock: CRUD_NO_APPROVE,
    dispatch: CRUD_NO_APPROVE,
    reports: READ_ONLY,
    settings: { ...READ_ONLY, canConfigure: false },
  },
};

export function getPermissions(role: UserRole, module: ModuleKey): PermissionSet {
  return MATRIX[role]?.[module] ?? READ_ONLY;
}
