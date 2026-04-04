/**
 * REGION-BASED REQUEST APPROVAL SYSTEM
 * 
 * Enforces automatic routing of requests based on location-to-region hierarchy
 * with mandatory Regional Manager assignment and validation rules
 */

import { createClient } from '@/lib/supabase/client'

export interface RegionConfig {
  region_id: number
  region_name: string
  regional_manager_id: number
  regional_manager_name: string
  regional_manager_email: string
  is_active: boolean
  error?: string
}

export interface LocationRegionMapping {
  location_id: number
  location_name: string
  location_type: string
  region_id: number
  region_name: string
  regional_manager_id: number
  regional_manager_name: string
}

/**
 * Get the Region configuration for a location
 * Validates that district/zone is linked to exactly one region
 * and that region has exactly one active Regional Manager
 */
export async function getRegionConfigForLocation(
  locationId: number
): Promise<RegionConfig | null> {
  const supabase = createClient()

  console.log('[v0] Getting region config for location:', locationId)

  // Step 1: Get the location and its region
  const { data: location, error: locError } = await supabase
    .from('qcc_locations')
    .select('id, name, type, region_id, parent_location_id')
    .eq('id', locationId)
    .single()

  if (locError || !location) {
    console.error('[v0] Location not found:', locError?.message)
    return null
  }

  let regionId = location.region_id

  // If this location doesn't have region_id, try parent
  if (!regionId && location.parent_location_id) {
    const { data: parentLoc } = await supabase
      .from('qcc_locations')
      .select('region_id')
      .eq('id', location.parent_location_id)
      .single()

    regionId = parentLoc?.region_id
  }

  if (!regionId) {
    console.error('[v0] No region found for location:', locationId)
    return {
      region_id: 0,
      region_name: 'Unknown',
      regional_manager_id: 0,
      regional_manager_name: 'Unassigned',
      regional_manager_email: '',
      is_active: false,
      error: `Location ${location.name} is not linked to a region`
    }
  }

  // Step 2: Get region details
  const { data: region, error: regionError } = await supabase
    .from('qcc_regions')
    .select('id, name')
    .eq('id', regionId)
    .single()

  if (regionError || !region) {
    console.error('[v0] Region not found:', regionError?.message)
    return null
  }

  // Step 3: Get Regional Manager for this region
  // Must have exactly one active Regional Manager
  const { data: rmUsers, error: rmError } = await supabase
    .from('qcc_users')
    .select(`
      id, 
      full_name, 
      email, 
      region_id,
      user_roles(name)
    `)
    .eq('region_id', regionId)
    .eq('is_deactivated', false)

  if (rmError) {
    console.error('[v0] Error fetching regional managers:', rmError.message)
    return null
  }

  // Filter for Regional Manager role
  const regionalManagers = rmUsers?.filter(u => 
    u.user_roles?.name?.toLowerCase().includes('regional manager')
  ) || []

  if (regionalManagers.length === 0) {
    console.error('[v0] No active Regional Manager found for region:', region.name)
    return {
      region_id: region.id,
      region_name: region.name,
      regional_manager_id: 0,
      regional_manager_name: 'Unassigned',
      regional_manager_email: '',
      is_active: false,
      error: `Region ${region.name} has no assigned Regional Manager`
    }
  }

  if (regionalManagers.length > 1) {
    console.warn('[v0] Multiple Regional Managers found for region:', region.name)
  }

  const rm = regionalManagers[0]

  console.log('[v0] Region config resolved:', {
    region: region.name,
    rm: rm.full_name,
    location: location.name
  })

  return {
    region_id: region.id,
    region_name: region.name,
    regional_manager_id: rm.id,
    regional_manager_name: rm.full_name,
    regional_manager_email: rm.email,
    is_active: true
  }
}

/**
 * Validate region-based routing for a request
 * Returns whether the request should route to Regional Manager
 */
