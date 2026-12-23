import React, { useMemo, useState } from 'react';

export function EquipmentSwapSection({
  enabled,
  onToggleEnabled,
  printerInfo,
  availableEquipments,
  loadingEquipments,
  swapData,
  onChangeSwapData,
  disabled = false
}) {
  const [searchEq, setSearchEq] = useState('');

  const filteredEquipments = useMemo(() => {
    const term = searchEq.trim().toLowerCase();
    if (!term) return availableEquipments;
    return availableEquipments.filter((eq) => {
      const hay = `${eq.nome} ${eq.patrimonio} ${eq.numeroSerie} ${eq.marca} ${eq.modelo}`.toLowerCase();
      return hay.includes(term);
    });
  }, [availableEquipments, searchEq]);

  const selectedEquip = useMemo(
    () => availableEquipments.find((eq) => String(eq.id) === String(swapData.novoEquipamentoId)) || null,
    [availableEquipments, swapData.novoEquipamentoId]
  );

  const updateField = (field, value) => {
    onChangeSwapData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div
      className="form-group-field"
      style={{
        background: enabled ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.03)',
        border: `1px solid ${enabled ? 'rgba(56, 189, 248, 0.35)' : 'rgba(255, 255, 255, 0.08)'}`,
        borderRadius: '12px',
        padding: '12px',
        transition: 'all 0.2s ease'
      }}
    >
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          cursor: disabled ? 'default' : 'pointer',
          userSelect: 'none'
        }}
      >
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
          disabled={disabled}
          style={{
            width: '18px',
            height: '18px',
            marginTop: '2px',
            accentColor: '#00a2e8',
            cursor: 'pointer',
            flexShrink: 0
          }}
        />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', fontWeight: 700, color: '#f8fafc' }}>
            <i className="fa-solid fa-right-left" style={{ color: '#38bdf8' }}></i>
            Houve troca de equipamento neste atendimento
          </div>
          <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: '2px', lineHeight: 1.35 }}>
            Substitui a impressora ativa no cliente, atualiza o contrato e registra retirada/instalação no histórico.
          </div>
        </div>
      </label>

      {enabled && (
        <div
          style={{
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px dashed rgba(56, 189, 248, 0.28)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {/* Bloco 1: Máquina Retirada */}
          <div
            style={{
              background: 'rgba(7, 11, 18, 0.5)',
              border: '1px solid rgba(255, 255, 255, 0.07)',
              borderRadius: '10px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fb923c', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              <i className="fa-solid fa-arrow-up-from-bracket" style={{ marginRight: '5px' }}></i>
              1. Equipamento Retirado
            </div>

            <div style={{ fontSize: '0.8rem', color: '#e2e8f0' }}>
              <strong>{printerInfo?.fullPrinterName || 'Equipamento da OS'}</strong>
              {printerInfo?.numSerie && (
                <span style={{ color: '#94a3b8' }}> · Série: {printerInfo.numSerie}</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ flex: '2 1 180px' }}>
                <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                  Destino da máquina retirada
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { id: 'Em Manutenção', label: 'Em Manutenção', icon: 'fa-screwdriver-wrench' },
                    { id: 'Disponível', label: 'Estoque (Disp.)', icon: 'fa-warehouse' }
                  ].map((opt) => {
                    const active = swapData.destinoAntigo === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => updateField('destinoAntigo', opt.id)}
                        style={{
                          flex: 1,
                          padding: '7px 8px',
                          borderRadius: '8px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${active ? 'rgba(249, 115, 22, 0.6)' : 'rgba(255,255,255,0.1)'}`,
                          background: active ? 'rgba(249, 115, 22, 0.18)' : 'rgba(255,255,255,0.04)',
                          color: active ? '#fb923c' : '#94a3b8'
                        }}
                      >
                        <i className={`fa-solid ${opt.icon}`} style={{ marginRight: '4px' }}></i>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ flex: '1 1 110px' }}>
                <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                  Contador Retirada
                </label>
                <input
                  type="number"
                  className="input-styled"
                  style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                  placeholder="Ex: 78836"
                  value={swapData.contadorRetirada}
                  onChange={(e) => updateField('contadorRetirada', e.target.value)}
                  min="0"
                  disabled={disabled}
                />
              </div>
            </div>
          </div>

          {/* Bloco 2: Máquina Substituta */}
          <div
            style={{
              background: 'rgba(7, 11, 18, 0.5)',
              border: '1px solid rgba(16, 185, 129, 0.22)',
              borderRadius: '10px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                <i className="fa-solid fa-arrow-down-to-bracket" style={{ marginRight: '5px' }}></i>
                2. Equipamento Substituto *
              </span>
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                {loadingEquipments ? 'Carregando...' : `${availableEquipments.length} disponível(is)`}
              </span>
            </div>

            <input
              type="text"
              className="input-styled"
              style={{ fontSize: '0.78rem', padding: '7px 10px' }}
              placeholder="Filtrar disponível por patrimônio, série ou modelo..."
              value={searchEq}
              onChange={(e) => setSearchEq(e.target.value)}
              disabled={disabled || loadingEquipments}
            />

            <select
              className="input-styled"
              style={{ fontSize: '0.8rem', padding: '8px 10px' }}
              value={swapData.novoEquipamentoId}
              onChange={(e) => {
                const nextId = e.target.value;
                const found = availableEquipments.find((eq) => String(eq.id) === String(nextId));
                onChangeSwapData((prev) => ({
                  ...prev,
                  novoEquipamentoId: nextId,
                  contadorInstalacao:
                    prev.contadorInstalacao === '' && found?.contadorInicial
                      ? String(found.contadorInicial)
                      : prev.contadorInstalacao
                }));
              }}
              disabled={disabled || loadingEquipments}
            >
              <option value="">
                {loadingEquipments
                  ? '-- Carregando máquinas disponíveis --'
                  : `-- Selecionar impressora disponível (${filteredEquipments.length}) --`}
              </option>
              {filteredEquipments.map((eq) => (
                <option key={eq.id} value={String(eq.id)}>
                  {eq.fullLabel}
                </option>
              ))}
            </select>

            {selectedEquip && (
              <div style={{ fontSize: '0.74rem', color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-circle-check"></i>
                Selecionada: <strong style={{ color: '#f8fafc' }}>{selectedEquip.fullLabel}</strong>
              </div>
            )}

            <div>
              <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                Tipo da Troca
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                {[
                  { id: 'definitiva', label: 'Troca Definitiva' },
                  { id: 'provisoria', label: 'Provisória (Backup)' }
                ].map((opt) => {
                  const active = swapData.tipoTroca === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => updateField('tipoTroca', opt.id)}
                      style={{
                        flex: 1,
                        padding: '7px 8px',
                        borderRadius: '8px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: `1px solid ${active ? 'rgba(16, 185, 129, 0.6)' : 'rgba(255,255,255,0.1)'}`,
                        background: active ? 'rgba(16, 185, 129, 0.16)' : 'rgba(255,255,255,0.04)',
                        color: active ? '#34d399' : '#94a3b8'
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-row-responsive">
              <div className="form-group-field" style={{ marginBottom: 0 }}>
                <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                  Contador Inicial (Nova)
                </label>
                <input
                  type="number"
                  className="input-styled"
                  style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                  placeholder="Ex: 1200"
                  value={swapData.contadorInstalacao}
                  onChange={(e) => updateField('contadorInstalacao', e.target.value)}
                  min="0"
                  disabled={disabled}
                />
              </div>
              <div className="form-group-field" style={{ marginBottom: 0 }}>
                <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                  IP de Rede (opcional)
                </label>
                <input
                  type="text"
                  className="input-styled"
                  style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                  placeholder="Ex: 10.100.12.123"
                  value={swapData.enderecoIp}
                  onChange={(e) => updateField('enderecoIp', e.target.value)}
                  disabled={disabled}
                />
              </div>
            </div>

            <div className="form-group-field" style={{ marginBottom: 0 }}>
              <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                Setor / Local de Instalação (opcional)
              </label>
              <input
                type="text"
                className="input-styled"
                style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                placeholder="Ex: Administrativo, Recepção, Financeiro..."
                value={swapData.setor}
                onChange={(e) => updateField('setor', e.target.value)}
                disabled={disabled}
              />
            </div>
          </div>

          <div style={{ fontSize: '0.71rem', color: '#94a3b8', lineHeight: 1.35 }}>
            <i className="fa-solid fa-circle-info" style={{ color: '#38bdf8', marginRight: '5px' }}></i>
            A nova impressora entra automaticamente no lugar da retirada no contrato do cliente, mantendo valores e franquias intactos.
          </div>
        </div>
      )}
    </div>
  );
}
