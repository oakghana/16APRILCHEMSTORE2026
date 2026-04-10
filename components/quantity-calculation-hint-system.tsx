'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Lightbulb, BookOpen, AlertTriangle, Zap, Calculator } from 'lucide-react';

interface HintCategory {
  title: string;
  icon: React.ReactNode;
  hints: string[];
}

const VOLUME_HINTS: HintCategory[] = [
  {
    title: 'How to Measure Your Room',
    icon: <Zap className="w-4 h-4" />,
    hints: [
      '📏 Measure length: From one wall to the opposite wall',
      '📏 Measure width: From side wall to side wall',
      '📏 Measure height: From floor to ceiling (full height)',
      '💡 Use the same unit for all measurements (meters or feet)',
      '💡 Measure to the center of walls, not corners',
      '⚠️ Exclude obstructions: Shelves, furniture, equipment',
    ],
  },
  {
    title: 'Understanding Preparation Rates',
    icon: <Calculator className="w-4 h-4" />,
    hints: [
      '📊 Preparation rate = concentration of chemical per unit volume',
      '👉 Common example: 5 g/L means 5 grams of chemical per 1 liter of water',
      '📋 Check the product label for recommended preparation rate',
      '🎯 Different chemicals have different standard rates',
      '⚠️ Never exceed recommended preparation rates - check safety data',
      '💧 Consider dilution requirements from concentrated stock',
    ],
  },
  {
    title: 'Safety & Best Practices',
    icon: <AlertTriangle className="w-4 h-4" />,
    hints: [
      '✓ Always include a safety margin (typically 10-15%)',
      '✓ Better to have extra than run out mid-application',
      '✓ Account for spillage and waste in your calculation',
      '✓ Consider evaporation rates for volatile chemicals',
      '✓ Ensure proper ventilation before and during application',
      '⚠️ Wear appropriate PPE (personal protective equipment)',
      '⚠️ Check chemical compatibility with room materials',
    ],
  },
  {
    title: 'Common Room Sizes',
    icon: <BookOpen className="w-4 h-4" />,
    hints: [
      '📐 Small office: 4m × 3m × 2.7m = 32.4 m³',
      '📐 Medium lab: 6m × 5m × 3m = 90 m³',
      '📐 Large storage: 10m × 8m × 3.5m = 280 m³',
      '📐 Classroom: 8m × 7m × 3m = 168 m³',
      '💡 For irregular rooms, divide into rectangular sections',
      '💡 Use average height if ceiling varies',
    ],
  },
];

const AREA_HINTS: HintCategory[] = [
  {
    title: 'How to Measure Surface Area',
    icon: <Zap className="w-4 h-4" />,
    hints: [
      '📏 Measure length: Along the floor or surface edge',
      '📏 Measure width: Perpendicular to the length',
      '💡 Use the same unit for both measurements',
      '📋 For walls: Length × Height = Wall Area',
      '📋 For floors/ceilings: Length × Width = Area',
      '⚠️ Calculate each surface separately then add together',
    ],
  },
  {
    title: 'Surface Treatment Rates',
    icon: <Calculator className="w-4 h-4" />,
    hints: [
      '📊 Surface rate = grams or ml of chemical per square meter',
      '👉 Common example: 50 mg/m² for light surface treatment',
      '👉 Heavy coverage: 200-500 mg/m² for intensive disinfection',
      '📋 Check product instructions for recommended application rate',
      '💧 Consider surface porosity - rough surfaces need more',
      '🎨 Smooth surfaces: floors, glass (less coverage needed)',
      '🧱 Porous surfaces: concrete, textiles (more coverage needed)',
    ],
  },
  {
    title: 'Application Considerations',
    icon: <AlertTriangle className="w-4 h-4" />,
    hints: [
      '✓ Measure the actual area to be treated (not potential obstacles)',
      '✓ Include all surfaces: walls, floors, ceilings, exposed equipment',
      '✓ Add 15-20% for overlapping application and waste',
      '✓ Ensure even coverage - spray, wipe, or wash uniformly',
      '⚠️ Some surfaces may require pre-treatment or primer',
      '⚠️ Allow proper drying time between coats if multi-coat application',
    ],
  },
  {
    title: 'Common Surface Areas',
    icon: <BookOpen className="w-4 h-4" />,
    hints: [
      '📐 Small room (4m × 3m): 12 m² floor + ~40 m² walls = ~52 m² total',
      '📐 Medium lab (6m × 5m): 30 m² floor + ~66 m² walls = ~96 m² total',
      '📐 Large storage (10m × 8m): 80 m² floor + ~108 m² walls = ~188 m² total',
      '💡 For complete room treatment: Floor + All walls + Ceiling',
      '💡 Quick calculation: (2×Length + 2×Width) × Height + (Length×Width×2)',
    ],
  },
];

