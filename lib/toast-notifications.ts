// DEPRECATED: This file is kept for backwards compatibility
// Please use /lib/unified-toast-system.ts for new code

import { toast } from "sonner"

/**
 * Standardized toast notifications for all CRUD operations
 * Provides consistent messaging and positioning across the app
 * 
 * @deprecated Use unified-toast-system.ts instead
 */

const TOAST_POSITION: "bottom-left" | "bottom-center" | "bottom-right" | "top-left" | "top-center" | "top-right" =
  "bottom-center"

/**
 * Success toasts
 */
export const showSuccessToast = {
  chemicalCreated: (name?: string) =>
    toast.success(name ? `${name} added successfully` : "Chemical added successfully", {
      position: TOAST_POSITION,
      duration: 3000,
    }),

  chemicalUpdated: (name?: string) =>
    toast.success(name ? `${name} updated successfully` : "Chemical updated successfully", {
      position: TOAST_POSITION,
      duration: 3000,
    }),

  chemicalDeleted: (name?: string) =>
    toast.success(name ? `${name} deleted successfully` : "Chemical deleted successfully", {
      position: TOAST_POSITION,
      duration: 3000,
    }),

  stockAdded: (quantity?: number, unit?: string) =>
    toast.success(
      quantity && unit ? `${quantity} ${unit} added to stock` : "Stock added successfully",
      {
        position: TOAST_POSITION,
        duration: 3000,
      }
    ),

  stockUpdated: () =>
    toast.success("Stock updated successfully", {
      position: TOAST_POSITION,
      duration: 3000,
    }),

  chemicalIssued: (quantity?: number, unit?: string) =>
    toast.success(
      quantity && unit ? `${quantity} ${unit} issued successfully` : "Chemical issued successfully",
      {
        position: TOAST_POSITION,
        duration: 3000,
      }
    ),

  chemicalReceived: (quantity?: number, unit?: string) =>
    toast.success(
      quantity && unit ? `${quantity} ${unit} received successfully` : "Chemical received successfully",
      {
        position: TOAST_POSITION,
        duration: 3000,
      }
    ),

  operationSuccess: (message: string) =>
    toast.success(message, {
      position: TOAST_POSITION,
      duration: 3000,
    }),
}

/**
 * Error toasts
 */
export const showErrorToast = {
  chemicalCreationFailed: (error?: string) =>
    toast.error(error || "Failed to add chemical. Please try again.", {
      position: TOAST_POSITION,
      duration: 4000,
    }),

  chemicalUpdateFailed: (error?: string) =>
    toast.error(error || "Failed to update chemical. Please try again.", {
      position: TOAST_POSITION,
      duration: 4000,
    }),

  chemicalDeleteFailed: (error?: string) =>
    toast.error(error || "Failed to delete chemical. Please try again.", {
      position: TOAST_POSITION,
      duration: 4000,
    }),

  stockOperationFailed: (operation: string, error?: string) =>
    toast.error(error || `Failed to ${operation} stock. Please try again.`, {
      position: TOAST_POSITION,
      duration: 4000,
    }),

  issuanceFailed: (error?: string) =>
    toast.error(error || "Failed to issue chemical. Please try again.", {
      position: TOAST_POSITION,
      duration: 4000,
    }),

  receiptFailed: (error?: string) =>
    toast.error(error || "Failed to record receipt. Please try again.", {
      position: TOAST_POSITION,
      duration: 4000,
    }),

  validationError: (message?: string) =>
    toast.error(message || "Please fill in all required fields.", {
      position: TOAST_POSITION,
      duration: 3000,
    }),

  operationFailed: (message: string) =>
    toast.error(message, {
      position: TOAST_POSITION,
      duration: 4000,
    }),
}

/**
 * Loading/Processing toasts
 */
export const showLoadingToast = {
  processing: (operation: string) =>
    toast.loading(`${operation}...`, {
      position: TOAST_POSITION,
    }),

  savingChanges: () =>
    toast.loading("Saving changes...", {
      position: TOAST_POSITION,
    }),
}

/**
 * Update a toast (useful for loading -> success transitions)
 */
export const updateToast = (id: string, message: string, type: "success" | "error" = "success") => {
  if (type === "success") {
    toast.success(message, {
      id,
      position: TOAST_POSITION,
      duration: 3000,
    })
  } else {
    toast.error(message, {
      id,
      position: TOAST_POSITION,
      duration: 4000,
    })
  }
}

/**
 * Dismiss a specific toast
 */
export const dismissToast = (id: string) => {
  toast.dismiss(id)
}

/**
 * Execute an async operation with automatic toast feedback
 * Usage: await toastPromise(asyncFunc(), "Processing...", "Done!", "Failed!")
 */
export const toastPromise = <T>(
  promise: Promise<T>,
  messages: {
    loading: string
    success: string
    error: string
  }
) => {
  return toast.promise(promise, {
    loading: messages.loading,
    success: messages.success,
    error: messages.error,
  })
}
