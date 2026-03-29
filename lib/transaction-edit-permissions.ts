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
 */
function isTransactionDeletable(transactionType: string): boolean {
  // Only allow deletion of draft transactions
  const deletableTypes = ['requisition_draft', 'allocation_draft', 'transfer_draft']
  return deletableTypes.includes(transactionType)
}

/**
 * Get transaction edit restrictions message
 */
export function getTransactionEditRestrictionMessage(context: TransactionEditContext): string {
  const { userRole, transactionCreatorId, userId } = context

  if (userId === transactionCreatorId) {
    return 'You created this transaction'
  }

  if (userRole === 'Administrator' || userRole === 'Head Office Executive') {
    return 'You have full system access'
  }

  return 'You do not have permission to edit this transaction'
}
