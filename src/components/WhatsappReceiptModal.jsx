import React, { useState } from 'react';

export function WhatsappReceiptModal({ receipt, onClose, showToast }) {
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receipt.mensagem || '');
      setCopied(true);
      if (showToast) showToast('Mensagem copiada para a área de transferência!', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      if (showToast) showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: '500px' }}>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-brands fa-whatsapp" style={{ color: '#25d366', fontSize: '1.25rem' }}></i>
            Comprovante da OS {receipt.numeroOs ? `#${receipt.numeroOs}` : ''}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose}>&times;</button>
        </div>

        <div
          style={{
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px'
          }}
        >
          <i className="fa-solid fa-circle-check" style={{ color: '#34d399', fontSize: '1.1rem', marginTop: '2px' }}></i>
          <div style={{ fontSize: '0.84rem', color: '#e2e8f0', lineHeight: 1.45 }}>
            <strong style={{ color: '#34d399', display: 'block', marginBottom: '2px' }}>
              Ordem de Serviço concluída com sucesso!
            </strong>
            Destinatário:{' '}
            <strong>{receipt.contatoNome || receipt.clienteNome || 'Cliente'}</strong>{' '}
            <span style={{ color: '#94a3b8' }}>({receipt.telefone})</span>
            {receipt.logSaved && (
              <span
                style={{
                  display: 'inline-block',
                  marginLeft: '6px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#34d399',
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  borderRadius: '6px',
                  padding: '1px 6px'
                }}
              >
                Log registrado
              </span>
            )}
          </div>
        </div>

        <div className="form-group-field" style={{ marginBottom: '16px' }}>
          <label className="form-label-styled" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Resumo pronto (Template os_status)</span>
            <button
              type="button"
              onClick={handleCopy}
              style={{
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: '#38bdf8',
                borderRadius: '8px',
                padding: '3px 9px',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <i className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'}`} style={{ marginRight: '4px' }}></i>
              {copied ? 'Copiado!' : 'Copiar texto'}
            </button>
          </label>
          <div
            style={{
              background: 'rgba(7, 11, 18, 0.72)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              padding: '12px',
              fontSize: '0.8rem',
              color: '#e2e8f0',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.48,
              maxHeight: '240px',
              overflowY: 'auto'
            }}
          >
            {receipt.mensagem}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-mobile"
            onClick={onClose}
            style={{ flex: '1 1 110px', background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
          >
            Fechar
          </button>
          <a
            href={receipt.waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="btn-mobile btn-wats"
            style={{
              flex: '2 1 200px',
              textDecoration: 'none',
              justifyContent: 'center',
              background: 'linear-gradient(135deg, #22c55e, #16a34a)',
              color: '#ffffff',
              fontWeight: 700
            }}
          >
            <i className="fa-brands fa-whatsapp" style={{ fontSize: '1.05rem' }}></i>
            Abrir WhatsApp e Enviar
          </a>
        </div>
      </div>
    </div>
  );
}
