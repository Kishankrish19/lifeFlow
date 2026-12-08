import React from 'react';
import { Modal } from './Modal.jsx';

export function ConfirmDialog({ open, title = 'Confirm Action', message, confirmLabel = 'Delete', onConfirm, onCancel }) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>
        {message}
      </p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
