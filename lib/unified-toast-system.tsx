'use client'

import { toast } from 'sonner'

/**
 * Unified Toast Notification System
 * Consolidates all toast functionality with consistent API and styling
 */

type ToastType = 'success' | 'error' | 'info' | 'warning' | 'loading' | 'pending'

interface ToastOptions {
  duration?: number
  description?: string
}

/**
 * Main toast API - similar to popular libraries like Sonner
 */
export const notify = {
  success: (title: string, options?: ToastOptions) => {
    return toast.success(title, {
      description: options?.description,
      duration: options?.duration || 3000,
    })
  },

  error: (title: string, options?: ToastOptions) => {
    return toast.error(title, {
      description: options?.description,
      duration: options?.duration || 4000,
    })
  },

  info: (title: string, options?: ToastOptions) => {
    return toast.info(title, {
      description: options?.description,
      duration: options?.duration || 3000,
    })
  },

  warning: (title: string, options?: ToastOptions) => {
    return toast.warning(title, {
      description: options?.description,
      duration: options?.duration || 4000,
    })
  },

  loading: (title: string, options?: ToastOptions) => {
    return toast.loading(title, {
      description: options?.description,
      duration: options?.duration || Infinity,
    })
  },

  pending: (title: string, options?: ToastOptions) => {
    return toast.loading(title, {
      description: options?.description,
      duration: options?.duration || Infinity,
    })
  },

  /**
   * Show a promise-based toast with automatic state transitions
   */
  promise: <T,>(
    promise: Promise<T>,
    messages: {
      loading: string
      success: string
      error: string
    },
    options?: Omit<ToastOptions, 'duration'>
  ) => {
    return toast.promise(promise, {
      loading: messages.loading,
      success: messages.success,
      error: messages.error,
    } as any)
  },

  /**
   * Dismiss a specific toast by ID
   */
  dismiss: (id: string | number) => {
    toast.dismiss(id)
  },

  /**
   * Dismiss all toasts
   */
  dismissAll: () => {
    toast.dismiss()
  },
}

/**
 * Domain-specific toast presets for common operations
 */
export const domainToasts = {
  // Chemical operations
  chemical: {
    created: (name: string) =>
      notify.success(`${name} added successfully`, {
        description: 'New chemical registered in the system',
      }),
    updated: (name: string) =>
      notify.success(`${name} updated successfully`, {
        description: 'Changes have been saved',
      }),
    deleted: (name: string) =>
      notify.success(`${name} deleted successfully`, {
        description: 'Chemical removed from inventory',
      }),
  },

  // Stock operations
  stock: {
    added: (quantity: number, unit: string) =>
      notify.success(`${quantity} ${unit} added to stock`, {
        description: 'Inventory updated',
      }),
    issued: (quantity: number, unit: string) =>
      notify.success(`${quantity} ${unit} issued successfully`, {
        description: 'Issuance recorded',
      }),
    received: (quantity: number, unit: string) =>
      notify.success(`${quantity} ${unit} received successfully`, {
        description: 'Receipt recorded',
      }),
    lowStock: (chemical: string, current: number, minimum: number) =>
      notify.warning(`Low Stock: ${chemical}`, {
        description: `Current: ${current} - Minimum: ${minimum}`,
      }),
    expiring: (chemical: string, expiryDate: string) =>
      notify.warning(`Expiring Soon: ${chemical}`, {
        description: `Expires: ${expiryDate}`,
      }),
  },

  // Requisition operations
  requisition: {
    submitted: (id: string, department: string) =>
      notify.pending(`Requisition ${id} Submitted`, {
        description: `${department} - Awaiting approval`,
      }),
    approved: (id: string, approver: string) =>
      notify.success(`Requisition ${id} Approved`, {
        description: `Approved by ${approver}`,
      }),
    rejected: (id: string, reason: string) =>
      notify.error(`Requisition ${id} Rejected`, {
        description: reason,
      }),
    delayed: (id: string, reason: string) =>
      notify.warning(`Requisition ${id} Delayed`, {
        description: reason,
      }),
  },

  // Inspection operations
  inspection: {
    started: (batch: string, items: number) =>
      notify.pending(`Batch Inspection Initiated`, {
        description: `${batch} - ${items} item(s) to inspect`,
      }),
    confirmed: (department: string) =>
      notify.success(`${department} Inspection Confirmed`, {
        description: 'Confirmation recorded',
      }),
    completed: (batch: string) =>
      notify.success(`Batch Inspection Complete`, {
        description: `${batch} - All confirmations received`,
      }),
  },

  // Message operations
  message: {
    received: (senderName: string, preview: string) =>
      notify.info(`Message from ${senderName}`, {
        description: preview.substring(0, 60) + (preview.length > 60 ? '...' : ''),
      }),
    sent: () => notify.success('Message sent successfully'),
  },

  // Error operations
  error: {
    operationFailed: (operation: string, details?: string) =>
      notify.error(`Failed to ${operation}`, {
        description: details || 'Please try again',
      }),
    validationFailed: (message?: string) =>
      notify.error('Validation Error', {
        description: message || 'Please fill in all required fields correctly',
      }),
    networkError: () =>
      notify.error('Network Error', {
        description: 'Check your connection and try again',
      }),
    unauthorized: () =>
      notify.error('Unauthorized', {
        description: 'You do not have permission to perform this action',
      }),
    notFound: (resource: string) =>
      notify.error(`${resource} not found`, {
        description: 'The requested item does not exist',
      }),
  },
}

/**
 * Type-safe toast system export
 */
export type { ToastType, ToastOptions }

