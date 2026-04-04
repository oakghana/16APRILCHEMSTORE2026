/**
 * REQUEST CREATION UTILITY WITH REGION-BASED AUTO-ROUTING
 * 
 * Ensures all requests automatically route to the correct Regional Manager
 * based on the requester's location-to-region hierarchy
 */

import { createClient } from '@/lib/supabase/client'
import { getRegionConfigForLocation, autoAssignRegionalManager } from './region-approval-system'

export interface RequestCreationOptions {
  transactionType: 'requisition' | 'restock' | 'transfer' | 'return'
  requesterId: number
  requestingLocationId: number
  details: Record<string, any>
}

/**
 * Create a request with automatic Regional Manager routing
 * 
 * This ensures:
 * 1. District/Zonal officers' requests route to their region's RM
 * 2. Regional staff requests route to Regional Manager
 * 3. HO staff requests don't route through RM
 */
export async function createRequestWithRegionalRouting(
  options: RequestCreationOptions
): Promise<{
  success: boolean
  request_id?: number
  regional_manager_id?: number
  error?: string
  routingInfo?: {
    routed_to_rm: boolean
    region_name: string
    rm_name: string
  }
}> {
  const supabase = createClient()
  const { transactionType, requesterId, requestingLocationId, details } = options

  console.log('[v0] Creating request with region-based routing:', {
    type: transactionType,
    requester_id: requesterId,
    location_id: requestingLocationId
  })

  // Get requester details
  const { data: requester, error: reqError } = await supabase
    .from('qcc_users')
    .select(`
      id,
      full_name,
      location_id,
      region_id,
      user_roles(name)
    `)
    .eq('id', requesterId)
    .single()

  if (reqError || !requester) {
    return {
      success: false,
      error: 'Requester not found or invalid'
    }
  }

  // Determine if this request should route to Regional Manager
  const requesterRole = requester.user_roles?.name || ''
  const shouldRouteToRM = 
    requesterRole.toLowerCase().includes('district') ||
    requesterRole.toLowerCase().includes('zonal') ||
    requesterRole.toLowerCase().includes('officer')

  let regionalManagerId: number | undefined

  if (shouldRouteToRM) {
    // Get the region configuration for this location
    const regionConfig = await getRegionConfigForLocation(requestingLocationId)

    if (!regionConfig?.is_active) {
      return {
        success: false,
        error: regionConfig?.error || 'Region configuration invalid for this location'
      }
    }

    regionalManagerId = regionConfig.regional_manager_id

    console.log('[v0] Request will route to Regional Manager:', {
      rm_id: regionalManagerId,
      rm_name: regionConfig.regional_manager_name,
      region: regionConfig.region_name
    })
  }

  // Now create the request with the appropriate table/columns
  let insertData: any = {
    requester_id: requesterId,
    requesting_location_id: requestingLocationId,
    requesting_officer_role: requesterRole,
    created_at: new Date().toISOString(),
    status: 'pending'
  }

  // Add region-based routing fields
  if (shouldRouteToRM && regionalManagerId) {
    insertData.regional_manager_id = regionalManagerId
    insertData.regional_status = 'pending'
  }

  // Add transaction-specific fields
  const { ...additionalFields } = details

  try {
    let response

    switch (transactionType) {
      case 'restock':
        response = await supabase
          .from('stock_restock_requests')
          .insert([
            {
              ...insertData,
              chemical_id: additionalFields.chemical_id,
              requested_quantity: additionalFields.quantity,
              measurement_unit: additionalFields.unit,
              reason: additionalFields.reason,
              regional_manager_id: regionalManagerId
            }
          ])
          .select()

        break

      case 'transfer':
        response = await supabase
          .from('stock_transfer_requests')
          .insert([
            {
              ...insertData,
              chemical_id: additionalFields.chemical_id,
              from_district_id: additionalFields.from_location,
              to_district_id: additionalFields.to_location,
              quantity: additionalFields.quantity,
              reason: additionalFields.reason
            }
          ])
          .select()

        break

      case 'return':
        response = await supabase
          .from('goods_return_requests')
          .insert([
            {
              ...insertData,
              from_location_id: requestingLocationId,
              notes: additionalFields.notes
            }
          ])
          .select()

        break

      case 'requisition':
      default:
        response = await supabase
          .from('request_and_approval_workflow')
          .insert([
            {
              ...insertData,
              request_type: additionalFields.request_type || 'chemical_requisition',
              request_details: additionalFields.details,
              regional_manager_id: regionalManagerId,
              regional_manager_approval: shouldRouteToRM ? 'pending' : undefined
            }
          ])
          .select()

        break
    }

    if (response?.error) {
      console.error('[v0] Request creation error:', response.error)
      return {
        success: false,
        error: response.error.message
      }
    }

    const createdRequest = response?.data?.[0]

    console.log('[v0] Request created successfully:', {
      id: createdRequest?.id,
      type: transactionType,
      routed_to_rm: shouldRouteToRM
    })

    return {
      success: true,
      request_id: createdRequest?.id,
      regional_manager_id: regionalManagerId,
      routingInfo: {
        routed_to_rm: shouldRouteToRM,
        region_name: (await getRegionConfigForLocation(requestingLocationId))?.region_name || 'Unknown',
        rm_name: (await getRegionConfigForLocation(requestingLocationId))?.regional_manager_name || 'Unknown'
      }
    }
  } catch (error: any) {
    console.error('[v0] Exception creating request:', error)
    return {
      success: false,
      error: error.message || 'Failed to create request'
    }
  }
}

