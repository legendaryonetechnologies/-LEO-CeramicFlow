import { describe, expect, it } from 'vitest';
import {
  calculateDispatchFinancials,
  calculateInspectionTotals,
  calculateOrderQuantities,
  calculatePackingSplit,
  convertArea,
  deriveStockStatus,
} from '../utils/calculations';
import { validateDatabaseSchema } from '../store/storage';
import { createSeedDatabase } from '../store/seedData';

describe('LEO CeramicFlow domain calculations', () => {
  it('converts sq.ft and sq.m accurately', () => {
    expect(convertArea(107.639, 'sq.ft', 'sq.m')).toBeCloseTo(10, 1);
    expect(convertArea(10, 'sq.m', 'sq.ft')).toBeCloseTo(107.64, 1);
  });

  it('calculates required whole boxes, pieces and excess coverage for orders', () => {
    const res = calculateOrderQuantities(1000, 15.5, 4);
    expect(res.requiredBoxes).toBe(65); // ceil(1000/15.5) = 65
    expect(res.requiredPieces).toBe(260); // 65 * 4
    expect(res.allocatedCoverageSqFt).toBe(1007.5);
    expect(res.excessCoverageSqFt).toBe(7.5);
  });

  it('splits total pieces into full packed boxes and loose pieces', () => {
    const split = calculatePackingSplit(25, 4, 15.5);
    expect(split.packedBoxes).toBe(6);
    expect(split.loosePieces).toBe(1);
    expect(split.boxAreaSqFt).toBe(93);
  });

  it('reconciles inspection grade splits, rejects and rework', () => {
    const ok = calculateInspectionTotals({
      inspectedPieces: 500,
      grades: [
        { grade: 'Premium (A)', acceptedPieces: 400 },
        { grade: 'Standard (B)', acceptedPieces: 60 },
        { grade: 'Commercial (C)', acceptedPieces: 15 },
      ],
      rejectedPieces: 20,
      reworkPieces: 5,
    });
    expect(ok.isReconciled).toBe(true);
    expect(ok.acceptedPieces).toBe(475);
    expect(ok.rejectRatePct).toBe(4);
    expect(ok.variancePieces).toBe(0);

    const bad = calculateInspectionTotals({
      inspectedPieces: 500,
      grades: [{ grade: 'Premium (A)', acceptedPieces: 400 }],
      rejectedPieces: 20,
      reworkPieces: 0,
    });
    expect(bad.isReconciled).toBe(false);
    expect(bad.variancePieces).toBe(80);
  });

  it('calculates dispatch invoice financials, margin and balance due deterministically', () => {
    const fin = calculateDispatchFinancials(100, 15.5, 70, 48, 2, 50000, 5000);
    expect(fin.coverageSqFt).toBe(1550);
    expect(fin.grossAmountInr).toBe(108500);
    expect(fin.discountAmountInr).toBe(2170);
    expect(fin.netAmountInr).toBe(106330);
    expect(fin.costAmountInr).toBe(74400);
    expect(fin.grossMarginInr).toBe(31930);
    expect(fin.balanceDueInr).toBe(51330);
  });

  it('derives stock status cleanly', () => {
    expect(deriveStockStatus({ packedBoxes: 100, reservedBoxes: 0, dispatchedBoxes: 0, status: 'available' })).toBe('available');
    expect(deriveStockStatus({ packedBoxes: 100, reservedBoxes: 40, dispatchedBoxes: 0, status: 'available' })).toBe('partially_reserved');
    expect(deriveStockStatus({ packedBoxes: 100, reservedBoxes: 100, dispatchedBoxes: 0, status: 'available' })).toBe('reserved');
    expect(deriveStockStatus({ packedBoxes: 100, reservedBoxes: 0, dispatchedBoxes: 100, status: 'available' })).toBe('depleted');
    expect(deriveStockStatus({ packedBoxes: 100, reservedBoxes: 0, dispatchedBoxes: 0, status: 'held' })).toBe('held');
  });

  it('validates the seeded database schema with zero errors', () => {
    const db = createSeedDatabase();
    const res = validateDatabaseSchema(db);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('rejects corrupted backup payloads safely', () => {
    expect(validateDatabaseSchema(null).valid).toBe(false);
    expect(validateDatabaseSchema({ schemaVersion: 1 }).valid).toBe(false);
  });
});
