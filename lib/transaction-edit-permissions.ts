'use client'

// Helper functions for transaction edit permissions
// Determines if a user can edit a transaction based on their role and relationship to the transaction

interface TransactionEditContext {
  userId: number | string
  userRole: string
  transactionCreatorId: number | string
  transactionType: string
  userLocationId?: number
  transactionLocationId?: number
  userRegionId?: number
  transactionRegionId?: number
}

/**
 * Check if a user can edit a transaction
 * Rules:
 * - Transaction creator can always edit their own transaction (if not yet finalized)
 * - Admin can edit any transaction
 * - HO Executive can edit any transaction
 * - Regional/District Keepers can only edit transactions in their location/region
 * - Finalized/approved transactions cannot be edited
 */
export function canUserEditTransaction(context: TransactionEditContext): boolean {
  const {
    userId,
    userRole,
    transactionCreatorId,
    transactionType,
    userLocationId,
    transactionLocationId,
    userRegionId,
    transactionRegionId,
  } = context

  // Admin and HO Executive can edit any transaction
  if (userRole === 'Administrator' || userRole === 'Head Office Executive') {
    return true
  }

  // Transaction creator can edit their own transaction (if status allows)
  if (userId === transactionCreatorId) {
    return true
  }

  // Regional/District keepers can edit transactions in their location/region
  if (
    userRole === 'Regional Store Keeper' ||
    userRole === 'District Store Keeper' ||
    userRole === 'Regional Staff' ||
    userRole === 'District Staff'
  ) {
    // Can edit if same location
    if (userLocationId && transactionLocationId && userLocationId === transactionLocationId) {
      return true
    }
    // Can edit if same region
    if (userRegionId && transactionRegionId && userRegionId === transactionRegionId) {
      return true
    }
  }

  // HO Central Keeper can edit transactions at HO
  if (userRole === 'Head Office Central Stores Keeper') {
    return true
  }

  return false
}

/**
 * Get available actions for a transaction based on user role
 */
export function getAvailableTransactionActions(context: TransactionEditContext) {
  const canEdit = canUserEditTransaction(context)

  return {
    canEdit,
    canDelete: canEdit && isTransactionDeletable(context.transactionType),
    canApprove: isApprovalRole(context.userRole),
    canReject: isApprovalRole(context.userRole),
    canPrint: true, // Everyone can print
    canExport: isApprovalRole(context.userRole) || context.userId === context.transactionCreatorId,
  }
}

/**
 * Check if user has approval role
 */
function isApprovalRole(userRole: string): boolean {
  return (
    userRole === 'Regional Manager' ||
    userRole === 'Head Office Executive' ||
    userRole === 'Administrator'
  )
}

/**
 * Check if transaction type can be deleted
 * IMPORTANT: Transaction deletion is DISABLED to preserve data integrity.
 * Only chemicals can be permanently deleted (via chemical-list.tsx Admin function).
 * All other records should be soft-deleted/deactivated instead.
 */
function isTransactionDeletable(transactionType: string): boolean {
  // Transaction deletion is disabled to protect data integrity
  // Users should deactivate records instead of deleting them
  // Only the Admin permanent delete for chemicals is allowed (handled separately)
  return false
}

/**
 * Get transaction edit restrictions message
 * Provides clear, human-friendly reasons why editing is blocked
 */
export function getTransactionEditRestrictionMessage(context: TransactionEditContext): string {
  const { userRole, transactionCreatorId, userId, transactionType, userLocationId, transactionLocationId, userRegionId, transactionRegionId } = context

  if (userId === transactionCreatorId) {
    return 'You created this transaction and can edit it.'
  }

  if (userRole === 'Administrator' || userRole === 'Head Office Executive') {
    return 'You have full system access to edit this transaction.'
  }

  // Check if it's a location/region mismatch
  if (userLocationId && transactionLocationId && userLocationId !== transactionLocationId) {
    return 'This transaction belongs to a different location. Only staff at the transaction location or administrators can edit it.'
  }

  if (userRegionId && transactionRegionId && userRegionId !== transactionRegionId) {
    return 'This transaction belongs to a different region. Please contact the regional manager or administrator if changes are needed.'
  }

  // Check if it's been worked on by someone else
  if (transactionType.includes('approved') || transactionType.includes('finalized')) {
    return 'This transaction has been approved or finalized. Approved transactions cannot be modified to maintain audit integrity. Please contact your supervisor if corrections are needed.'
  }

  if (transactionType.includes('rejected')) {
    return 'This transaction was rejected. You may create a new request instead.'
  }

  return 'You do not have permission to edit this transaction. Only the creator, administrators, or authorized personnel at the transaction location can make changes.'
}

/**
 * Get a shorter, more concise restriction message for tooltips
 */
export function getShortRestrictionMessage(context: TransactionEditContext): string {
  const { userRole, transactionCreatorId, userId, transactionType, userLocationId, transactionLocationId } = context

  if (userId === transactionCreatorId) {
    return 'Your transaction - editable'
  }

  if (userRole === 'Administrator' || userRole === 'Head Office Executive') {
    return 'Full access'
  }

  if (userLocationId && transactionLocationId && userLocationId !== transactionLocationId) {
    return 'Different location'
  }

  if (transactionType.includes('approved')) {
    return 'Already approved'
  }

  if (transactionType.includes('rejected')) {
    return 'Rejected - create new'
  }

  return 'No edit permission'
}
