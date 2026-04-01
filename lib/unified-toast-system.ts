'use client'

import { toast } from 'sonner'
import { CheckCircle2, AlertCircle, Info, Clock, AlertTriangle, Loader2 } from 'lucide-react'

/**
 * Unified Toast Notification System
 * Consolidates all toast functionality with consistent API and styling
 */

type ToastType = 'success' | 'error' | 'info' | 'warning' | 'loading' | 'pending'

interface ToastConfig {
  icon: React.ComponentType<{ className?: string }>
  bgColor: string
  borderColor: string
  textColor: string
  accentColor: string
  label: string
}

const toastConfigs: Record<ToastType, ToastConfig> = {
  success: {
    icon: CheckCircle2,
    bgColor: 'bg-green-50',
    borderColor: 'border-green-300',
    textColor: 'text-green-900',
    accentColor: 'text-green-600',
    label: 'Success',
  },
  error: {
    icon: AlertCircle,
    bgColor: 'bg-red-50',
    borderColor: 'border-red-300',
    textColor: 'text-red-900',
    accentColor: 'text-red-600',
    label: 'Error',
  },
  info: {
    icon: Info,
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-300',
    textColor: 'text-blue-900',
    accentColor: 'text-blue-600',
    label: 'Info',
  },
  warning: {
    icon: AlertTriangle,
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-300',
    textColor: 'text-amber-900',
    accentColor: 'text-amber-600',
    label: 'Warning',
  },
  loading: {
    icon: Loader2,
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-300',
    textColor: 'text-blue-900',
    accentColor: 'text-blue-600',
    label: 'Loading',
  },
  pending: {
    icon: Clock,
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-300',
    textColor: 'text-blue-900',
    accentColor: 'text-blue-600',
    label: 'Pending',
  },
}

interface ToastOptions {
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
  description?: string
}

/**
 * Show a custom styled toast notification
 */
function showCustomToast(
  type: ToastType,
  title: string,
  options: ToastOptions = {}
) {
  const config = toastConfigs[type]
  const Icon = config.icon

  // Determine if icon should animate (for loading toasts)
  const iconClassName = type === 'loading' ? 'h-5 w-5 animate-spin' : 'h-5 w-5'

  const customToast = (
    <div
      className={`flex items-start gap-3 p-4 rounded-lg border backdrop-blur-sm ${config.bgColor} ${config.borderColor} ${config.textColor} shadow-lg hover:shadow-xl transition-all`}
    >
      <div className={`flex-shrink-0 mt-0.5 ${config.accentColor}`}>
        <Icon className={iconClassName} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm leading-tight">{title}</p>
        {options.description && (
          <p className="text-xs opacity-90 mt-1 leading-relaxed">{options.description}</p>
        )}
      </div>
    </div>
  )

  const toastId = toast.custom(customToast, {
    duration: options.duration || 4000,
    position: 'bottom-center',
    dismissible: true,
    className: 'toast-container',
    style: {
      fontSize: '0.875rem',
    },
  })

  return toastId
}

/**
 * Main toast API - similar to popular libraries like Sonner
 */
export const notify = {
  success: (title: string, options?: ToastOptions) => {
    return showCustomToast('success', title, { duration: 3000, ...options })
  },

  error: (title: string, options?: ToastOptions) => {
    return showCustomToast('error', title, { duration: 4000, ...options })
  },

  info: (title: string, options?: ToastOptions) => {
    return showCustomToast('info', title, { duration: 3000, ...options })
  },

  warning: (title: string, options?: ToastOptions) => {
    return showCustomToast('warning', title, { duration: 4000, ...options })
  },

  loading: (title: string, options?: ToastOptions) => {
    return showCustomToast('loading', title, { duration: Infinity, ...options })
  },

  pending: (title: string, options?: ToastOptions) => {
    return showCustomToast('pending', title, { duration: Infinity, ...options })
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
      loading: {
        title: messages.loading,
        description: options?.description,
      },
      success: {
        title: messages.success,
        description: options?.description,
      },
      error: {
        title: messages.error,
        description: options?.description,
      },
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
export type { ToastType, ToastOptions, ToastConfig }
