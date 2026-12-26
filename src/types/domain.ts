export type UserRole =
  | 'factory_owner'
  | 'designer'
  | 'production_recorder'
  | 'quality_supervisor'
  | 'warehouse_clerk';

export type AreaUnit = 'sq.ft' | 'sq.m';

export type DesignStatus = 'draft' | 'pending_review' | 'approved' | 'rejected' | 'archived';

export type TileGrade = 'Premium (A)' | 'Standard (B)' | 'Commercial (C)';

export type OrderStatus =
  | 'draft'
  | 'confirmed'
  | 'batch_planned'
  | 'in_production'
  | 'ready_for_dispatch'
  | 'partially_dispatched'
  | 'dispatched'
  | 'on_hold'
  | 'cancelled'
  | 'archived';

export type OrderPriority = 'low' | 'normal' | 'high' | 'urgent';

export type BatchStage =
  | 'planned'
  | 'material_issued'
  | 'formed'
  | 'recorded'
  | 'inspection_pending'
  | 'completed'
  | 'on_hold'
  | 'cancelled';

export type InspectionStatus = 'pending' | 'approved' | 'held' | 'rejected' | 'rework_required';

export type StockStatus = 'available' | 'reserved' | 'partially_reserved' | 'held' | 'depleted';

export type DispatchStatus = 'draft' | 'scheduled' | 'dispatched' | 'partially_delivered' | 'delivered' | 'returned' | 'cancelled';

export type ReturnDisposition = 'none' | 'restocked' | 'held' | 'scrapped';

export type PaymentMethod = 'NEFT / RTGS (Demo)' | 'Cheque (Demo)' | 'UPI (Demo)' | 'Cash Entry (Demo)';

export interface BaseRecord {
  id: string;
  refCode: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  archived?: boolean;
  notes?: string;
}

export interface DesignRevision {
  revision: string;
  date: string;
  author: string;
  changeSummary: string;
  sellingPricePerSqFt: number;
  boxCoverageSqFt: number;
  piecesPerBox: number;
}

export type PatternMotif =
  | 'marble-vein'
  | 'terracotta-geo'
  | 'travertine-linear'
  | 'slate-textured'
  | 'zellige-mosaic'
  | 'porcelain-speckle'
  | 'sandstone-wave'
  | 'basalt-grid';

export interface DesignProduct extends BaseRecord {
  designCode: string;
  name: string;
  sku: string;
  tileType: string;
  size: string;
  finish: string;
  colour: string;
  colourHex: string;
  accentHex: string;
  motif: PatternMotif;
  patternImageUrl?: string; // local data URL if uploaded
  boxCoverageSqFt: number;
  piecesPerBox: number;
  sellingPricePerSqFt: number; // INR
  estimatedUnitCostPerSqFt: number; // INR for demo margin report
  revision: string;
  status: DesignStatus;
  approvedBy?: string;
  approvedAt?: string;
  revisions: DesignRevision[];
  collectionTag?: string;
}

export interface BuyerDistributor extends BaseRecord {
  name: string;
  city: string;
  state: string;
  contactPerson: string;
  phone: string;
  email: string;
  creditLimitInr: number;
  tier: 'Regional Hub' | 'Showroom Partner' | 'Project Dealer';
  status: 'active' | 'inactive';
}

export interface MaterialLot extends BaseRecord {
  lotCode: string;
  materialName: string;
  category: 'Base Body Mix (Label)' | 'Surface Glaze (Label)' | 'Pigment Shade (Label)' | 'Packing Carton';
  supplierLabel: string;
  unit: 'kg' | 'litres' | 'cartons' | 'units';
  suppliedQty: number;
  issuedQty: number;
  remainingQty: number;
  receivedDate: string;
  status: 'active' | 'low' | 'exhausted' | 'held';
}

export interface ProductionOrder extends BaseRecord {
  buyerId: string;
  designId: string;
  /** Snapshot preserved at order creation */
  skuSnapshot: string;
  designNameSnapshot: string;
  sizeSnapshot: string;
  finishSnapshot: string;
  boxCoverageSnapshot: number;
  piecesPerBoxSnapshot: number;
  grade: TileGrade;
  requestedAreaSqFt: number;
  requiredBoxes: number;
  requiredPieces: number;
  allocatedCoverageSqFt: number;
  reservedBoxes: number;
  dispatchedBoxes: number;
  plannedBatchId?: string;
  dueDate: string;
  priority: OrderPriority;
  quoteRatePerSqFt: number;
  estimatedOrderValueInr: number;
  status: OrderStatus;
  orderDate: string;
}

export interface MaterialIssueEntry {
  id: string;
  materialLotId: string;
  lotCodeSnapshot: string;
  materialNameSnapshot: string;
  unit: string;
  suppliedQtyAtEntry: number;
  issuedQty: number;
  entryDate: string;
}

export interface ProductionBatch extends BaseRecord {
  batchCode: string;
  designId: string;
  orderId?: string;
  skuSnapshot: string;
  designNameSnapshot: string;
  materialLotId: string;
  suppliedQty: number;
  issuedQty: number;
  materialIssues: MaterialIssueEntry[];
  plannedOutputPieces: number;
  actualOutputPieces: number;
  piecesPerBoxSnapshot: number;
  boxCoverageSnapshot: number;
  operatorName: string;
  shiftLabel: string;
  batchDate: string;
  expectedCompletionDate: string;
  stage: BatchStage;
  branchId: string;
  inspectedPieces: number;
  acceptedPieces: number;
  rejectedPieces: number;
  packedPieces: number;
}

