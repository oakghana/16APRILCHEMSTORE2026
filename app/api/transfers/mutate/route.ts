import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  isAdminRole,
  isCentralKeeperRole,
  isDistrictOfficerRole,
  isHeadOfficeExecutiveRole,
  isRegionalManagerRole,
  isRegionalStoreKeeperRole,
  isZonalRole,
} from '@/lib/role-utils'
import { appendTransferWorkflowMarker, assertTransferPersistence, isMissingColumnError, mapTransferStatusForDatabase } from '@/utils/transfer-stock-validation'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

function toNumber(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

async function moveApprovedStock(supabase: ReturnType<typeof createClient>, transfer: any) {
  const quantity = toNumber(transfer.quantity)
  const chemicalId = toNumber(transfer.chemical_id)
  const fromDistrictId = toNumber(transfer.from_district_id)
  const toDistrictId = toNumber(transfer.to_district_id)

  if (!quantity || !chemicalId || !fromDistrictId || !toDistrictId) {
    throw new Error('Transfer details are incomplete for stock movement.')
  }

  const { data: fromStock, error: fromStockError } = await supabase
    .from('chemical_stock')
    .select('id, current_stock')
    .eq('chemical_id', chemicalId)
    .eq('location_id', fromDistrictId)
    .maybeSingle()

  if (fromStockError) {
    throw new Error(fromStockError.message)
  }

  const availableStock = Number(fromStock?.current_stock || 0)
  if (availableStock < quantity) {
    throw new Error(`Insufficient source stock. Available: ${availableStock}`)
  }

  if (fromStock?.id) {
    const { error: deductError } = await supabase
      .from('chemical_stock')
      .update({ current_stock: Math.max(0, availableStock - quantity) })
      .eq('id', fromStock.id)

    if (deductError) {
      throw new Error(deductError.message)
    }
  }

  const { data: toStock, error: toStockError } = await supabase
    .from('chemical_stock')
    .select('id, current_stock')
    .eq('chemical_id', chemicalId)
    .eq('location_id', toDistrictId)
    .maybeSingle()

  if (toStockError) {
    throw new Error(toStockError.message)
  }

  if (toStock?.id) {
    const { error: addError } = await supabase
      .from('chemical_stock')
      .update({ current_stock: Number(toStock.current_stock || 0) + quantity })
      .eq('id', toStock.id)

    if (addError) {
      throw new Error(addError.message)
    }
  } else {
    const { error: insertError } = await supabase.from('chemical_stock').insert({
      chemical_id: chemicalId,
      location_id: toDistrictId,
      current_stock: quantity,
      minimum_stock: 0,
      maximum_stock: 10000,
    })

    if (insertError) {
      throw new Error(insertError.message)
    }
  }
}

async function updateTransferWithFallback(
  supabase: ReturnType<typeof createClient>,
  transferId: number,
  updatePayload: Record<string, any>
) {
  const nextPayload = { ...updatePayload }
  const optionalColumns = [
    'updated_at',
    'approved_by',
    'approved_at',
    'rejection_reason',
    'deleted_at',
    'issued_by',
    'issued_at',
    'received_by',
    'received_at',
  ]

  while (true) {
    const result = await supabase
      .from('stock_transfer_requests')
      .update(nextPayload)
      .eq('id', transferId)
      .select('*')
      .maybeSingle()

    if (!result.error) {
      return result
    }

    const missingColumn = optionalColumns.find(
      (column) => Object.prototype.hasOwnProperty.call(nextPayload, column) && isMissingColumnError(result.error, column)
    )

    if (!missingColumn) {
      return result
    }

    delete nextPayload[missingColumn]
  }
}

export async function POST(request: NextRequest) {
  try {
    const { action, requestId, userId, payload } = await request.json()

    const normalizedAction = String(action || '').trim()
    const transferId = toNumber(requestId)
    const actorId = toNumber(userId)

    if (!normalizedAction || !transferId || !actorId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const supabase = getSupabaseAdmin()
    const now = new Date().toISOString()

    const { data: actor, error: actorError } = await supabase
      .from('qcc_users')
      .select('id, full_name, location_id, region_id, status, is_deactivated, user_roles(name)')
      .eq('id', actorId)
      .maybeSingle()

    if (actorError || !actor) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const actorInactive = actor.is_deactivated === true || actor.status === 'inactive' || actor.status === 'deactivated'
    if (actorInactive) {
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    const roleName = String((actor.user_roles as any)?.name || '')

    const { data: transfer, error: transferError } = await supabase
      .from('stock_transfer_requests')
      .select('*')
      .eq('id', transferId)
      .maybeSingle()

    if (transferError || !transfer) {
      return NextResponse.json({ error: 'Transfer request not found' }, { status: 404 })
    }

    if (normalizedAction === 'update') {
      const canUpdate =
        isAdminRole(roleName) ||
        Number(transfer.requested_by) === actorId ||
        isRegionalManagerRole(roleName) ||
        isHeadOfficeExecutiveRole(roleName)

      if (!canUpdate) {
        return NextResponse.json({ error: 'You are not authorized to update this transfer' }, { status: 403 })
      }

      const updatePayload: Record<string, any> = {
        updated_at: now,
      }

      for (const key of ['chemical_id', 'from_district_id', 'to_district_id', 'quantity', 'reason', 'status', 'approved_by', 'approved_at']) {
        if (payload?.[key] !== undefined) {
          updatePayload[key] = key === 'status' ? mapTransferStatusForDatabase(String(payload[key])) : payload[key]
        }
      }

      const { data: updatedRow, error: updateError } = await updateTransferWithFallback(supabase, transferId, updatePayload)

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 400 })
      }

      const persisted = assertTransferPersistence(updatedRow, 'update')
      return NextResponse.json({ success: true, transfer: persisted })
    }

    if (normalizedAction === 'approve') {
      const canApprove = isAdminRole(roleName) || isRegionalManagerRole(roleName) || isHeadOfficeExecutiveRole(roleName)
      if (!canApprove) {
        return NextResponse.json({ error: 'You are not authorized to approve this transfer' }, { status: 403 })
      }

      const nextStatus = String(payload?.status || '').trim()
      if (!['approved', 'pending_ho_approval', 'ho_approved'].includes(nextStatus)) {
        return NextResponse.json({ error: 'Invalid approval status' }, { status: 400 })
      }

      const updatePayload: Record<string, any> = {
        status: mapTransferStatusForDatabase(nextStatus),
        approved_by: actorId,
        approved_at: now,
        updated_at: now,
      }

      if (payload?.reason !== undefined) {
        updatePayload.reason = payload.reason
      }

      const { data: approvedRow, error: approveError } = await updateTransferWithFallback(supabase, transferId, updatePayload)

      if (approveError) {
        return NextResponse.json({ error: approveError.message }, { status: 400 })
      }

      const persisted = assertTransferPersistence(approvedRow, 'approval')

      if (nextStatus === 'approved') {
        await moveApprovedStock(supabase, persisted)
      }

      return NextResponse.json({ success: true, transfer: persisted })
    }

    if (normalizedAction === 'reject') {
      const canReject = isAdminRole(roleName) || isRegionalManagerRole(roleName) || isHeadOfficeExecutiveRole(roleName)
      if (!canReject) {
        return NextResponse.json({ error: 'You are not authorized to reject this transfer' }, { status: 403 })
      }

      const { data: rejectedRow, error: rejectError } = await updateTransferWithFallback(supabase, transferId, {
        status: 'rejected',
        rejection_reason: String(payload?.rejection_reason || ''),
        approved_by: actorId,
        approved_at: now,
        updated_at: now,
      })

      if (rejectError) {
        return NextResponse.json({ error: rejectError.message }, { status: 400 })
      }

      return NextResponse.json({ success: true, transfer: assertTransferPersistence(rejectedRow, 'rejection') })
    }

    if (normalizedAction === 'issue') {
      const canIssue = isAdminRole(roleName) || isCentralKeeperRole(roleName)
      if (!canIssue) {
        return NextResponse.json({ error: 'You are not authorized to issue this transfer' }, { status: 403 })
      }

      const { data: issuedRow, error: issueError } = await updateTransferWithFallback(supabase, transferId, {
        status: mapTransferStatusForDatabase('issued_to_region'),
        issued_by: actorId,
        issued_at: now,
        updated_at: now,
        reason: appendTransferWorkflowMarker(
          appendTransferWorkflowMarker(transfer.reason, 'ho-issued-to-region'),
          'voucher-saved'
        ),
      })

      if (issueError) {
        return NextResponse.json({ error: issueError.message }, { status: 400 })
      }

      return NextResponse.json({ success: true, transfer: assertTransferPersistence(issuedRow, 'issuance') })
    }

    if (normalizedAction === 'receive') {
      const canReceive = isAdminRole(roleName) || isDistrictOfficerRole(roleName) || isRegionalStoreKeeperRole(roleName) || isZonalRole(roleName)
      if (!canReceive) {
        return NextResponse.json({ error: 'You are not authorized to confirm receipt' }, { status: 403 })
      }

      const { data: receivedRow, error: receiveError } = await updateTransferWithFallback(supabase, transferId, {
        status: mapTransferStatusForDatabase('received'),
        received_by: actorId,
        received_at: now,
        updated_at: now,
        reason: appendTransferWorkflowMarker(transfer.reason, 'transfer-received'),
      })

      if (receiveError) {
        return NextResponse.json({ error: receiveError.message }, { status: 400 })
      }

      return NextResponse.json({ success: true, transfer: assertTransferPersistence(receivedRow, 'receipt confirmation') })
    }

    if (normalizedAction === 'soft-delete') {
      const canDelete = isAdminRole(roleName) || Number(transfer.requested_by) === actorId
      if (!canDelete) {
        return NextResponse.json({ error: 'You are not authorized to delete this transfer' }, { status: 403 })
      }

      const { data: deletedRow, error: deleteError } = await supabase
        .from('stock_transfer_requests')
        .update({ deleted_at: now, updated_at: now })
        .eq('id', transferId)
        .select('*')
        .maybeSingle()

      if (deleteError && isMissingColumnError(deleteError, 'deleted_at')) {
        const { error: hardDeleteError } = await supabase
          .from('stock_transfer_requests')
          .delete()
          .eq('id', transferId)

        if (hardDeleteError) {
          return NextResponse.json({ error: hardDeleteError.message }, { status: 400 })
        }

        return NextResponse.json({ success: true, transfer: { ...transfer, id: transferId, deleted_at: now } })
      }

      if (deleteError) {
        return NextResponse.json({ error: deleteError.message }, { status: 400 })
      }

      return NextResponse.json({ success: true, transfer: assertTransferPersistence(deletedRow, 'deletion') })
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 })
  } catch (error: any) {
    console.error('Error mutating transfer request:', error)
    return NextResponse.json(
      { error: error?.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
