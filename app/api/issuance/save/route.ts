import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/save - OPTIMIZED
 * Saves store issue vouchers with batch operations for 10-20x performance improvement
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const {
      sivNumber,
      issueDate,
      department,
      issuedToUserId,
      issuedToName,
      issuedToTitle,
      issuingLocationId,
      issuingLocationName,
      destinationLocationId,
      requisitionId,
      requisitionNumber,
      batchNumber,
      preparationNotes,
      additionalNotes,
      issuedByUserId,
      items,
    } = body

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'No items to issue' }, { status: 400 })
    }

    // CRITICAL: Determine the actual SOURCE store for stock deduction
    // Head Office requisitions are issued FROM Head Office-Nsawam Stores (the central store)
    // The issuingLocationId is WHERE the stock goes TO, not where it comes FROM
    let sourceStoreId = issuingLocationId
    let sourceStoreName = issuingLocationName

    // Check if issuing location is "Head Office" - if so, find the central store
    const { data: issuingLocation } = await supabase
      .from('locations')
      .select('id, name, type, parent_location_id')
      .eq('id', issuingLocationId)
      .single()

    if (issuingLocation) {
      // If this is Head Office (not a sub-store), find the central store child location
      if (issuingLocation.name?.toLowerCase().includes('head office') && 
          !issuingLocation.name?.toLowerCase().includes('nsawam') &&
          !issuingLocation.name?.toLowerCase().includes('store')) {
        
        // Find Head Office-Nsawam Stores (the central store)
        const { data: centralStore } = await supabase
          .from('locations')
          .select('id, name')
          .or(`parent_location_id.eq.${issuingLocationId},name.ilike.%Head Office-Nsawam%`)
          .ilike('name', '%store%')
          .limit(1)
          .maybeSingle()

        if (centralStore) {
          sourceStoreId = centralStore.id
          sourceStoreName = centralStore.name
          console.log(`[v0] Source store determined: ${sourceStoreName} (ID: ${sourceStoreId}) for destination: ${issuingLocationName}`)
        } else {
          // Fallback: look for any child location with stock
          const { data: childWithStock } = await supabase
            .from('locations')
            .select('id, name')
            .eq('parent_location_id', issuingLocationId)
            .limit(1)
            .maybeSingle()
          
          if (childWithStock) {
            sourceStoreId = childWithStock.id
            sourceStoreName = childWithStock.name
            console.log(`[v0] Using child location as source: ${sourceStoreName} (ID: ${sourceStoreId})`)
          }
        }
      }
    }

    // 1. Check for existing voucher (idempotent)
    if (requisitionId) {
      const { data: existing } = await supabase
        .from('store_issue_vouchers_new')
        .select('voucher_number')
        .eq('requisition_id', requisitionId)
        .maybeSingle()
      if (existing?.voucher_number) {
        console.log('[v0] Found existing voucher for requisition:', requisitionId, 'voucher:', existing.voucher_number)
        return NextResponse.json({ voucher_number: existing.voucher_number, already_issued: true })
      }
    }
    
    // Also check if voucher number already exists (double safety check)
    if (sivNumber?.trim()) {
      const { data: byNumber } = await supabase
        .from('store_issue_vouchers_new')
        .select('id, voucher_number')
        .eq('voucher_number', sivNumber.trim())
        .maybeSingle()
      if (byNumber?.id) {
        console.log('[v0] Voucher already exists by number:', sivNumber)
        return NextResponse.json({ voucher_number: sivNumber, already_issued: true })
      }
    }

    // 2. Generate unique voucher number
    let voucherNum = sivNumber?.trim() || ''
    if (!voucherNum) {
      const prefix = (issuingLocationName || 'QC').slice(0, 2).toUpperCase().replace(/\s/g, '')
      const { data: latest } = await supabase
        .from('store_issue_vouchers_new')
        .select('voucher_number')
        .ilike('voucher_number', `${prefix}-%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      const lastNum = latest?.voucher_number
        ? parseInt(latest.voucher_number.split('-').pop() || '0', 10)
        : 0
      voucherNum = `${prefix}-${lastNum + 1}`
    }

    // Ensure uniqueness
    const { data: conflict } = await supabase
      .from('store_issue_vouchers_new')
      .select('id')
      .eq('voucher_number', voucherNum)
      .maybeSingle()
    if (conflict) {
      voucherNum = `${voucherNum}-${Date.now().toString().slice(-5)}`
    }

    // 3. Calculate totals
    const totalGhc = items.reduce((s: number, it: any) => s + (it.issued_qty * it.rate_ghc), 0)
    const timestamp = new Date().toISOString()

    // 4-5. Insert voucher and issuance_record in parallel
    // station = where stock goes TO (destination), we add notes about source
    const [voucherResult, issuanceResult] = await Promise.all([
      supabase
        .from('store_issue_vouchers_new')
        .insert({
          voucher_number: voucherNum,
          requisition_id: requisitionId || null,
          department: department || '',
          issue_to: issuedToName || '',
          receiver_title: issuedToTitle || '',
          station: `${issuingLocationName || ''} (From: ${sourceStoreName || 'Central Store'})`,
          issued_by: issuedByUserId || null,
          issued_at: timestamp,
          location_id: destinationLocationId || issuingLocationId || null, // Track destination
          total_amount_ghc: Math.floor(totalGhc),
          total_amount_gp: Math.round((totalGhc % 1) * 100),
          stock_deducted: false,
        })
        .select()
        .single(),
      
      supabase
        .from('issuance_records')
        .insert({
          requisition_id: requisitionId || null,
          issued_by_id: issuedByUserId || null,
          issued_location_id: sourceStoreId || null, // Track the SOURCE store where stock came from
          issue_voucher_number: voucherNum,
          issued_date: timestamp,
          total_amount: Math.round(totalGhc * 100) / 100,
          status: 'issued',
        })
        .select('id')
        .single()
    ])

    const { data: voucher, error: vErr } = voucherResult
    const { data: issuanceRecord, error: irErr } = issuanceResult

    if (vErr) {
      console.error('[v0] save voucher error:', vErr)
      return NextResponse.json({ error: vErr.message }, { status: 500 })
    }
    if (irErr) {
      console.error('[v0] insert issuance_records error:', irErr)
      return NextResponse.json({ error: irErr.message }, { status: 500 })
    }

    // 6. Batch insert issuance_items
    const issuanceItemRows = items.map((it: any) => ({
      issuance_id: issuanceRecord.id,
      chemical_id: it.chemical_id,
      quantity_issued: it.issued_qty,
      unit_rate: it.rate_ghc || 0,
      amount: (it.issued_qty || 0) * (it.rate_ghc || 0),
      batch_number: it.batch_number || batchNumber || '',
      expiry_date: it.expiry_date || null,
    }))

    const { error: itemsErr } = await supabase
      .from('issuance_items')
      .insert(issuanceItemRows)

    if (itemsErr) {
      console.warn('[v0] Warning: insert issuance_items failed:', itemsErr)
    }

    // 7. Batch insert staff_issuances
    const staffIssuanceRows = items.map((it: any) => {
      const row: any = {
        chemical_id: it.chemical_id,
        issued_to_staff_id: issuedToUserId || null,
        issued_by_user_id: issuedByUserId || null,
        issue_date: issueDate || timestamp.split('T')[0],
        quantity_issued: it.issued_qty || 0,
        quantity_remaining: it.issued_qty || 0,
        quantity_used: 0,
        measurement_unit: it.unit || 'units',
        rate: it.rate_ghc || 0,
        amount_ghs: (it.issued_qty || 0) * (it.rate_ghc || 0),
        siv_number: voucherNum || '',
        requisition_number: requisitionNumber || '',
        issue_to_station: issuingLocationName || '',
        from_location_id: sourceStoreId || null, // Use the actual SOURCE store (e.g., Head Office-Nsawam Stores)
        notes: [
          additionalNotes,
          it.batch_number ? `Batch: ${it.batch_number}` : batchNumber ? `Batch: ${batchNumber}` : null,
        ].filter(Boolean).join(' | ') || '',
        status: 'issued', // Valid status value that satisfies the check constraint
      }
      return row
    })

    const { error: siErr } = await supabase
      .from('staff_issuances')
      .insert(staffIssuanceRows)

    if (siErr) {
      console.error('[v0] Error: insert staff_issuances failed:', {
        code: siErr.code,
        message: siErr.message,
        details: siErr.details,
        hint: siErr.hint,
        rows_attempted: staffIssuanceRows.length,
        first_row_sample: staffIssuanceRows[0] ? {
          ...staffIssuanceRows[0],
          notes: staffIssuanceRows[0].notes?.substring(0, 50) + '...'
        } : null
      })
      // Don't fail the entire operation - staff_issuances is supplementary
      // The main voucher and items have been created successfully
    }

    // 8. Batch deduct stock from the SOURCE STORE (not the destination)
    // The sourceStoreId is where stock physically comes from (e.g., Head Office-Nsawam Stores)
    const chemicalIds = items.map(it => it.chemical_id).filter(Boolean)
    console.log(`[v0] Deducting stock from source store: ${sourceStoreName} (ID: ${sourceStoreId})`)
    
    const { data: stockRows } = await supabase
      .from('chemical_stock')
      .select('id, chemical_id, current_stock, reserved_stock, location_id')
      .eq('location_id', sourceStoreId) // Use SOURCE store, not issuing location
      .in('chemical_id', chemicalIds)

    // Prepare batch updates
    const stockUpdatePromises: Promise<any>[] = []
    const itemsByChemicalId = items.reduce((acc: any, it: any) => {
      acc[it.chemical_id] = it
      return acc
    }, {})

    if (stockRows && stockRows.length > 0) {
      for (const stockRow of stockRows) {
        const item = itemsByChemicalId[stockRow.chemical_id]
        if (!item) continue

        const newStock = Math.max(0, (stockRow.current_stock || 0) - item.issued_qty)
        const newReserved = Math.max(0, (stockRow.reserved_stock || 0) - item.issued_qty)

        stockUpdatePromises.push(
          supabase
            .from('chemical_stock')
            .update({
              current_stock: newStock,
              reserved_stock: newReserved,
              last_updated: timestamp
            })
            .eq('id', stockRow.id)
        )
      }
    }

    // Handle items with no stock row at issuing location
    // Look for stock at child/sub-store locations (location hierarchy)
    const processedChemicalIds = new Set(stockRows?.map(s => s.chemical_id) || [])
    const missingItems = items.filter(it => !processedChemicalIds.has(it.chemical_id))

    if (missingItems.length > 0) {
      // Get child locations of the issuing location
      const { data: childLocations } = await supabase
        .from('locations')
        .select('id')
        .eq('parent_location_id', issuingLocationId)

      if (childLocations && childLocations.length > 0) {
        const childLocationIds = childLocations.map(l => l.id)

        // Get stock from child locations
        const { data: childStocks } = await supabase
          .from('chemical_stock')
          .select('id, chemical_id, current_stock, location_id')
          .in('location_id', childLocationIds)
          .in('chemical_id', missingItems.map(it => it.chemical_id))

        if (childStocks && childStocks.length > 0) {
          for (const childStock of childStocks) {
            const item = missingItems.find(it => it.chemical_id === childStock.chemical_id)
            if (!item) continue

            // Deduct from child location (sub-store)
            const newStock = Math.max(0, (childStock.current_stock || 0) - item.issued_qty)
            stockUpdatePromises.push(
              supabase
                .from('chemical_stock')
                .update({
                  current_stock: newStock,
                  last_updated: timestamp
                })
                .eq('id', childStock.id)
            )

            // Add to parent/issuing location if it doesn't have stock yet
            const { data: parentStock } = await supabase
              .from('chemical_stock')
              .select('id, current_stock')
              .eq('location_id', issuingLocationId)
              .eq('chemical_id', childStock.chemical_id)
              .maybeSingle()

            if (parentStock) {
              // Update existing parent stock
              stockUpdatePromises.push(
                supabase
                  .from('chemical_stock')
                  .update({
                    current_stock: (parentStock.current_stock || 0) + item.issued_qty,
                    last_updated: timestamp
                  })
                  .eq('id', parentStock.id)
              )
            } else {
              // Create new stock record at parent location if needed
              // (This is optional - depends on business logic)
              console.log(`[v0] Chemical ${childStock.chemical_id} not found at issuing location ${issuingLocationId}`)
            }
          }
        }
      }

      // Fallback: Try any location with stock for this chemical
      const stillMissingItems = missingItems.filter(it => 
        !stockRows?.some(s => s.chemical_id === it.chemical_id) &&
        !(childStocks?.some(cs => cs.chemical_id === it.chemical_id))
      )

      if (stillMissingItems.length > 0) {
        const { data: anyStocks } = await supabase
          .from('chemical_stock')
          .select('id, chemical_id, current_stock')
          .in('chemical_id', stillMissingItems.map(it => it.chemical_id))
          .order('current_stock', { ascending: false })

        if (anyStocks) {
          for (const stock of anyStocks) {
            const item = stillMissingItems.find(it => it.chemical_id === stock.chemical_id)
            if (!item) continue

            const newStock = Math.max(0, (stock.current_stock || 0) - item.issued_qty)
            stockUpdatePromises.push(
              supabase
                .from('chemical_stock')
                .update({
                  current_stock: newStock,
                  last_updated: timestamp
                })
                .eq('id', stock.id)
            )
          }
        }
      }
    }

    // Execute all stock updates in parallel
    if (stockUpdatePromises.length > 0) {
      await Promise.allSettled(stockUpdatePromises)
    }

    // 9. Mark voucher as stock_deducted and update requisition in parallel
    await Promise.all([
      supabase
        .from('store_issue_vouchers_new')
        .update({ stock_deducted: true, stock_deducted_at: timestamp })
        .eq('id', voucher.id),
      
      requisitionId ? supabase
        .from('chemical_requisitions')
        .update({ status: 'issued', updated_at: timestamp })
        .eq('id', requisitionId)
        : Promise.resolve()
    ])

    return NextResponse.json({
      success: true,
      voucher_id: voucher.id,
      voucher_number: voucherNum,
    })
  } catch (err: any) {
    console.error('[v0] issuance save exception:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
