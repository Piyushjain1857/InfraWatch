import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export function ModalDialog({
  open,
  onClose,
  title,
  wide = false,
  closeOnBackdrop = true,
  children,
  footer = null,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose?.();
    };

    const handleCancel = (e) => {
      e.preventDefault();
      onClose?.();
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback light-dismiss when native closedby="any" is unsupported
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const onPointerDown = (e) => {
      if (closeOnBackdrop) pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (closeOnBackdrop && pressedOutside && isOutside(e)) {
        onClose?.();
      }
      pressedOutside = false;
    };

    if (closeOnBackdrop && !('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [closeOnBackdrop, onClose]);

  return (
    <dialog
      ref={dialogRef}
      className={`iw-dialog ${wide ? 'iw-dialog--wide' : ''}`}
      aria-labelledby={titleId}
      closedby={closeOnBackdrop ? 'any' : 'closerequest'}
    >
      <div className="iw-dialog-header">
        <h2 id={titleId} style={{ fontSize: '1.125rem' }}>
          {title}
        </h2>
        <button
          type="button"
          className="iw-btn iw-btn--ghost iw-btn--sm"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="iw-dialog-body">{children}</div>
      {footer && <div className="iw-dialog-footer">{footer}</div>}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
}) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      closeOnBackdrop={!busy}
      footer={
        <>
          <button
            type="button"
            className="iw-btn iw-btn--secondary"
            onClick={onClose}
            disabled={busy}
            autoFocus={destructive}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`iw-btn ${destructive ? 'iw-btn--danger' : 'iw-btn--primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ color: 'var(--color-text-secondary)' }}>{message}</p>
    </ModalDialog>
  );
}
