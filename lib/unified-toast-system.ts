/**
 * Unified Toast/Notification System for CHEMSTORE
 * Single source of truth for all toast notifications
 * Replaces both toast-notifications.ts and sleek-toast-notifications.tsx
 */

import { toast as sonnerToast } from 'sonner'
import { ReactNode } from 'react'

// Toast types and configuration
export type ToastType = 'success' | 'error' | 'info' | 'warning' | 'loading' | 'pending' | 'approved'

export interface ToastOptions {
  duration?: number
  dismissible?: boolean
  id?: string
  action?: {
    label: string
    onClick: () => void
  }
  description?: string
}

interface ToastConfig {
  duration: number
  position: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
}

const DEFAULT_CONFIG: ToastConfig = {
  duration: 3000,
  position: 'bottom-center',
}

/**
 * Core toast notification system
 */
class UnifiedToastSystem {
  private config: ToastConfig = DEFAULT_CONFIG

  /**
   * Set global toast configuration
   */
  configure(config: Partial<ToastConfig>) {
    this.config = { ...this.config, ...config }
  }

  /**
   * Show success toast
   */
  success(message: string, options?: ToastOptions) {
    return sonnerToast.success(message, {
      position: this.config.position,
      duration: options?.duration ?? 3000,
      id: options?.id,
    })
  }

  /**
   * Show error toast
   */
  error(message: string, options?: ToastOptions) {
    return sonnerToast.error(message, {
      position: this.config.position,
      duration: options?.duration ?? 4000,
      id: options?.id,
    })
  }

  /**
   * Show info toast
   */
  info(message: string, options?: ToastOptions) {
    return sonnerToast.info(message, {
      position: this.config.position,
      duration: options?.duration ?? 3000,
      id: options?.id,
    })
  }

  /**
   * Show warning toast
   */
  warning(message: string, options?: ToastOptions) {
    return sonnerToast.warning(message, {
      position: this.config.position,
      duration: options?.duration ?? 3500,
      id: options?.id,
    })
  }

  /**
   * Show loading toast
   */
  loading(message: string, options?: ToastOptions) {
    return sonnerToast.loading(message, {
      position: this.config.position,
      id: options?.id,
    })
  }

  /**
   * Execute async operation with automatic toast feedback
   */
  async promise<T>(
    promise: Promise<T>,
    messages: {
      loading: string
      success: string
      error: string
    },
    options?: ToastOptions
  ): Promise<T> {
    return sonnerToast.promise(promise, messages, {
      position: this.config.position,
    })
  }

  /**
   * Update an existing toast (useful for loading -> success transitions)
   */
  update(id: string, message: string, type: ToastType, options?: ToastOptions) {
    const typeMap = {
      success: sonnerToast.success,
      error: sonnerToast.error,
      info: sonnerToast.info,
      warning: sonnerToast.warning,
      loading: sonnerToast.loading,
      pending: sonnerToast.loading,
      approved: sonnerToast.success,
    }

    return typeMap[type](message, {
      id,
      position: this.config.position,
      duration: options?.duration,
    })
  }

  /**
   * Dismiss a specific toast
   */
  dismiss(id?: string) {
    sonnerToast.dismiss(id)
  }

  /**
   * Dismiss all toasts
   */
  dismissAll() {
    sonnerToast.dismiss()
  }
}

// Export singleton instance
export const toast = new UnifiedToastSystem()

/**
 * CRUD Operation Toasts - Standardized messages
 */