/**
 * Get workflow hint data for a request
 * Returns all information needed to display WorkflowHintDisplay
 */
export async function getWorkflowHintData(
  requestId: number,
  transactionType: 'requisition' | 'restock' | 'transfer' | 'return'
): Promise<{
  transactionId: string
  transactionType: string
  locationLevel: string
  currentStatus: string
  currentStep: number
  totalSteps: number
  flowName: string
  nextApprover?: {
    name: string
    role: string
    dueDate?: string
  }
  previousApprovals: Array<{
    approverName: string
    approverRole: string
    approvedAt: string
    notes?: string
  }>
  workflowPath: string[]
  rejectionReason?: string
  isRejected: boolean
} | null> {
  const supabase = createClient()

  console.log('[v0] Getting workflow hint data for:', transactionType, requestId)

  let request: any

  // Fetch the request based on type
  switch (transactionType) {
    case 'restock':
      const { data: restockReq } = await supabase
        .from('stock_restock_requests')
        .select(`
          *,
          chemicals(name),
          requesting_location:qcc_locations!requesting_location_id(name, type),
          regional_manager:qcc_users!regional_manager_id(full_name, email)
        `)
        .eq('id', requestId)
        .single()

      request = restockReq
      break

    case 'transfer':
      const { data: transferReq } = await supabase
        .from('stock_transfer_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      request = transferReq
      break

    case 'return':
      const { data: returnReq } = await supabase
        .from('goods_return_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      request = returnReq
      break

    case 'requisition':
    default:
      const { data: reqReq } = await supabase
        .from('request_and_approval_workflow')
        .select('*')
        .eq('id', requestId)
        .single()

      request = reqReq
      break
  }

  if (!request) {
    console.error('[v0] Request not found')
    return null
  }

  // Build workflow path and approval timeline
  const previousApprovals: Array<{
    approverName: string
    approverRole: string
    approvedAt: string
    notes?: string
  }> = []

  let workflowPath: string[] = []
  let currentStep = 1
  let totalSteps = 5
  let nextApprover: any = null
  let locationLevel = 'district'
  let flowName = 'Transaction Workflow'

  // Build approval timeline based on transaction type
  if (transactionType === 'restock') {
    flowName = 'Restock Request Workflow'
    workflowPath = [
      'District Officer',
      'Regional Manager',
      'HO Executive',
      'Store Keeper',
      'Issue/Dispatch'
    ]
    totalSteps = 5

    // Track approvals
    if (request.regional_status === 'approved' && request.regional_approved_at) {
      previousApprovals.push({
        approverName: request.regional_manager?.full_name || 'RM',
        approverRole: 'Regional Manager',
        approvedAt: new Date(request.regional_approved_at).toLocaleDateString(),
        notes: request.regional_notes
      })
      currentStep = 2
    }

    if (request.ho_status === 'approved') {
      previousApprovals.push({
        approverName: 'HO Executive',
        approverRole: 'Head Office Executive',
        approvedAt: new Date().toLocaleDateString(),
        notes: request.ho_notes
      })
      currentStep = 3
    }

    if (request.status === 'source_assigned') {
      currentStep = 4
    }

    if (request.status === 'issued') {
      currentStep = 5
    }

    // Determine next approver
    if (currentStep === 1) {
      nextApprover = { name: 'RM', role: 'Regional Manager' }
    } else if (currentStep === 2) {
      nextApprover = { name: 'Executive', role: 'HO Executive' }
    } else if (currentStep === 3) {
      nextApprover = { name: 'Store Keeper', role: 'Store Keeper' }
    }
  }

  const isRejected = request.status === 'rejected' || 
                     request.regional_status === 'rejected' ||
                     request.ho_status === 'rejected'

  return {
    transactionId: `${transactionType.toUpperCase()}-${requestId}`,
    transactionType,
    locationLevel,
    currentStatus: request.status,
    currentStep,
    totalSteps,
    flowName,
    nextApprover,
    previousApprovals,
    workflowPath,
    rejectionReason: request.rejection_reason,
    isRejected
  }
}
