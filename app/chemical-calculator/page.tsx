'use client';

import React from 'react';
import { ChemicalQuantityCalculator } from '@/components/chemical-quantity-calculator';
import { QuantityCalculationHintSystem } from '@/components/quantity-calculation-hint-system';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BookOpen, Calculator as CalculatorIcon, Zap } from 'lucide-react';

export default function QuantityCalculatorPage() {
  return (
    <div className="space-y-6 p-4 md:p-8 bg-gradient-to-b from-blue-50 to-transparent min-h-screen">
      <div className="space-y-2">
        <h1 className="text-3xl md:text-4xl font-bold flex items-center gap-2">
          <CalculatorIcon className="w-8 h-8 text-blue-600" />
          Chemical Quantity Calculator
        </h1>
        <p className="text-base text-gray-600 max-w-2xl">
          Determine the exact amount of chemical required for room treatment based on dimensions and preparation rate. 
          Use this tool to make accurate chemical requisitions.
        </p>
      </div>

      <Alert className="bg-blue-50 border-blue-300">
        <Zap className="h-5 w-5 text-blue-600" />
        <AlertDescription className="text-blue-900 text-base">
          💡 <strong>Tip:</strong> This calculator is also integrated into the Chemical Requisition Form. 
          Click the calculator button next to any quantity field to calculate automatically.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Calculator */}
        <div className="lg:col-span-2">
          <ChemicalQuantityCalculator showIntegration={false} />
        </div>

        {/* Quick Reference */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">📊 Quick Reference</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-semibold text-gray-800">What is Preparation Rate?</p>
                <p className="text-gray-600">The concentration of chemical per unit (e.g., 5 grams per liter)</p>
              </div>
              <hr className="my-2" />
              <div>
                <p className="font-semibold text-gray-800">Volume vs Area?</p>
                <ul className="text-gray-600 space-y-1 mt-1">
                  <li>• <strong>Volume:</strong> Whole room treatment (air disinfection)</li>
                  <li>• <strong>Area:</strong> Surface treatment (walls, floors)</li>
                </ul>
              </div>
              <hr className="my-2" />
              <div>
                <p className="font-semibold text-gray-800">Safety Margin?</p>
                <p className="text-gray-600">Extra buffer (typically 10-15%) to ensure adequate coverage</p>
              </div>
              <hr className="my-2" />
              <div>
                <p className="font-semibold text-gray-800">Units Supported</p>
                <ul className="text-gray-600 space-y-1 text-xs mt-1">
                  <li>• g/L, mg/L (liquid preparation)</li>
                  <li>• g/m², mg/m² (surface treatment)</li>
                  <li>• ml/m³, kg/m³ (volume-based)</li>
                </ul>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-amber-50 border-amber-200">
            <CardHeader>
              <CardTitle className="text-base">⚠️ Important</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-amber-900 space-y-2">
              <p>• Always check the product label for recommended preparation rate</p>
              <p>• Never exceed safety recommendations from the manufacturer</p>
              <p>• Round UP to ensure adequate coverage</p>
              <p>• Account for application method (spray, wipe, wash)</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Hints and Guidance */}
      <QuantityCalculationHintSystem mode="both" />

      {/* Common Scenarios */}
      <Card>
        <CardHeader>
          <CardTitle>📋 Common Scenarios & Examples</CardTitle>
          <CardDescription>Real-world examples to help you understand how to use the calculator</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="scenario1" className="space-y-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="scenario1">Lab Room</TabsTrigger>
              <TabsTrigger value="scenario2">Storage Area</TabsTrigger>
              <TabsTrigger value="scenario3">Floor Treatment</TabsTrigger>
            </TabsList>

            <TabsContent value="scenario1" className="space-y-3">
              <div className="bg-blue-50 p-4 rounded-lg space-y-2">
                <p className="font-semibold text-gray-800">Scenario: Disinfect a Laboratory</p>
                <div className="text-sm text-gray-700 space-y-2">
                  <p><strong>Room Size:</strong> 6m × 5m × 3m high</p>
                  <p><strong>Preparation Rate:</strong> 5 g/L (standard disinfectant)</p>
                  <p><strong>Calculation:</strong></p>
                  <ul className="ml-4 space-y-1">
                    <li>• Volume = 6 × 5 × 3 = 90 m³ = 90,000 liters</li>
                    <li>• Base quantity = 90,000 L × 5 g/L = 450,000 grams (450 kg)</li>
                    <li>• With 10% safety margin = 495,000 grams (495 kg)</li>
                  </ul>
                  <p className="mt-2 text-green-700 font-semibold">✓ Recommended Order: 500 kg</p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="scenario2" className="space-y-3">
              <div className="bg-blue-50 p-4 rounded-lg space-y-2">
                <p className="font-semibold text-gray-800">Scenario: Disinfect a Storage Warehouse</p>
                <div className="text-sm text-gray-700 space-y-2">
                  <p><strong>Room Size:</strong> 15m × 10m × 4m high (air volume)</p>
                  <p><strong>Preparation Rate:</strong> 2 g/L (light disinfection)</p>
                  <p><strong>Calculation:</strong></p>
                  <ul className="ml-4 space-y-1">
                    <li>• Volume = 15 × 10 × 4 = 600 m³ = 600,000 liters</li>
                    <li>• Base quantity = 600,000 L × 2 g/L = 1,200,000 grams (1,200 kg)</li>
                    <li>• With 15% safety margin = 1,380,000 grams (1,380 kg)</li>
                  </ul>
                  <p className="mt-2 text-green-700 font-semibold">✓ Recommended Order: 1,400 kg</p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="scenario3" className="space-y-3">
              <div className="bg-blue-50 p-4 rounded-lg space-y-2">
                <p className="font-semibold text-gray-800">Scenario: Treat Floor Surfaces</p>
                <div className="text-sm text-gray-700 space-y-2">
                  <p><strong>Surface Area:</strong> 8m × 6m = 48 m²</p>
                  <p><strong>Preparation Rate:</strong> 50 mg/m² (surface disinfection)</p>
                  <p><strong>Calculation:</strong></p>
                  <ul className="ml-4 space-y-1">
                    <li>• Area = 8 × 6 = 48 m²</li>
                    <li>• Base quantity = 48 m² × 50 mg/m² = 2,400 mg (2.4 grams)</li>
                    <li>• With 10% safety margin = 2,640 mg (2.64 grams)</li>
                  </ul>
                  <p className="mt-2 text-green-700 font-semibold">✓ Recommended Order: 3 liters (assuming dilution)</p>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Support */}
      <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            Need Help?
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-gray-700 space-y-2">
          <p>
            <strong>How do I get the preparation rate?</strong> Check the product label, Safety Data Sheet (SDS), or contact your supervisor/procurement department.
          </p>
          <p>
            <strong>Should I round up or down?</strong> Always round UP to ensure you have adequate coverage.
          </p>
          <p>
            <strong>What if my room has an irregular shape?</strong> Divide it into rectangular sections, calculate each separately, then add them together.
          </p>
          <p>
            <strong>Can I use this for other chemicals?</strong> Yes! The calculator works for any chemical where you know the preparation rate per unit volume or area.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
