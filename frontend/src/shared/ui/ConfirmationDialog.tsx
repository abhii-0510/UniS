import { AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'
import { PrimaryButton, SecondaryButton } from './Buttons'

export interface ConfirmationDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  isDestructive?: boolean
  isLoading?: boolean
}

export function ConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDestructive = false,
  isLoading = false,
}: ConfirmationDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <div className="flex flex-col items-center text-center p-2">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center mb-3.5 ${
            isDestructive ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
          }`}
        >
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h4 className="text-base font-bold text-[#172033] mb-1.5">{title}</h4>
        <p className="text-xs text-[#64748B] mb-6 leading-relaxed">{message}</p>

        <div className="flex items-center gap-3 w-full">
          <SecondaryButton
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 rounded-full text-xs"
          >
            {cancelText}
          </SecondaryButton>
          <PrimaryButton
            type="button"
            onClick={onConfirm}
            isLoading={isLoading}
            variant={isDestructive ? 'danger' : 'emerald'}
            className="flex-1 rounded-full text-xs"
          >
            {confirmText}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  )
}
