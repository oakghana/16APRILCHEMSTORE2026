import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

/**
 * POST /api/inspections/batch-status
 * Returns inspection statuses for the given receipt batch numbers.
 * Uses service-role client to bypass RLS so all roles (storekeepers, procurement, etc.)
 * can see inspection outcomes on the receipt list without needing direct table access.
 *
 * Body: { batch_numbers: string[] }
 * Response: { [batch_number: string]: 'completed' | 'rejected' | 'pending' | '' }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const batchNumbers: string[] = Array.isArray(body?.batch_numbers) ? body.batch_numbers : []

    if (batchNumbers.length === 0) {
      return NextResponse.json({})
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Primary: direct lookup via receipt_batch_numbers array column
    const { data: directRequests, error: directError } = await supabaseAdmin
      .from('inspection_requests')
      .select('status, receipt_batch_numbers')
      .overlaps('receipt_batch_numbers', batchNumbers)

    const statusMap: Record<string, string> = {}

    const normalize = (s?: string | null): string => {
      const v = String(s || '').trim().toLowerCase()
      if (!v) return ''
      if (v === 'approved' || v === 'completed') return 'completed'
      if (v === 'rejected') return 'rejected'
      return 'pending'
    }

    const priority = (s?: string): number => {
      if (s === 'rejected') return 3
      if (s === 'completed') return 2
      if (s === 'pending') return 1
      return 0
    }

    const setIfHigher = (bn: string, status: string) => {
      const current = statusMap[bn]
      if (priority(status) > priority(current)) statusMap[bn] = status
    }

    if (!directError) {
      for (const req of directRequests || []) {
        const status = normalize((req as any).status)
        if (!status) continue
        for (const bn of ((req as any).receipt_batch_numbers as string[] | null) || []) {
          if (batchNumbers.includes(bn)) setIfHigher(bn, status)
        }
      }
    }

    // Fallback: traverse inspection_batches → inspection_requests for older records
    // that predate the receipt_batch_numbers column.
    const missing = batchNumbers.filter((bn) => !statusMap[bn])
    if (missing.length > 0) {
      const { data: batches } = await supabaseAdmin
        .from('inspection_batches')
        .select('batch_number, inspection_id')
        .in('batch_number', missing)

      const inspectionIds = Array.from(
        new Set((batches || []).map((b: any) => b.inspection_id).filter(Boolean))
      )

      if (inspectionIds.length > 0) {
        const { data: requests } = await supabaseAdmin
          .from('inspection_requests')
          .select('id, status')
          .in('id', inspectionIds)

        const reqStatusById = new Map<string, string>(
          (requests || []).map((r: any) => [String(r.id), normalize(r.status)])
        )

        for (const row of batches || []) {
          const bn = String((row as any).batch_number || '').trim()
          if (!bn) continue
          const status = reqStatusById.get(String((row as any).inspection_id)) || ''
          if (status) setIfHigher(bn, status)
        }
      }
    }

    return NextResponse.json(statusMap)
  } catch (err: any) {
    console.error('[batch-status] Error:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
