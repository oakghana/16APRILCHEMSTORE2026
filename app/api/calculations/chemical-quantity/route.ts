import { NextRequest, NextResponse } from 'next/server';

interface CalculationRequest {
  calculationType: 'volume' | 'area';
  dimensions: {
    length?: number;
    width?: number;
    height?: number;
    unit?: 'meter' | 'feet'; // For converting to consistent units
  };
  preparationRate: number; // e.g., 5 grams per liter, 10 mg per square meter
  preparationRateUnit: string; // e.g., 'g/L', 'mg/m²', 'ml/m³'
  safetyMarginPercent?: number; // Default 10%
  targetUnit?: string; // e.g., 'grams', 'liters', 'milliliters', 'kg'
}

interface CalculationResponse {
  calculationType: 'volume' | 'area';
  roomDimensions: {
    length: number;
    width: number;
    height?: number;
    unit: string;
  };
  calculatedVolume?: {
    value: number;
    unit: string;
  };
  calculatedArea?: {
    value: number;
    unit: string;
  };
  preparationRate: {
    value: number;
    unit: string;
  };
  requiredQuantity: {
    base: number;
    withSafetyMargin: number;
    safetyMarginPercent: number;
    unit: string;
  };
  hints: string[];
  formula: string;
  industryGuidance?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: CalculationRequest = await request.json();

    // Validate input
    if (!body.calculationType || !body.dimensions || !body.preparationRate) {
      return NextResponse.json(
        { error: 'Missing required fields: calculationType, dimensions, preparationRate' },
        { status: 400 }
      );
    }

    const { calculationType, dimensions, preparationRate, preparationRateUnit, safetyMarginPercent = 10, targetUnit } = body;
    const unit = dimensions.unit || 'meter';

    let result: CalculationResponse;

    if (calculationType === 'volume') {
      // Whole room calculation
      const { length = 0, width = 0, height = 0 } = dimensions;

      if (length <= 0 || width <= 0 || height <= 0) {
        return NextResponse.json(
          { error: 'Length, width, and height must be greater than 0' },
          { status: 400 }
        );
      }

      // Calculate volume in cubic meters
      let volumeM3 = length * width * height;

      // Convert if using feet
      if (unit === 'feet') {
        volumeM3 = volumeM3 * 0.0283168; // cubic feet to cubic meters
      }

      // Convert volume to liters (1 m³ = 1000 L)
      const volumeL = volumeM3 * 1000;

      // Calculate base quantity needed
      const baseQuantity = volumeL * preparationRate;
      const withMargin = baseQuantity * (1 + safetyMarginPercent / 100);

      // Determine industry guidance based on preparation rate
      let industryGuidance = '';
      if (preparationRateUnit.includes('g/L')) {
        if (preparationRate < 2) {
          industryGuidance = 'Low concentration - suitable for light disinfection or air treatment';
        } else if (preparationRate < 5) {
          industryGuidance = 'Standard concentration - suitable for general room sanitation';
        } else if (preparationRate < 10) {
          industryGuidance = 'High concentration - suitable for intensive decontamination';
        } else {
          industryGuidance = 'Very high concentration - ensure proper ventilation and personal protective equipment';
        }
      }

      result = {
        calculationType: 'volume',
        roomDimensions: {
          length,
          width,
          height,
          unit: unit === 'feet' ? 'feet' : 'meters',
        },
        calculatedVolume: {
          value: Math.round(volumeM3 * 100) / 100,
          unit: 'm³',
        },
        preparationRate: {
          value: preparationRate,
          unit: preparationRateUnit,
        },
        requiredQuantity: {
          base: Math.round(baseQuantity * 1000) / 1000,
          withSafetyMargin: Math.round(withMargin * 1000) / 1000,
          safetyMarginPercent,
          unit: targetUnit || preparationRateUnit.split('/')[0],
        },
        formula: `Volume (${volumeL.toFixed(2)} L) × Preparation Rate (${preparationRate} ${preparationRateUnit}) = ${baseQuantity.toFixed(3)} ${targetUnit || preparationRateUnit.split('/')[0]}`,
        hints: [
          `Room volume: ${volumeL.toFixed(2)} liters (${volumeM3.toFixed(2)} m³)`,
          `Base quantity needed: ${baseQuantity.toFixed(3)} ${targetUnit || preparationRateUnit.split('/')[0]}`,
          `With ${safetyMarginPercent}% safety margin: ${withMargin.toFixed(3)} ${targetUnit || preparationRateUnit.split('/')[0]}`,
          `Always round up to the nearest practical container size`,
          `Ensure proper ventilation during application`,
          `Check expiration date before use`,
          industryGuidance ? `📋 Guidance: ${industryGuidance}` : '',
        ].filter(Boolean),
        industryGuidance,
      };
    } else if (calculationType === 'area') {
      // Surface treatment calculation
      const { length = 0, width = 0 } = dimensions;

      if (length <= 0 || width <= 0) {
        return NextResponse.json(
          { error: 'Length and width must be greater than 0' },
          { status: 400 }
        );
      }

      // Calculate area in square meters
      let areaM2 = length * width;

      // Convert if using feet
      if (unit === 'feet') {
        areaM2 = areaM2 * 0.092903; // square feet to square meters
      }

      // Calculate base quantity needed
      const baseQuantity = areaM2 * preparationRate;
      const withMargin = baseQuantity * (1 + safetyMarginPercent / 100);

      // Determine industry guidance based on preparation rate
      let industryGuidance = '';
      if (preparationRateUnit.includes('g/m²') || preparationRateUnit.includes('mg/m²')) {
        if (preparationRate < 100) {
          industryGuidance = 'Light surface treatment - suitable for routine cleaning';
        } else if (preparationRate < 500) {
          industryGuidance = 'Standard surface treatment - suitable for regular disinfection';
        } else {
          industryGuidance = 'Heavy surface treatment - ensure full coverage and safety precautions';
        }
      }

      result = {
        calculationType: 'area',
        roomDimensions: {
          length,
          width,
          unit: unit === 'feet' ? 'feet' : 'meters',
        },
        calculatedArea: {
          value: Math.round(areaM2 * 100) / 100,
          unit: 'm²',
        },
        preparationRate: {
          value: preparationRate,
          unit: preparationRateUnit,
        },
        requiredQuantity: {
          base: Math.round(baseQuantity * 1000) / 1000,
          withSafetyMargin: Math.round(withMargin * 1000) / 1000,
          safetyMarginPercent,
          unit: targetUnit || preparationRateUnit.split('/')[0],
        },
        formula: `Area (${areaM2.toFixed(2)} m²) × Preparation Rate (${preparationRate} ${preparationRateUnit}) = ${baseQuantity.toFixed(3)} ${targetUnit || preparationRateUnit.split('/')[0]}`,
        hints: [
          `Surface area: ${areaM2.toFixed(2)} square meters`,
          `Base quantity needed: ${baseQuantity.toFixed(3)} ${targetUnit || preparationRateUnit.split('/')[0]}`,
          `With ${safetyMarginPercent}% safety margin: ${withMargin.toFixed(3)} ${targetUnit || preparationRateUnit.split('/')[0]}`,
          `Always round up to the nearest practical container size`,
          `Apply evenly across the entire surface`,
          `Allow proper drying/curing time as per product instructions`,
          industryGuidance ? `📋 Guidance: ${industryGuidance}` : '',
        ].filter(Boolean),
        industryGuidance,
      };
    } else {
      return NextResponse.json(
        { error: 'Invalid calculationType. Must be "volume" or "area"' },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Chemical quantity calculation error:', error);
    return NextResponse.json(
      { error: 'Calculation failed', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
