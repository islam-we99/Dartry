import type { Product, SalePriceMode } from '../types';

/**
 * Cost basis for percentage pricing. Prefer the weighted average purchase
 * cost; fall back to the latest purchase price when no average is available.
 */
export function resolveCostBasisPiasters(
  averageUnitCostPiasters: number,
  lastUnitCostPiasters: number
): number {
  if (Number.isFinite(averageUnitCostPiasters) && averageUnitCostPiasters > 0) {
    return averageUnitCostPiasters;
  }
  return Number.isFinite(lastUnitCostPiasters) && lastUnitCostPiasters > 0
    ? lastUnitCostPiasters
    : 0;
}

/**
 * Compute the effective selling price for a stored product.
 * - fixed mode  -> the saved fixed price
 * - percent mode -> cost basis × (1 + percent / 100), rounded to piasters
 * Returns null when no price can be determined yet.
 */
export function computeSalePricePiasters(
  product: Pick<Product, 'salePriceMode' | 'salePricePiasters' | 'salePricePercent'>,
  averageUnitCostPiasters: number,
  lastUnitCostPiasters: number
): number | null {
  const mode: SalePriceMode = product.salePriceMode ?? 'fixed';

  if (mode === 'percent') {
    const percent = product.salePricePercent;
    if (percent === null || percent === undefined || !Number.isFinite(percent)) {
      return null;
    }
    const basis = resolveCostBasisPiasters(averageUnitCostPiasters, lastUnitCostPiasters);
    if (basis <= 0) return null;
    return Math.max(0, Math.round(basis * (1 + percent / 100)));
  }

  const fixed = product.salePricePiasters;
  return typeof fixed === 'number' && Number.isFinite(fixed) && fixed > 0 ? fixed : null;
}

/** Compute a price from live form inputs (before saving). */
export function computeSalePriceFromInput(input: {
  mode: SalePriceMode;
  fixedPiasters: number | null;
  percent: number | null;
  costBasisPiasters: number;
}): number | null {
  if (input.mode === 'fixed') {
    return input.fixedPiasters && input.fixedPiasters > 0 ? input.fixedPiasters : null;
  }
  if (
    input.percent === null ||
    !Number.isFinite(input.percent) ||
    input.percent < 0 ||
    input.costBasisPiasters <= 0
  ) {
    return null;
  }
  return Math.max(0, Math.round(input.costBasisPiasters * (1 + input.percent / 100)));
}