export interface InspectionGradeEntry {
  grade: TileGrade;
  acceptedPieces: number;
}

export interface InspectionRecord extends BaseRecord {
  batchId: string;
  batchCodeSnapshot: string;
  designId: string;
  skuSnapshot: string;
  inspectionDate: string;
  inspectedPieces: number;
  grades: InspectionGradeEntry[];
  rejectedPieces: number;
  reworkPieces: number;
  rejectReason: string;
  reviewerName: string;
  status: InspectionStatus;
  /** Manual record label only — never a safety/compliance certification */
  visualCheckLabel: string;
  shadeGroupLabel: string;
  postedToPacking: boolean;
}

export interface StockLot extends BaseRecord {
  batchId: string;
  batchCodeSnapshot: string;
  inspectionId: string;
  designId: string;
  skuSnapshot: string;
  designNameSnapshot: string;
  grade: TileGrade;
  piecesPerBox: number;
  boxCoverageSqFt: number;
  totalPackedPieces: number;
  packedBoxes: number;
  loosePieces: number;
  reservedBoxes: number;
  dispatchedBoxes: number;
  availableBoxes: number;
  totalCoverageSqFt: number;
  availableCoverageSqFt: number;
  palletCode: string;
  locationCode: string;
  shadeGroupLabel: string;
  packedDate: string;
  packedBy: string;
  status: StockStatus;
}

export interface PaymentEntry {
  id: string;
  date: string;
  amountInr: number;
  method: PaymentMethod;
  referenceNote: string;
  recordedBy: string;
}

export interface ReturnEntry {
  id: string;
  date: string;
  boxes: number;
  reason: string;
  disposition: ReturnDisposition;
  creditAmountInr: number;
  recordedBy: string;
}

export interface DispatchRecord extends BaseRecord {
  buyerId: string;
  orderId: string;
  stockLotId: string;
  designId: string;
  skuSnapshot: string;
  gradeSnapshot: TileGrade;
  boxes: number;
  boxCoverageSnapshot: number;
  coverageSqFt: number;
  ratePerSqFt: number;
  estimatedUnitCostPerSqFt: number;
  grossAmountInr: number;
  discountPercent: number;
  netAmountInr: number;
  costAmountInr: number;
  grossMarginInr: number;
  dispatchDate: string;
  expectedDeliveryDate: string;
  vehicleLabel: string;
  invoiceNo: string;
  invoiceStatus: 'draft' | 'posted' | 'partially_paid' | 'paid' | 'credited' | 'voided';
  payments: PaymentEntry[];
  paidAmountInr: number;
  returns: ReturnEntry[];
  returnedBoxes: number;
  returnedCreditInr: number;
  balanceDueInr: number;
  status: DispatchStatus;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  module: string;
  action: string;
  entityRef: string;
  entityPath?: string;
  summary: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
}

export interface AppComment {
  id: string;
  entityType: 'design' | 'order' | 'batch' | 'inspection' | 'stock' | 'dispatch';
  entityId: string;
  author: string;
  role: UserRole;
  timestamp: string;
  message: string;
}

export interface BranchSite {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  type: 'Manufacturing Unit' | 'Packing Yard' | 'Regional Depot';
}

export interface DictionaryConfig {
  tileTypes: string[];
  sizes: string[];
  finishes: string[];
  colours: { name: string; hex: string }[];
  rejectReasons: string[];
  warehouseLocations: string[];
  shiftLabels: string[];
  shadeGroups: string[];
}

export interface NumberingFormatConfig {
  designPrefix: string;
  orderPrefix: string;
  batchPrefix: string;
  inspectionPrefix: string;
  stockPrefix: string;
  dispatchPrefix: string;
  invoicePrefix: string;
}

export interface BusinessProfile {
  companyName: string;
  unitLabel: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstLabelDemo: string;
  website: string;
  invoiceFooterNote: string;
}

export interface WorkflowRules {
  requireDesignApprovalBeforeOrder: boolean;
  enforceStrictReconciliation: boolean;
  allowPartialDispatch: boolean;
  defaultDisplayUnit: AreaUnit;
  currencySymbol: string;
  currencyCode: string;
  maxAllowedRejectPctWarning: number;
  workingHoursLabel: string;
  workingDaysLabel: string;
  autoNotifyExceptions: boolean;
}

export interface AppSettings {
  businessProfile: BusinessProfile;
  branches: BranchSite[];
  dictionaries: DictionaryConfig;
  numbering: NumberingFormatConfig;
  rules: WorkflowRules;
  theme: 'light' | 'dark';
  sidebarCollapsed: boolean;
}

export interface AppDatabase {
  schemaVersion: number;
  lastSeededAt: string;
  activeRole: UserRole;
  activeUserName: string;
  settings: AppSettings;
  designs: DesignProduct[];
  buyers: BuyerDistributor[];
  materialLots: MaterialLot[];
  orders: ProductionOrder[];
  batches: ProductionBatch[];
  inspections: InspectionRecord[];
  stockLots: StockLot[];
  dispatches: DispatchRecord[];
  activities: ActivityLogEntry[];
  comments: AppComment[];
  dismissedNotificationIds: string[];
}

export interface PermissionSet {
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canApprove: boolean;
  canArchive: boolean;
  canExport: boolean;
  canConfigure: boolean;
}

export type ModuleKey =
  | 'dashboard'
  | 'catalogue'
  | 'orders'
  | 'batches'
  | 'inspections'
  | 'stock'
  | 'dispatch'
  | 'reports'
  | 'settings';
