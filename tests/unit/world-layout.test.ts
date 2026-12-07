import { describe, expect, it } from 'vitest';
import { computeMapValidationReport } from '../../src/world/mapGrid';

describe('REBOOT 560m World Map Scale & Layout Validation', () => {
  it('provides ample flat buildable space across all planned districts and validates all 26 provisional graybox buildings', () => {
    const report = computeMapValidationReport();

    // Total & playable world scale checks
    expect(report.totalMapSizeM).toBe(560);
    expect(report.playableSizeM).toBe(376);
    expect(report.buildableAreaSqM).toBeGreaterThanOrEqual(35000);
    expect(report.expansionHeadroomRatio).toBeGreaterThanOrEqual(10);

    // Every planned construction region has substantial usable buildable area
    expect(report.buildableByRegionSqM['central-valley']).toBeGreaterThanOrEqual(7500);
    expect(report.buildableByRegionSqM['industrial-basin']).toBeGreaterThanOrEqual(6500);
    expect(report.buildableByRegionSqM['north-plateau']).toBeGreaterThanOrEqual(5500);
    expect(report.buildableByRegionSqM['old-city']).toBeGreaterThanOrEqual(5500);
    expect(report.buildableByRegionSqM['south-frontier']).toBeGreaterThanOrEqual(3500);

    // Every single provisional graybox building in the developed settlement passes slope, flatness & clearance checks
    const failed = report.buildingChecks.filter((b) => !b.valid);
    expect(failed).toEqual([]);
    expect(report.allBuildingsValid).toBe(true);
    expect(report.phase2BuildingChecks).toHaveLength(31);
    expect(report.phase2BuildingChecks.filter((building) => !building.valid)).toEqual([]);
  });
});
