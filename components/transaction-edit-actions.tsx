'use client'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import {
  canUserEditTransaction,
  getAvailableTransactionActions,
  getTransactionEditRestrictionMessage,
  type TransactionEditContext,
} from '@/lib/transaction-edit-permissions'
import { Edit2, Trash2, Download, Printer } from 'lucide-react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'

interface TransactionEditActionsProps {
  transactionId: string | number
  transactionCreatorId: number | string
  transactionType: string
  transactionLocationId?: number
  transactionRegionId?: number
  onEdit?: () => void
  onDelete?: () => void
  onPrint?: () => void
  onExport?: () => void
  isDeleting?: boolean
}

export function TransactionEditActions({
  transactionId,
  transactionCreatorId,
  transactionType,
  transactionLocationId,
  transactionRegionId,
  onEdit,
  onDelete,
  onPrint,
  onExport,
  isDeleting = false,
}: TransactionEditActionsProps) {
  const { user } = useAuth()

  if (!user) return null

  const editContext: TransactionEditContext = {
    userId: user.id,
    userRole: user.user_roles?.name || 'User',
    transactionCreatorId,
    transactionType,
    userLocationId: user.location_id,
    transactionLocationId,
    userRegionId: user.qcc_regions?.id,
    transactionRegionId,
  }

  const actions = getAvailableTransactionActions(editContext)
  const canEdit = canUserEditTransaction(editContext)
  const restrictionMessage = getTransactionEditRestrictionMessage(editContext)

  return (
    <div className="flex items-center gap-2">
      {/* Edit Button */}
      {actions.canEdit && onEdit && (
        <Button
          variant="outline"
          size="sm"
          onClick={onEdit}
          title="Edit this transaction"
          className="gap-1"
        >
          <Edit2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Edit</span>
        </Button>
      )}

      {/* Delete Button */}
      {actions.canDelete && onDelete && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              className="gap-1"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this transaction? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex justify-end gap-3">
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete} className="bg-destructive hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {/* Print Button */}
      {actions.canPrint && onPrint && (
        <Button
          variant="outline"
          size="sm"
          onClick={onPrint}
          title="Print this transaction"
          className="gap-1"
        >
          <Printer className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Print</span>
        </Button>
      )}

      {/* Export Button */}
      {actions.canExport && onExport && (
        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          title="Export this transaction"
          className="gap-1"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export</span>
        </Button>
      )}

      {/* No Permissions Message */}
      {!actions.canEdit && !actions.canDelete && (
        <div
          className="text-xs text-muted-foreground italic"
          title={restrictionMessage}
        >
          View only
        </div>
      )}
    </div>
  )
}

/**
 * Component to display edit permission restriction to user
 */
export function TransactionEditRestriction({
  transactionCreatorId,
  transactionType,
  transactionLocationId,
  transactionRegionId,
}: Omit<TransactionEditActionsProps, 'transactionId' | 'onEdit' | 'onDelete' | 'onPrint' | 'onExport' | 'isDeleting'>) {
  const { user } = useAuth()

  if (!user) return null

  const editContext: TransactionEditContext = {
    userId: user.id,
    userRole: user.user_roles?.name || 'User',
    transactionCreatorId,
    transactionType,
    userLocationId: user.location_id,
    transactionLocationId,
    userRegionId: user.qcc_regions?.id,
    transactionRegionId,
  }

  if (canUserEditTransaction(editContext)) {
    return null
  }

  const message = getTransactionEditRestrictionMessage(editContext)

  return (
    <div className="rounded-md bg-muted/50 border border-muted p-3 text-sm text-muted-foreground">
      <p>
        <strong>Edit Restriction:</strong> {message}
      </p>
    </div>
  )
}
