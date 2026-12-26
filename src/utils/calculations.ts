import { AreaUnit, DispatchRecord, InspectionRecord, ProductionBatch, StockLot } from '../types/domain';

export const SQFT_PER_SQM = 10.7639;

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function round0(val: number): number {
  return Math.round(val);
}

export function convertArea(value: number, from: AreaUnit, to: AreaUnit): number {
  if (from === to) return round2(value);
  return from === 'sq.ft' ? round2(value / SQFT_PER_SQM) : round2(value * SQFT_PER_SQM);
}

export function sqFtToSqM(sqFt: number): number {
  return round2(sqFt / SQFT_PER_SQM);
}

export function sqMToSqFt(sqM: number): number {
  return round2(sqM * SQFT_PER_SQM);
}

/**
 * Translates requested area (sq.ft) into whole boxes (rounded up so buyer never falls short),
 * required pieces, and actual covered area.
 */
export function calculateOrderQuantities(
  requestedAreaSqFt: number,
  boxCoverageSqFt: number,
  piecesPerBox: number
) {
  const safeCoverage = boxCoverageSqFt > 0 ? boxCoverageSqFt : 1;
  const safePpb = piecesPerBox > 0 ? piecesPerBox : 1;
  const safeArea = Math.max(0, requestedAreaSqFt);
  const requiredBoxes = Math.ceil(safeArea / safeCoverage);
  const requiredPieces = requiredBoxes * safePpb;
  const allocatedCoverageSqFt = round2(requiredBoxes * safeCoverage);
  const excessCoverageSqFt = round2(allocatedCoverageSqFt - safeArea);
  return {
    requiredBoxes,
    requiredPieces,
    allocatedCoverageSqFt,
    excessCoverageSqFt,
  };
}

/**
 * Splits a piece count into full packed boxes and loose pieces.
 */
export function calculatePackingSplit(totalPieces: number, piecesPerBox: number, boxCoverageSqFt: number) {
  const safePpb = piecesPerBox > 0 ? piecesPerBox : 1;
  const safeTotal = Math.max(0, Math.floor(totalPieces));
  const packedBoxes = Math.floor(safeTotal / safePpb);
  const loosePieces = safeTotal % safePpb;
  const boxAreaSqFt = round2(packedBoxes * boxCoverageSqFt);
  const looseAreaSqFt = round2((loosePieces / safePpb) * boxCoverageSqFt);
  const totalCoverageSqFt = round2(boxAreaSqFt + looseAreaSqFt);
  return { packedBoxes, loosePieces, boxAreaSqFt, looseAreaSqFt, totalCoverageSqFt };
}

/**
 * Validates that accepted grades + rejects + rework <= inspected total.
 */
export function calculateInspectionTotals(inspection: Pick<InspectionRecord, 'inspectedPieces' | 'grades' | 'rejectedPieces' | 'reworkPieces'>) {
  const acceptedPieces = inspection.grades.reduce((acc, g) => acc + Math.max(0, g.acceptedPieces), 0);
  const rejectedPieces = Math.max(0, inspection.rejectedPieces);
  const reworkPieces = Math.max(0, inspection.reworkPieces);
  const accountedPieces = acceptedPieces + rejectedPieces + reworkPieces;
  const variancePieces = inspection.inspectedPieces - accountedPieces;
  const isReconciled = variancePieces === 0 && inspection.inspectedPieces > 0;
  const rejectRatePct = inspection.inspectedPieces > 0 ? round2((rejectedPieces / inspection.inspectedPieces) * 100) : 0;
  const yieldRatePct = inspection.inspectedPieces > 0 ? round2((acceptedPieces / inspection.inspectedPieces) * 100) : 0;
  return {
    acceptedPieces,
    rejectedPieces,
    reworkPieces,
    accountedPieces,
    variancePieces,
    isReconciled,
    rejectRatePct,
    yieldRatePct,
  };
}

/**
 * Computes financial totals for a dispatch line with deterministic INR rounding.
 */
export function calculateDispatchFinancials(
  boxes: number,
  boxCoverageSqFt: number,
  ratePerSqFt: number,
  estimatedUnitCostPerSqFt: number,
  discountPercent: number,
  paidAmountInr: number,
  returnedCreditInr: number
) {
  const safeBoxes = Math.max(0, boxes);
  const coverageSqFt = round2(safeBoxes * boxCoverageSqFt);
  const grossAmountInr = round2(coverageSqFt * Math.max(0, ratePerSqFt));
  const boundedDiscount = Math.min(100, Math.max(0, discountPercent));
  const discountAmountInr = round2((grossAmountInr * boundedDiscount) / 100);
  const netAmountInr = round2(grossAmountInr - discountAmountInr);
  const costAmountInr = round2(coverageSqFt * Math.max(0, estimatedUnitCostPerSqFt));
  const grossMarginInr = round2(netAmountInr - costAmountInr);
  const marginPct = netAmountInr > 0 ? round2((grossMarginInr / netAmountInr) * 100) : 0;
  const balanceDueInr = round2(Math.max(0, netAmountInr - returnedCreditInr - paidAmountInr));
  return {
    coverageSqFt,
    grossAmountInr,
    discountAmountInr,
    netAmountInr,
    costAmountInr,
    grossMarginInr,
    marginPct,
    balanceDueInr,
  };
}

export function deriveStockStatus(lot: Pick<StockLot, 'packedBoxes' | 'reservedBoxes' | 'dispatchedBoxes' | 'status'>): StockLot['status'] {
  if (lot.status === 'held') return 'held';
  const available = lot.packedBoxes - lot.reservedBoxes - lot.dispatchedBoxes;
  if (available <= 0 && lot.packedBoxes > 0 && lot.dispatchedBoxes >= lot.packedBoxes) return 'depleted';
  if (available <= 0 && lot.reservedBoxes > 0) return 'reserved';
  if (lot.reservedBoxes > 0) return 'partially_reserved';
  return 'available';
}

export function deriveInvoiceStatus(dispatch: Pick<DispatchRecord, 'netAmountInr' | 'paidAmountInr' | 'returnedCreditInr' | 'invoiceStatus'>): DispatchRecord['invoiceStatus'] {
  if (dispatch.invoiceStatus === 'voided') return 'voided';
  if (dispatch.invoiceStatus === 'draft') return 'draft';
  const netAfterReturns = round2(Math.max(0, dispatch.netAmountInr - dispatch.returnedCreditInr));
  if (dispatch.returnedCreditInr >= dispatch.netAmountInr && dispatch.netAmountInr > 0) return 'credited';
  if (dispatch.paidAmountInr >= netAfterReturns && netAfterReturns > 0) return 'paid';
  if (dispatch.paidAmountInr > 0) return 'partially_paid';
  return 'posted';
}

export function getBatchYieldPct(batch: Pick<ProductionBatch, 'plannedOutputPieces' | 'actualOutputPieces'>): number {
  if (batch.plannedOutputPieces <= 0) return 0;
  return round2((batch.actualOutputPieces / batch.plannedOutputPieces) * 100);
}

export function generateNextRefCode(prefix: string, existingCodes: string[]): string {
  const year = new Date().getFullYear().toString().slice(-2);
  let maxNum = 0;
  for (const code of existingCodes) {
    const parts = code.split('-');
    const last = parts[parts.length - 1];
    const parsed = parseInt(last, 10);
    if (!Number.isNaN(parsed) && parsed > maxNum) maxNum = parsed;
  }
  const next = String(maxNum + 1).padStart(4, '0');
  return `${prefix}-${year}-${next}`;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