interface QuantityCalculationHintSystemProps {
  mode?: 'volume' | 'area' | 'both';
  compact?: boolean;
  onCalculatorClick?: () => void;
}

export function QuantityCalculationHintSystem({
  mode = 'both',
  compact = false,
  onCalculatorClick,
}: QuantityCalculationHintSystemProps) {
  const showVolume = mode === 'volume' || mode === 'both';
  const showArea = mode === 'area' || mode === 'both';

  if (compact) {
    return (
      <Alert className="bg-blue-50 border-blue-200">
        <Lightbulb className="h-4 w-4 text-blue-600" />
        <AlertDescription className="text-blue-900">
          💡 Unsure how much chemical to order? Use the Chemical Quantity Calculator above to get accurate calculations based on room size and preparation rate
          {onCalculatorClick && <button onClick={onCalculatorClick} className="underline ml-1">Learn more</button>}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="w-full space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            How to Calculate Chemical Quantity
          </CardTitle>
          <CardDescription>
            Step-by-step guidance for accurate chemical quantity calculations
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={showVolume ? 'volume' : 'area'} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              {showVolume && <TabsTrigger value="volume">Whole Room (Volume)</TabsTrigger>}
              {showArea && <TabsTrigger value="area">Surface Treatment (Area)</TabsTrigger>}
            </TabsList>

            {showVolume && (
              <TabsContent value="volume" className="space-y-4">
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-200 mb-4">
                  <p className="text-sm font-semibold text-blue-900">
                    💭 Whole Room Treatment: Calculate total air volume, multiply by preparation rate
                  </p>
                </div>

                <div className="space-y-4">
                  {VOLUME_HINTS.map((category, idx) => (
                    <div key={idx} className="border rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2 font-semibold text-gray-900">
                        <div className="text-amber-500">{category.icon}</div>
                        <span>{category.title}</span>
                      </div>
                      <ul className="space-y-2 ml-6">
                        {category.hints.map((hint, hIdx) => (
                          <li key={hIdx} className="text-sm text-gray-700 leading-relaxed">
                            {hint}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <Alert className="bg-green-50 border-green-200">
                  <Zap className="h-4 w-4 text-green-600" />
                  <AlertDescription className="text-green-900">
                    <strong>Quick Formula:</strong> Room Length (m) × Room Width (m) × Room Height (m) × Preparation Rate (g/L per 1000) = Quantity Needed (grams)
                  </AlertDescription>
                </Alert>
              </TabsContent>
            )}

            {showArea && (
              <TabsContent value="area" className="space-y-4">
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-200 mb-4">
                  <p className="text-sm font-semibold text-blue-900">
                    💭 Surface Treatment: Calculate total surface area, multiply by application rate
                  </p>
                </div>

                <div className="space-y-4">
                  {AREA_HINTS.map((category, idx) => (
                    <div key={idx} className="border rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2 font-semibold text-gray-900">
                        <div className="text-amber-500">{category.icon}</div>
                        <span>{category.title}</span>
                      </div>
                      <ul className="space-y-2 ml-6">
                        {category.hints.map((hint, hIdx) => (
                          <li key={hIdx} className="text-sm text-gray-700 leading-relaxed">
                            {hint}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <Alert className="bg-green-50 border-green-200">
                  <Zap className="h-4 w-4 text-green-600" />
                  <AlertDescription className="text-green-900">
                    <strong>Quick Formula:</strong> Surface Length (m) × Surface Width (m) × Application Rate (g/m²) = Quantity Needed (grams)
                  </AlertDescription>
                </Alert>
              </TabsContent>
            )}
          </Tabs>
        </CardContent>
      </Card>

      {/* Common Questions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">❓ Frequently Asked Questions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="font-semibold text-sm">Q: What if my room has an irregular shape?</p>
            <p className="text-sm text-gray-700">A: Divide it into rectangular sections, calculate each volume/area separately, then add them together.</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-sm">Q: How much safety margin should I add?</p>
            <p className="text-sm text-gray-700">A: 10% for standard conditions, 15-20% for uncertain conditions or if chemical will be sprayed (some waste is normal). Never go below 10%.</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-sm">Q: Where do I find the preparation rate?</p>
            <p className="text-sm text-gray-700">A: Check the product label, Safety Data Sheet (SDS), or consult your supervisor. Different chemicals have different standard rates.</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-sm">Q: Should I round up or down?</p>
            <p className="text-sm text-gray-700">A: Always round UP to ensure adequate coverage. Better to have extra than run out mid-application.</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-sm">Q: Do I include the space under furniture?</p>
            <p className="text-sm text-gray-700">A: Yes, for disinfection purposes calculate total room volume. For surface treatment, only measure surfaces that will actually be treated.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
