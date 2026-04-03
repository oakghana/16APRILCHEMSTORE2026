'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

interface StorekeeperRateEntryProps {
  inspectionId: string;
  batchId: string;
  isInspectionConfirmed: boolean;
  existingRates?: Record<string, any>;
  onRatesSaved?: () => void;
}

export function StorekeeperRateEntry({
  inspectionId,
  batchId,
  isInspectionConfirmed,
  existingRates,
  onRatesSaved,
}: StorekeeperRateEntryProps) {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rates, setRates] = useState(
    existingRates || {
      preparation_rate: '',
      dilution_ratio: '',
      concentration_percentage: '',
      application_method: '',
      storage_conditions: '',
      shelf_life_months: '',
      safety_notes: '',
    }
  );

  const handleInputChange = (field: string, value: string) => {
    setRates((prev: any) => ({
      ...prev,
      [field]: value,
    }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!isInspectionConfirmed) {
      setError('Batch inspection must be confirmed by all departments before adding rates.');
      return;
    }

    // Validate required fields
    if (!rates.preparation_rate || !rates.dilution_ratio || !rates.concentration_percentage) {
      setError('Please fill in all required fields: Preparation Rate, Dilution Ratio, and Concentration.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/inspections/${inspectionId}/add-rates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          batchId,
          inspectionId,
          rates,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save rates');
      }

      setSuccess(true);
      setError(null);
      setTimeout(() => {
        setSuccess(false);
        onRatesSaved?.();
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save rates');
      console.error('[v0] Rate entry error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (!isInspectionConfirmed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Chemical Rate Entry</CardTitle>
          <CardDescription>
            Awaiting department confirmations to proceed
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              This section will be available after all departments confirm the batch inspection.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chemical Rate Entry</CardTitle>
        <CardDescription>
          Add chemical preparation rates and specifications for batch {batchId}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {success && (
          <Alert className="mb-4 border-green-200 bg-green-50">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-800">
              Chemical rates have been successfully saved.
            </AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert className="mb-4 border-red-200 bg-red-50">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <AlertDescription className="text-red-800">{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <Tabs defaultValue="basic" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="basic">Basic Information</TabsTrigger>
              <TabsTrigger value="details">Additional Details</TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Preparation Rate <span className="text-red-600">*</span>
                </label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="e.g., 2.5"
                  value={rates.preparation_rate}
                  onChange={(e) => handleInputChange('preparation_rate', e.target.value)}
                  disabled={loading}
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Amount per unit (e.g., 2.5 per liter)</p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Dilution Ratio <span className="text-red-600">*</span>
                </label>
                <Input
                  placeholder="e.g., 1:10"
                  value={rates.dilution_ratio}
                  onChange={(e) => handleInputChange('dilution_ratio', e.target.value)}
                  disabled={loading}
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Format: e.g., 1:10 (chemical:water)</p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Concentration Percentage <span className="text-red-600">*</span>
                </label>
                <Input
                  type="number"
                  step="0.1"
                  placeholder="e.g., 95.5"
                  value={rates.concentration_percentage}
                  onChange={(e) => handleInputChange('concentration_percentage', e.target.value)}
                  disabled={loading}
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Percentage concentration (e.g., 95.5%)</p>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Application Method
                </label>
                <Input
                  placeholder="e.g., Spray, Pour, Injection"
                  value={rates.application_method}
                  onChange={(e) => handleInputChange('application_method', e.target.value)}
                  disabled={loading}
                />
              </div>
            </TabsContent>

            <TabsContent value="details" className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Storage Conditions
                </label>
                <Input
                  placeholder="e.g., Cool, dry place. Temperature: 15-25°C"
                  value={rates.storage_conditions}
                  onChange={(e) => handleInputChange('storage_conditions', e.target.value)}
                  disabled={loading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Shelf Life (months)
                </label>
                <Input
                  type="number"
                  placeholder="e.g., 24"
                  value={rates.shelf_life_months}
                  onChange={(e) => handleInputChange('shelf_life_months', e.target.value)}
                  disabled={loading}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Safety Notes
                </label>
                <textarea
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Any safety considerations, handling instructions, or warnings"
                  value={rates.safety_notes}
                  onChange={(e) => handleInputChange('safety_notes', e.target.value)}
                  disabled={loading}
                  rows={4}
                />
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex gap-3 pt-4">
            <Button
              type="submit"
              disabled={loading || !isInspectionConfirmed}
              className="flex items-center gap-2"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Saving...' : 'Save Chemical Rates'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
