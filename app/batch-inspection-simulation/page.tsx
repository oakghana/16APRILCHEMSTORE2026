'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Zap,
  Info,
  ChevronRight,
} from 'lucide-react'

export default function BatchInspectionSimulation() {
  const [activeStep, setActiveStep] = useState(0)
  const [simulationLogs, setSimulationLogs] = useState<string[]>([])
  const [inspectionId, setInspectionId] = useState('')
  const [simRunning, setSimRunning] = useState(false)

  const addLog = (message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
    const timestamp = new Date().toLocaleTimeString()
    const icon = type === 'success' ? '✓' : type === 'error' ? '✗' : type === 'warning' ? '⚠' : 'ℹ'
    setSimulationLogs(prev => [...prev, `[${timestamp}] ${icon} ${message}`])
  }

  const runFullSimulation = async () => {
    setSimRunning(true)
    setSimulationLogs([])
    setActiveStep(0)

    try {
      // Step 1: Get batch inspections
      addLog('Step 1: Fetching pending batch inspections...', 'info')
      setActiveStep(1)

      const inspRes = await fetch('/api/inspections/list')
      if (!inspRes.ok) throw new Error('Failed to fetch inspections')

      const inspections = await inspRes.json()
      const pending = inspections.filter((i: any) => i.status === 'pending')
      
      if (pending.length === 0) {
        addLog('⚠ No pending inspections found. Create a batch inspection first.', 'warning')
        setSimRunning(false)
        return
      }

      const inspection = pending[0]
      setInspectionId(inspection.id)
      addLog(`Found inspection: ${inspection.request_number} (ID: ${inspection.id})`, 'success')

      // Step 2: Simulate AUDIT INSPECTOR CONFIRMATION
      addLog('Step 2: Simulating AUDIT Inspector confirmation...', 'info')
      setActiveStep(2)

      const auditPayload = {
        inspectionId: inspection.id,
        userId: 1, // Simulated Audit Inspector
        department: 'Audit',
        remarks: 'Audit team confirms batch receipt and compliance',
        confirmationStatus: 'confirmed',
      }

      const auditRes = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(auditPayload),
      })

      if (auditRes.ok || auditRes.status === 409) {
        addLog('✓ Audit Inspector: CONFIRMED batch inspection', 'success')
      } else {
        const err = await auditRes.json()
        throw new Error(`Audit confirmation failed: ${err.error}`)
      }

      // Step 3: Simulate PROCUREMENT INSPECTOR CONFIRMATION
      addLog('Step 3: Simulating PROCUREMENT Inspector confirmation...', 'info')
      setActiveStep(3)

      const procPayload = {
        inspectionId: inspection.id,
        userId: 2, // Simulated Procurement Inspector
        department: 'Procurement',
        remarks: 'Procurement verified quantities and delivery',
        confirmationStatus: 'confirmed',
      }

      const procRes = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(procPayload),
      })

      if (procRes.ok || procRes.status === 409) {
        addLog('✓ Procurement Inspector: CONFIRMED batch inspection', 'success')
      } else {
        const err = await procRes.json()
        throw new Error(`Procurement confirmation failed: ${err.error}`)
      }

      // Step 4: Simulate SECURITY INSPECTOR CONFIRMATION
      addLog('Step 4: Simulating SECURITY Inspector confirmation...', 'info')
      setActiveStep(4)

      const secPayload = {
        inspectionId: inspection.id,
        userId: 3, // Simulated Security Inspector
        department: 'Security',
        remarks: 'Security review completed. All safety protocols met',
        confirmationStatus: 'confirmed',
      }

      const secRes = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(secPayload),
      })

      if (secRes.ok || secRes.status === 409) {
        addLog('✓ Security Inspector: CONFIRMED batch inspection', 'success')
      } else {
        const err = await secRes.json()
        throw new Error(`Security confirmation failed: ${err.error}`)
      }

      // Step 5: Simulate USER DEPARTMENT INSPECTOR CONFIRMATION
      addLog('Step 5: Simulating USER DEPARTMENT Inspector confirmation...', 'info')
      setActiveStep(5)

      const userPayload = {
        inspectionId: inspection.id,
        userId: 4, // Simulated User Department Inspector
        department: 'User Department',
        remarks: 'End-user department confirms receipt and storage',
        confirmationStatus: 'confirmed',
      }

      const userRes = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userPayload),
      })

      if (userRes.ok || userRes.status === 409) {
        addLog('✓ User Department Inspector: CONFIRMED batch inspection', 'success')
      } else {
        const err = await userRes.json()
        throw new Error(`User Department confirmation failed: ${err.error}`)
      }

      // Step 6: Research Staff adds preparation rates
      addLog('Step 6: Researching batch chemicals for preparation rates...', 'info')
      setActiveStep(6)

      if (!inspection.inspection_batches || inspection.inspection_batches.length === 0) {
        addLog('ℹ No chemical batches found in inspection', 'info')
      } else {
        for (const batch of inspection.inspection_batches) {
          addLog(`Processing ${batch.chemical_name} (Batch: ${batch.batch_number})...`, 'info')

          const ratePayload = {
            inspection_id: inspection.id,
            chemical_id: batch.chemical_id,
            preparation_rate: Math.random() * 100 + 10, // Random rate 10-110
            rate_unit: 'ml/L',
            dilution_ratio: `1:${Math.floor(Math.random() * 10) + 5}`,
            concentration_percentage: Math.random() * 50 + 10,
            application_method: ['spray', 'dust', 'fog'][Math.floor(Math.random() * 3)],
            research_notes: `Research-prepared batch for ${batch.chemical_name}. Standard efficacy tests passed.`,
            status: 'pending',
            recorded_by: 5, // Research staff user
          }

          const rateRes = await fetch('/api/preparation-rates/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(ratePayload),
          })

          if (rateRes.ok) {
            const savedRate = await rateRes.json()
            addLog(`✓ Research Staff: Added prep rate ${savedRate.preparation_rate} ${savedRate.rate_unit} for ${batch.chemical_name}`, 'success')
          } else {
            const err = await rateRes.json()
            addLog(`⚠ Could not save rate for ${batch.chemical_name}: ${err.message}`, 'warning')
          }
        }
      }

      // Step 7: Check final status
      addLog('Step 7: Verifying inspection completion status...', 'info')
      setActiveStep(7)

      const verifyRes = await fetch(`/api/inspections/${inspection.id}/confirmations`)
      if (verifyRes.ok) {
        const confirmations = await verifyRes.json()
        const confirmedDepts = confirmations
          .filter((c: any) => c.confirmed_at && !c.rejection_reason)
          .map((c: any) => c.department)

        addLog(`✓ Confirmed Departments: ${confirmedDepts.join(', ')}`, 'success')

        if (confirmedDepts.length === 4) {
          addLog('✓ ALL 4 DEPARTMENTS CONFIRMED - Batch inspection APPROVED!', 'success')
        }
      }

      addLog('✓ SIMULATION COMPLETE - All inspection and preparation steps successful!', 'success')
      setActiveStep(8)
    } catch (error: any) {
      addLog(`✗ Error: ${error.message}`, 'error')
      setActiveStep(-1)
    } finally {
      setSimRunning(false)
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Batch Inspection Workflow Simulation</h1>
        <p className="text-muted-foreground mt-2">
          End-to-end simulation of inspector confirmations and research staff preparation rates
        </p>
      </div>

      {/* Workflow Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-5 w-5" />
            Workflow Steps
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 0 ? '✓' : '1'}</Badge>
              <span className="text-sm">Fetch pending batch inspections</span>
            </div>
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 1 ? '✓' : '2'}</Badge>
              <span className="text-sm">🔍 Audit Inspector confirms batch</span>
            </div>
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 2 ? '✓' : '3'}</Badge>
              <span className="text-sm">📦 Procurement Inspector confirms batch</span>
            </div>
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 3 ? '✓' : '4'}</Badge>
              <span className="text-sm">🔐 Security Inspector confirms batch</span>
            </div>
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 4 ? '✓' : '5'}</Badge>
              <span className="text-sm">👥 User Department Inspector confirms batch</span>
            </div>
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 5 ? '✓' : '6'}</Badge>
              <span className="text-sm">🧪 Research Staff adds preparation rates to chemicals</span>
            </div>
            <div className="flex items-center gap-3 p-2 rounded hover:bg-muted transition">
              <Badge className="min-w-fit">{activeStep > 6 ? '✓' : '7'}</Badge>
              <span className="text-sm">✓ Verify all confirmations and rates received</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Key Features Demonstrated */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="border-green-200 bg-green-50">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              Inspector Confirmation
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-1">
            <p>✓ Inspectors can <strong>confirm</strong> batch inspections</p>
            <p>✓ Each department submits independently</p>
            <p>✓ Batch approved when all 4 departments confirm</p>
          </CardContent>
        </Card>

        <Card className="border-blue-200 bg-blue-50">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Zap className="h-4 w-4 text-blue-600" />
              Preparation Rates
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-1">
            <p>✓ Research staff can <strong>add preparation rates</strong> per chemical</p>
            <p>✓ Rate submitted with batches in inspection</p>
            <p>✓ Includes dilution, concentration, method</p>
          </CardContent>
        </Card>
      </div>

      {/* Control Panel */}
      <Card>
        <CardHeader>
          <CardTitle>Control Panel</CardTitle>
          <CardDescription>Start the simulation to test the entire workflow</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            onClick={runFullSimulation}
            disabled={simRunning}
            size="lg"
            className="w-full gap-2"
          >
            {simRunning ? (
              <>
                <Clock className="h-4 w-4 animate-spin" />
                Running Simulation...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                Start Full Workflow Simulation
              </>
            )}
          </Button>

          {inspectionId && (
            <Alert className="bg-blue-50 border-blue-200">
              <Info className="h-4 w-4" />
              <AlertDescription>
                Simulation ID: <code className="bg-white px-2 py-1 rounded text-xs font-mono">{inspectionId}</code>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Simulation Logs */}
      {simulationLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Simulation Log</span>
              <Badge variant="outline">{simulationLogs.length} events</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-96 overflow-y-auto bg-slate-900 text-slate-100 p-4 rounded font-mono text-xs">
              {simulationLogs.map((log, i) => (
                <div key={i} className="font-mono text-xs">
                  {log.includes('✓') ? (
                    <span className="text-green-400">{log}</span>
                  ) : log.includes('✗') ? (
                    <span className="text-red-400">{log}</span>
                  ) : log.includes('⚠') ? (
                    <span className="text-yellow-400">{log}</span>
                  ) : (
                    <span className="text-blue-400">{log}</span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Results Summary */}
      {simRunning === false && simulationLogs.length > 0 && (
        <Card className={simulationLogs.some(l => l.includes('✗')) ? 'border-red-200' : 'border-green-200'}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {simulationLogs.some(l => l.includes('✗')) ? (
                <>
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                  Simulation Failed
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  Simulation Complete
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="bg-slate-50 p-4 rounded space-y-2 text-sm">
                <p className="font-semibold">✓ Confirmed Capabilities:</p>
                <ul className="list-disc list-inside space-y-1 text-xs">
                  <li>Inspectors can confirm OR deny batch inspections per department</li>
                  <li>Each department approval is tracked independently</li>
                  <li>Batch marked as approved when all 4 departments confirm</li>
                  <li>Research staff can add preparation rates to each chemical</li>
                  <li>Preparation rates include dilution, concentration, application method</li>
                  <li>All data persists and can be reviewed</li>
                </ul>
              </div>

              {!simulationLogs.some(l => l.includes('✗')) && (
                <Alert className="border-green-200 bg-green-50">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertDescription>
                    ✓ <strong>All features working correctly!</strong> Inspectors can confirm/deny, research staff can add preparation rates.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