export const crudToasts = {
  // Chemical operations
  chemicalCreated: (name?: string) =>
    toast.success(name ? `${name} added successfully` : 'Chemical added successfully'),

  chemicalUpdated: (name?: string) =>
    toast.success(name ? `${name} updated successfully` : 'Chemical updated successfully'),

  chemicalDeleted: (name?: string) =>
    toast.success(name ? `${name} deleted successfully` : 'Chemical deleted successfully'),

  chemicalCreationFailed: (error?: string) =>
    toast.error(error || 'Failed to add chemical. Please try again.'),

  chemicalUpdateFailed: (error?: string) =>
    toast.error(error || 'Failed to update chemical. Please try again.'),

  chemicalDeleteFailed: (error?: string) =>
    toast.error(error || 'Failed to delete chemical. Please try again.'),

  // Stock operations
  stockAdded: (quantity?: number, unit?: string) =>
    toast.success(quantity && unit ? `${quantity} ${unit} added to stock` : 'Stock added successfully'),

  stockUpdated: () => toast.success('Stock updated successfully'),

  stockOperationFailed: (operation: string, error?: string) =>
    toast.error(error || `Failed to ${operation} stock. Please try again.`),

  // Issuance operations
  chemicalIssued: (quantity?: number, unit?: string) =>
    toast.success(quantity && unit ? `${quantity} ${unit} issued successfully` : 'Chemical issued successfully'),

  issuanceFailed: (error?: string) =>
    toast.error(error || 'Failed to issue chemical. Please try again.'),

  // Receipt operations
  chemicalReceived: (quantity?: number, unit?: string) =>
    toast.success(quantity && unit ? `${quantity} ${unit} received successfully` : 'Chemical received successfully'),

  receiptFailed: (error?: string) =>
    toast.error(error || 'Failed to record receipt. Please try again.'),

  // Validation
  validationError: (message?: string) =>
    toast.error(message || 'Please fill in all required fields.'),

  // Generic operations
  operationSuccess: (message: string) => toast.success(message),
  operationFailed: (message: string) => toast.error(message),
}

/**
 * Workflow/Approval Toasts - Contextual messages
 */
export const workflowToasts = {
  requisitionCreated: (refNum?: string) =>
    toast.success(refNum ? `Requisition ${refNum} created successfully` : 'Requisition created successfully'),

  requisitionApproved: (refNum?: string) =>
    toast.success(refNum ? `Requisition ${refNum} approved` : 'Requisition approved'),

  requisitionRejected: (refNum?: string, reason?: string) =>
    toast.warning(reason ? `${refNum} rejected: ${reason}` : `${refNum} rejected`),

  requisitionPending: (refNum?: string) =>
    toast.info(refNum ? `${refNum} is pending approval` : 'Requisition is pending approval'),

  transferInitiated: (from?: string, to?: string) =>
    toast.success(from && to ? `Transfer from ${from} to ${to} initiated` : 'Transfer initiated'),

  transferApproved: () => toast.success('Transfer approved'),

  transferRejected: (reason?: string) =>
    toast.warning(reason ? `Transfer rejected: ${reason}` : 'Transfer rejected'),
}

/**
 * System/Server Toasts - Server-side operation feedback
 */
export const systemToasts = {
  serverError: (error?: string) =>
    toast.error(error || 'An unexpected error occurred. Please try again.'),

  networkError: () => toast.error('Network error. Please check your connection.'),

  sessionExpired: () => toast.warning('Your session has expired. Please log in again.'),

  permissionDenied: () => toast.error('You do not have permission to perform this action.'),

  syncInProgress: () => toast.loading('Syncing changes...'),

  syncComplete: () => toast.success('Changes synced successfully'),

  syncFailed: () => toast.error('Failed to sync changes. Please try again.'),
}

/**
 * Helper: Show promise-based operation with automatic feedback
 */
export async function executeWithToast<T>(
  operation: () => Promise<T>,
  messages: {
    loading: string
    success: string
    error: string
  }
): Promise<T | null> {
  const toastId = toast.loading(messages.loading)

  try {
    const result = await operation()
    toast.update(toastId, messages.success, 'success')
    return result
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : messages.error
    toast.update(toastId, errorMessage, 'error')
    return null
  }
}

/**
 * Legacy compatibility exports (for gradual migration)
 */
export const showSuccessToast = crudToasts
export const showErrorToast = {
  chemicalCreationFailed: crudToasts.chemicalCreationFailed,
  chemicalUpdateFailed: crudToasts.chemicalUpdateFailed,
  chemicalDeleteFailed: crudToasts.chemicalDeleteFailed,
  stockOperationFailed: crudToasts.stockOperationFailed,
  issuanceFailed: crudToasts.issuanceFailed,
  receiptFailed: crudToasts.receiptFailed,
  validationError: crudToasts.validationError,
  operationFailed: crudToasts.operationFailed,
}

export const showLoadingToast = {
  processing: (operation: string) => toast.loading(`${operation}...`),
  savingChanges: () => toast.loading('Saving changes...'),
}

export const updateToast = (id: string, message: string, type: 'success' | 'error' = 'success') => {
  toast.update(id, message, type)
}

export const dismissToast = (id: string) => {
  toast.dismiss(id)
}

export const toastPromise = <T,>(
  promise: Promise<T>,
  messages: {
    loading: string
    success: string
    error: string
  }
) => {
  return toast.promise(promise, messages)
}
