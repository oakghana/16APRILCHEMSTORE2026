'use client';

import React, { useState, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertTriangle, Calculator, Lightbulb, CheckCircle2 } from 'lucide-react';

interface CalculationResult {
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

interface ChemicalQuantityCalculatorProps {
  onQuantityCalculated?: (quantity: number, unit: string) => void;
  defaultPreparationRate?: number;
  defaultPreparationRateUnit?: string;
  showIntegration?: boolean;
}

export function ChemicalQuantityCalculator({
  onQuantityCalculated,
  defaultPreparationRate = 5,
  defaultPreparationRateUnit = 'g/L',
  showIntegration = false,
}: ChemicalQuantityCalculatorProps) {
  const [calculationType, setCalculationType] = useState<'volume' | 'area'>('volume');
  const [unit, setUnit] = useState<'meter' | 'feet'>('meter');

  // Volume inputs
  const [length, setLength] = useState<number>(5);
  const [width, setWidth] = useState<number>(4);
  const [height, setHeight] = useState<number>(3);

  // Area inputs
  const [areaLength, setAreaLength] = useState<number>(10);
  const [areaWidth, setAreaWidth] = useState<number>(8);

  // Chemical inputs
  const [preparationRate, setPreparationRate] = useState<number>(defaultPreparationRate);
  const [preparationRateUnit, setPreparationRateUnit] = useState<string>(defaultPreparationRateUnit);
  const [safetyMargin, setSafetyMargin] = useState<number>(10);

  const [result, setResult] = useState<CalculationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const payload = {
        calculationType,
        dimensions: calculationType === 'volume' 
          ? { length, width, height, unit }
          : { length: areaLength, width: areaWidth, unit },
        preparationRate,
        preparationRateUnit,
        safetyMarginPercent: safetyMargin,
      };

      const response = await fetch('/api/calculations/chemical-quantity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const raw = await response.text();
      let parsed: any = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const message = parsed?.error || parsed?.details || raw || 'Calculation failed';
        throw new Error(message);
      }

      if (!parsed) {
        throw new Error('Calculation service returned an invalid response');
      }

      const data: CalculationResult = parsed;
      setResult(data);

      // Callback to parent component
      if (onQuantityCalculated) {
        onQuantityCalculated(
          data.requiredQuantity.withSafetyMargin,
          data.requiredQuantity.unit
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error occurred');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [calculationType, length, width, height, areaLength, areaWidth, unit, preparationRate, preparationRateUnit, safetyMargin, onQuantityCalculated]);

  return (
    <div className="w-full space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="w-5 h-5" />
            Chemical Quantity Calculator
          </CardTitle>
          <CardDescription>
            Calculate the amount of chemical needed based on room dimensions and preparation rate
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Calculator Type Selector */}
          <div className="space-y-4">
            <Label htmlFor="calc-type">What are you treating?</Label>
            <Select value={calculationType} onValueChange={(value) => setCalculationType(value as 'volume' | 'area')}>
              <SelectTrigger id="calc-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="volume">Whole Room (Volume)</SelectItem>
                <SelectItem value="area">Surface Area (Walls, Floors, etc.)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Unit Selector */}
          <div className="space-y-4">
            <Label htmlFor="unit">Measurement Unit</Label>
            <Select value={unit} onValueChange={(value) => setUnit(value as 'meter' | 'feet')}>
              <SelectTrigger id="unit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="meter">Meters</SelectItem>
                <SelectItem value="feet">Feet</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Dimension Inputs */}
          <Tabs value={calculationType} className="space-y-4">
            <TabsContent value="volume" className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="length">Length ({unit === 'feet' ? 'ft' : 'm'})</Label>
                  <Input
                    id="length"
                    type="number"
                    step="0.1"
                    min="0"
                    value={length}
                    onChange={(e) => setLength(parseFloat(e.target.value) || 0)}
                    placeholder="5"
                  />
                </div>
                <div>
                  <Label htmlFor="width">Width ({unit === 'feet' ? 'ft' : 'm'})</Label>
                  <Input
                    id="width"
                    type="number"
                    step="0.1"
                    min="0"
                    value={width}
                    onChange={(e) => setWidth(parseFloat(e.target.value) || 0)}
                    placeholder="4"
                  />
                </div>
                <div>
                  <Label htmlFor="height">Height ({unit === 'feet' ? 'ft' : 'm'})</Label>
                  <Input
                    id="height"
                    type="number"
                    step="0.1"
                    min="0"
                    value={height}
                    onChange={(e) => setHeight(parseFloat(e.target.value) || 0)}
                    placeholder="3"
                  />
                </div>
              </div>
              <Alert>
                <Lightbulb className="h-4 w-4" />
                <AlertDescription>
                  Measure the room length, width, and ceiling height in the same unit (meters or feet)
                </AlertDescription>
              </Alert>
            </TabsContent>

            <TabsContent value="area" className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="area-length">Length ({unit === 'feet' ? 'ft' : 'm'})</Label>
                  <Input
                    id="area-length"
                    type="number"
                    step="0.1"
                    min="0"
                    value={areaLength}
                    onChange={(e) => setAreaLength(parseFloat(e.target.value) || 0)}
                    placeholder="10"
                  />
                </div>
                <div>
                  <Label htmlFor="area-width">Width ({unit === 'feet' ? 'ft' : 'm'})</Label>
                  <Input
                    id="area-width"
                    type="number"
                    step="0.1"
                    min="0"
                    value={areaWidth}
                    onChange={(e) => setAreaWidth(parseFloat(e.target.value) || 0)}
                    placeholder="8"
                  />
                </div>
              </div>
              <Alert>
                <Lightbulb className="h-4 w-4" />
                <AlertDescription>
                  Measure the surface length and width. For multiple surfaces, calculate each separately and add the results
                </AlertDescription>
              </Alert>
            </TabsContent>
          </Tabs>

          {/* Chemical Preparation Rate */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="prep-rate">Preparation Rate</Label>
              <Input
                id="prep-rate"
                type="number"
                step="0.1"
                min="0"
                value={preparationRate}
                onChange={(e) => setPreparationRate(parseFloat(e.target.value) || 0)}
                placeholder="5"
              />
            </div>
            <div>
              <Label htmlFor="prep-unit">Unit</Label>
              <Select value={preparationRateUnit} onValueChange={setPreparationRateUnit}>
                <SelectTrigger id="prep-unit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="g/L">grams per liter (g/L)</SelectItem>
                  <SelectItem value="mg/L">milligrams per liter (mg/L)</SelectItem>
                  <SelectItem value="g/m²">grams per square meter (g/m²)</SelectItem>
                  <SelectItem value="mg/m²">milligrams per square meter (mg/m²)</SelectItem>
                  <SelectItem value="ml/m³">milliliters per cubic meter (ml/m³)</SelectItem>
                  <SelectItem value="kg/m³">kilograms per cubic meter (kg/m³)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Safety Margin */}
          <div>
            <Label htmlFor="safety-margin">Safety Margin (%)</Label>
            <div className="flex items-center gap-2">
              <Input
                id="safety-margin"
                type="number"
                step="1"
                min="0"
                max="50"
                value={safetyMargin}
                onChange={(e) => setSafetyMargin(parseInt(e.target.value) || 0)}
                className="max-w-[100px]"
              />
              <span className="text-sm text-gray-600">Extra buffer to ensure adequate coverage</span>
            </div>
            <p className="text-xs text-gray-500 mt-2">Typical: 10% (safety buffer), 20% (uncertain conditions), 0% (precise measurement)</p>
          </div>

          {/* Calculate Button */}
          <Button onClick={calculate} disabled={loading} className="w-full" size="lg">
            {loading ? 'Calculating...' : 'Calculate Required Quantity'}
          </Button>

          {/* Error Display */}
          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Results Display */}
          {result && (
            <div className="space-y-4 bg-blue-50 p-4 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-600" />
                <h3 className="font-semibold text-lg">Calculation Result</h3>
              </div>

              {/* Dimensions Summary */}
              <div className="bg-white p-3 rounded border">
                <p className="text-sm font-medium text-gray-700">Room/Surface Details</p>
                <div className="mt-2 space-y-1 text-sm">
                  {result.calculationType === 'volume' && result.calculatedVolume && (
                    <>
                      <p>📏 Dimensions: {result.roomDimensions.length} × {result.roomDimensions.width} × {result.roomDimensions.height} {result.roomDimensions.unit}</p>
                      <p>📊 Total Volume: <span className="font-semibold">{result.calculatedVolume.value} {result.calculatedVolume.unit}</span></p>
                    </>
                  )}
                  {result.calculationType === 'area' && result.calculatedArea && (
                    <>
                      <p>📏 Dimensions: {result.roomDimensions.length} × {result.roomDimensions.width} {result.roomDimensions.unit}</p>
                      <p>📊 Total Area: <span className="font-semibold">{result.calculatedArea.value} {result.calculatedArea.unit}</span></p>
                    </>
                  )}
                </div>
              </div>

              {/* Preparation Rate */}
              <div className="bg-white p-3 rounded border">
                <p className="text-sm font-medium text-gray-700">Chemical Preparation Rate</p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold">{result.preparationRate.value} {result.preparationRate.unit}</span>
                </p>
              </div>

              {/* Main Result */}
              <div className="bg-green-100 p-3 rounded border-2 border-green-300">
                <p className="text-sm font-medium text-gray-700">Required Quantity</p>
                <div className="mt-2 space-y-1">
                  <p className="text-sm">
                    Base Amount: <span className="font-semibold">{result.requiredQuantity.base} {result.requiredQuantity.unit}</span>
                  </p>
                  <p className="text-base font-bold text-green-700">
                    ✓ With {result.requiredQuantity.safetyMarginPercent}% Safety Margin: <span>{result.requiredQuantity.withSafetyMargin} {result.requiredQuantity.unit}</span>
                  </p>
                  <p className="text-xs text-green-600 mt-2">👉 <strong>Recommended to order:</strong> {result.requiredQuantity.withSafetyMargin} {result.requiredQuantity.unit}</p>
                </div>
              </div>

              {/* Formula */}
              <div className="bg-gray-50 p-3 rounded border text-xs">
                <p className="font-medium text-gray-700">Calculation Formula</p>
                <p className="mt-1 font-mono text-gray-600">{result.formula}</p>
              </div>

              {/* Hints */}
              {result.hints.length > 0 && (
                <div className="bg-amber-50 p-3 rounded border border-amber-200">
                  <p className="text-sm font-medium text-gray-700 mb-2">💡 Helpful Tips</p>
                  <ul className="space-y-1 text-xs text-gray-700">
                    {result.hints.map((hint, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span>•</span>
                        <span>{hint}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Industry Guidance */}
              {result.industryGuidance && (
                <Alert>
                  <Lightbulb className="h-4 w-4" />
                  <AlertDescription>{result.industryGuidance}</AlertDescription>
                </Alert>
              )}

              {/* Integration Signal */}
              {showIntegration && (
                <Alert className="bg-blue-50 border-blue-200">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  <AlertDescription className="text-blue-900">
                    This calculated quantity has been automatically populated in your requisition form
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