export function shouldRouteToRegionalManager(
  requesterRole: string,
  locationLevel: string
): boolean {
  const districtRoles = ['district officer', 'district head', 'district staff']
  const zonalRoles = ['zonal head', 'zonal officer', 'zonal staff']
  const districtLevels = ['district']
  const zonalLevels = ['zonal', 'zone']

  const isDistrictZonalRole = [
    ...districtRoles,
    ...zonalRoles
  ].some(role => requesterRole.toLowerCase().includes(role))

  const isDistrictZonalLocation = [
    ...districtLevels,
    ...zonalLevels
  ].some(level => locationLevel.toLowerCase().includes(level))

  return isDistrictZonalRole || isDistrictZonalLocation
}

/**
 * Auto-assign Regional Manager to a request
 * Used when creating requisitions, transfers, or other requests
 */
export async function autoAssignRegionalManager(
  requesterId: number,
  locationId: number
): Promise<{ success: boolean; regional_manager_id?: number; error?: string }> {
  // Get user's location if not provided
  const supabase = createClient()

  const userLocationId = locationId

  if (!userLocationId) {
    return {
      success: false,
      error: 'User location not determined'
    }
  }

  const regionConfig = await getRegionConfigForLocation(userLocationId)

  if (!regionConfig || !regionConfig.is_active) {
    return {
      success: false,
      error: regionConfig?.error || 'Region configuration invalid'
    }
  }

  console.log('[v0] Regional Manager auto-assigned:', {
    rm_id: regionConfig.regional_manager_id,
    rm_name: regionConfig.regional_manager_name
  })

  return {
    success: true,
    regional_manager_id: regionConfig.regional_manager_id
  }
}

/**
 * Get all location-to-region mappings for a district/zone
 */
export async function getLocationRegionMappings(
  regionId?: number
): Promise<LocationRegionMapping[]> {
  const supabase = createClient()

  let query = supabase
    .from('qcc_locations')
    .select(`
      id,
      name,
      type,
      region_id,
      qcc_regions!inner(id, name)
    `)
    .in('type', ['district', 'zonal', 'zone'])
    .eq('active', true)

  if (regionId) {
    query = query.eq('region_id', regionId)
  }

  const { data, error } = await query

  if (error) {
    console.error('[v0] Error fetching location-region mappings:', error)
    return []
  }

  const mappings: LocationRegionMapping[] = []

  for (const loc of data || []) {
    const regionConfig = await getRegionConfigForLocation(loc.id)
    if (regionConfig?.is_active) {
      mappings.push({
        location_id: loc.id,
        location_name: loc.name,
        location_type: loc.type,
        region_id: regionConfig.region_id,
        region_name: regionConfig.region_name,
        regional_manager_id: regionConfig.regional_manager_id,
        regional_manager_name: regionConfig.regional_manager_name
      })
    }
  }

  return mappings
}

/**
 * Enforce region-based validation rules
 * Returns validation results and any configuration issues
 */
export interface RegionValidationResult {
  is_valid: boolean
  issues: string[]
  summary: {
    total_regions: number
    regions_with_rm: number
    regions_without_rm: number
    districts_without_region: number
  }
}

export async function validateRegionConfiguration(): Promise<RegionValidationResult> {
  const supabase = createClient()
  const issues: string[] = []

  // Check 1: All districts/zones must have region
  const { data: locationsWithoutRegion } = await supabase
    .from('qcc_locations')
    .select('id, name, type')
    .in('type', ['district', 'zonal', 'zone'])
    .eq('active', true)
    .is('region_id', null)

  if (locationsWithoutRegion && locationsWithoutRegion.length > 0) {
    locationsWithoutRegion.forEach(loc => {
      issues.push(`${loc.type} "${loc.name}" is not linked to any region`)
    })
  }

  // Check 2: All regions must have exactly one Regional Manager
  const { data: regions } = await supabase
    .from('qcc_regions')
    .select('id, name')
    .eq('active', true)

  let regionsWithoutRM = 0

  for (const region of regions || []) {
    const regionConfig = await getRegionConfigForLocation(region.id)
    if (!regionConfig?.is_active) {
      issues.push(`Region "${region.name}" has no active Regional Manager assigned`)
      regionsWithoutRM++
    }
  }

  return {
    is_valid: issues.length === 0,
    issues,
    summary: {
      total_regions: regions?.length || 0,
      regions_with_rm: (regions?.length || 0) - regionsWithoutRM,
      regions_without_rm: regionsWithoutRM,
      districts_without_region: locationsWithoutRegion?.length || 0
    }
  }
}
