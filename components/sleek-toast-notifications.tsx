'use client'

import { toast as sonnerToast } from 'sonner'
import { CheckCircle2, AlertCircle, Info, Clock, AlertTriangle, MessageCircle } from 'lucide-react'

/**
 * Modern, sleek toast notifications for the QCC Chemstore app
 * Provides contextualized notifications for requisitions, approvals, delays, and messages
 */

export type NotificationType = 
  | 'pending'
  | 'approved'
  | 'delayed'
  | 'message'
  | 'error'
  | 'success'
  | 'info'
  | 'warning'

interface ToastOptions {
  duration?: number
  dismissible?: boolean
}

const toastConfig = {
  pending: {
    icon: Clock,
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-300',
    textColor: 'text-blue-900',
    accentColor: 'text-blue-600',
    label: 'Pending'
  },
  approved: {
    icon: CheckCircle2,
    bgColor: 'bg-green-50',
    borderColor: 'border-green-300',
    textColor: 'text-green-900',
    accentColor: 'text-green-600',
    label: 'Approved'
  },
  delayed: {
    icon: AlertTriangle,
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-300',
    textColor: 'text-amber-900',
    accentColor: 'text-amber-600',
    label: 'Delayed'
  },
  message: {
    icon: MessageCircle,
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-300',
    textColor: 'text-purple-900',
    accentColor: 'text-purple-600',
    label: 'Message'
  },
  error: {
    icon: AlertCircle,
    bgColor: 'bg-red-50',
    borderColor: 'border-red-300',
    textColor: 'text-red-900',
    accentColor: 'text-red-600',
    label: 'Error'
  },
  success: {
    icon: CheckCircle2,
    bgColor: 'bg-green-50',
    borderColor: 'border-green-300',
    textColor: 'text-green-900',
    accentColor: 'text-green-600',
    label: 'Success'
  },
  info: {
    icon: Info,
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-300',
    textColor: 'text-blue-900',
    accentColor: 'text-blue-600',
    label: 'Info'
  },
  warning: {
    icon: AlertTriangle,
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-300',
    textColor: 'text-amber-900',
    accentColor: 'text-amber-600',
    label: 'Warning'
  }
}

export function showModernToast(
  type: NotificationType,
  title: string,
  description?: string,
  options: ToastOptions = {}
) {
  const config = toastConfig[type]
  const Icon = config.icon
  const { duration = 4000, dismissible = true } = options

  // Create custom React element for more control
  const customToast = (
    <div className={`flex items-start gap-3 p-4 rounded-lg border backdrop-blur-sm ${config.bgColor} ${config.borderColor} ${config.textColor} shadow-lg hover:shadow-xl transition-all`}>
      <div className={`flex-shrink-0 mt-0.5 ${config.accentColor}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm leading-tight">{title}</p>
        {description && (
          <p className="text-xs opacity-90 mt-1 leading-relaxed">{description}</p>
        )}
      </div>
    </div>
  )

  sonnerToast.custom(customToast, {
    duration,
    position: 'bottom-right',
    dismissible,
    className: 'toast-container',
    style: {
      fontSize: '0.875rem',
    }
  })
}

/**
 * Requisition-specific toast notifications
 */
export const requisitionToasts = {
  pending: (requisitionId: string, department: string) => {
    showModernToast(
      'pending',
      `Requisition ${requisitionId} Submitted`,
      `${department} - Awaiting approval`,
      { duration: 3000 }
    )
  },
  
  approved: (requisitionId: string, approver: string) => {
    showModernToast(
      'approved',
      `Requisition ${requisitionId} Approved`,
      `Approved by ${approver} - Ready for issuance`,
      { duration: 3000 }
    )
  },
  
  delayed: (requisitionId: string, reason: string) => {
    showModernToast(
      'delayed',
      `Requisition ${requisitionId} Delayed`,
      reason,
      { duration: 5000 }
    )
  },

  issued: (requisitionId: string, voucherNumber: string) => {
    showModernToast(
      'success',
      `Requisition Issued Successfully`,
      `Voucher ${voucherNumber} - Locked to prevent double issuance`,
      { duration: 4000 }
    )
  },

  rejected: (requisitionId: string, reason: string) => {
    showModernToast(
      'error',
      `Requisition ${requisitionId} Rejected`,
      reason,
      { duration: 5000 }
    )
  }
}

/**
 * Batch inspection toast notifications
 */
export const inspectionToasts = {
  requestCreated: (batchNumber: string, itemCount: number) => {
    showModernToast(
      'pending',
      `Batch Inspection Initiated`,
      `${batchNumber} - ${itemCount} item(s) to inspect`,
      { duration: 3000 }
    )
  },

  awaitingConfirmation: (department: string) => {
    showModernToast(
      'pending',
      'Awaiting Inspection Confirmation',
      `${department} must confirm inspection completion`,
      { duration: 4000 }
    )
  },

  confirmed: (department: string) => {
    showModernToast(
      'approved',
      `${department} Inspection Confirmed`,
      'Inspection confirmation recorded',
      { duration: 3000 }
    )
  },

  completed: (batchNumber: string) => {
    showModernToast(
      'success',
      `Batch Inspection Complete`,
      `${batchNumber} - All confirmations received`,
      { duration: 4000 }
    )
  },

  rejected: (department: string, reason?: string) => {
    showModernToast(
      'warning',
      `${department} Inspection Rejected`,
      reason || 'Inspection rejection recorded',
      { duration: 4000 }
    )
  }
}

/**
 * Message and notification toasts - only shown if not already marked as read
 */
export const messageToasts = {
  newMessage: (senderName: string, preview: string) => {
    showModernToast(
      'message',
      `Message from ${senderName}`,
      preview.substring(0, 60) + (preview.length > 60 ? '...' : ''),
      { duration: 5000 }
    )
  },

  bulkNotification: (count: number) => {
    showModernToast(
      'info',
      `You have ${count} unread notification${count !== 1 ? 's' : ''}`,
      'Check the notification center for details',
      { duration: 4000 }
    )
  },

  urgent: (title: string, description: string) => {
    showModernToast(
      'warning',
      `⚠ URGENT: ${title}`,
      description,
      { duration: 8000 }
    )
  }
}

/**
 * Stock and inventory toasts
 */
export const stockToasts = {
  lowStock: (chemicalName: string, current: number, minimum: number) => {
    showModernToast(
      'warning',
      `Low Stock Alert: ${chemicalName}`,
      `Current: ${current} - Minimum: ${minimum}`,
      { duration: 5000 }
    )
  },

  expiring: (chemicalName: string, expiryDate: string) => {
    showModernToast(
      'delayed',
      `Expiring Soon: ${chemicalName}`,
      `Expires: ${expiryDate} - Prioritize for use`,
      { duration: 5000 }
    )
  }
}

/**
 * Error and system toasts
 */
export const systemToasts = {
  error: (message: string, details?: string) => {
    showModernToast(
      'error',
      'Something went wrong',
      details || message,
      { duration: 5000 }
    )
  },

  success: (message: string, details?: string) => {
    showModernToast(
      'success',
      message,
      details,
      { duration: 3000 }
    )
  },

  info: (message: string, details?: string) => {
    showModernToast(
      'info',
      message,
      details,
      { duration: 3000 }
    )
  }
}
