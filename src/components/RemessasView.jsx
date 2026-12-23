import React, { useMemo, useState } from 'react';
import {
  apiFetchAvailableEquipmentsForRemessa,
  apiFetchClientSwapContext
} from '../services/supabase/remessasService';
import { apiFetchEquipamentosForaDeEstoque } from '../services/supabase/equipamentosService';
import { extractPartnerCities, normalizeCityKey } from '../domain/parceiros/cityExtractor';

const STATUS_TABS = [
  { id: 'ativa', label: 'Ativas / Reservas', icon: 'fa-clock' },
  { id: 'concluida', label: 'Concluídas', icon: 'fa-circle-check' },
  { id: 'cancelada', label: 'Canceladas', icon: 'fa-ban' }
];

function formatDateBr(raw) {
  if (!raw) return '';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(raw));
  const d = new Date(dateOnly ? `${raw}T12:00:00` : raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getStatusBadgeStyle(group) {
  if (group === 'concluida') {
    return {
      background: 'rgba(16, 185, 129, 0.16)',
      border: '1px solid rgba(16, 185, 129, 0.36)',
      color: '#34d399'
    };
  }
  if (group === 'cancelada') {
    return {
      background: 'rgba(239, 68, 68, 0.14)',
      border: '1px solid rgba(239, 68, 68, 0.32)',
      color: '#f87171'
    };
  }
  return {
    background: 'rgba(245, 158, 11, 0.16)',
    border: '1px solid rgba(245, 158, 11, 0.38)',
    color: '#fbbf24'
  };
}

function NovaRemessaModal({
  parceiros = [],
  tecnicoNome = '',
  onClose,
  onCreate,
  showToast
}) {
  const [clientSearch, setClientSearch] = useState('');
  const [parceiroId, setParceiroId] = useState('');
  const [localizacaoId, setLocalizacaoId] = useState('');
  const [contratoId, setContratoId] = useState('');
  const [modoOperacao, setModoOperacao] = useState('troca'); // 'troca' | 'instalacao'
  const [equipamentoAntigoId, setEquipamentoAntigoId] = useState('');
  const [destinoAntigo, setDestinoAntigo] = useState('Em Manutenção');

  const [equipSearch, setEquipSearch] = useState('');
  const [equipamentoNovoId, setEquipamentoNovoId] = useState('');
  const [contadorInicialNovo, setContadorInicialNovo] = useState('');
  const [enderecoIp, setEnderecoIp] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const [availableEquipments, setAvailableEquipments] = useState([]);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [availLoaded, setAvailLoaded] = useState(false);

  const [clientContratos, setClientContratos] = useState([]);
  const [clientContractItems, setClientContractItems] = useState([]);
  const [liveClientEquipamentos, setLiveClientEquipamentos] = useState([]);
  const [loadingClientCtx, setLoadingClientCtx] = useState(false);

  const [oldEquipSearch, setOldEquipSearch] = useState('');
  const [showAllOutOfStock, setShowAllOutOfStock] = useState(false);
  const [allOutOfStock, setAllOutOfStock] = useState([]);
  const [loadingOutOfStock, setLoadingOutOfStock] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const ensureAvailableLoaded = async () => {
    if (availLoaded || loadingAvail) return;
    try {
      setLoadingAvail(true);
      const list = await apiFetchAvailableEquipmentsForRemessa();
      setAvailableEquipments(list);
      setAvailLoaded(true);
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao buscar equipamentos disponíveis.', 'warning');
    } finally {
      setLoadingAvail(false);
    }
  };

  const handleToggleAllOutOfStock = async () => {
    const next = !showAllOutOfStock;
    setShowAllOutOfStock(next);
    if (!next || allOutOfStock.length > 0 || loadingOutOfStock) return;
    try {
      setLoadingOutOfStock(true);
      const list = await apiFetchEquipamentosForaDeEstoque();
      setAllOutOfStock(
        list.map((eq) => ({
          id_equipamentos: eq.id,
          nome: eq.nome,
          patrimonio: eq.patrimonio,
          numero_serie: eq.numeroSerie,
          status: eq.status,
          endereco_ip: ''
        }))
      );
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao listar todas as máquinas locadas.', 'warning');
    } finally {
      setLoadingOutOfStock(false);
    }
  };

  const filteredParceiros = useMemo(() => {
    const term = clientSearch.trim().toLowerCase();
    if (!term) return parceiros;
    return parceiros.filter((p) => {
      const hay = `${p.nome_principal || ''} ${p.nome_secundario || ''} ${p.end_cidade || ''} ${p.doc_principal || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [parceiros, clientSearch]);

  const selectedParceiro = useMemo(
    () => parceiros.find((p) => String(p.id_parceiros ?? p.id) === String(parceiroId)) || null,
    [parceiros, parceiroId]
  );

  const clientEquipamentos = useMemo(() => {
    const merged = new Map();
    liveClientEquipamentos.forEach((eq) => {
      if (eq?.id_equipamentos != null) merged.set(String(eq.id_equipamentos), eq);
    });
    (selectedParceiro?.equipamentos || []).forEach((eq) => {
      if (eq?.id_equipamentos != null && !merged.has(String(eq.id_equipamentos))) {
        merged.set(String(eq.id_equipamentos), eq);
      }
    });
    return Array.from(merged.values()).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [liveClientEquipamentos, selectedParceiro]);

  const withdrawCandidateList = useMemo(() => {
    const base = showAllOutOfStock ? allOutOfStock : clientEquipamentos;
    const term = oldEquipSearch.trim().toLowerCase();
    if (!term) return base;
    return base.filter((eq) => {
      const hay = `${eq.nome || ''} ${eq.patrimonio || ''} ${eq.numero_serie || ''} ${eq.status || ''} ${eq.departamento || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [showAllOutOfStock, allOutOfStock, clientEquipamentos, oldEquipSearch]);

  const filteredAvailable = useMemo(() => {
    const term = equipSearch.trim().toLowerCase();
    if (!term) return availableEquipments;
    return availableEquipments.filter((eq) => {
      const hay = `${eq.nome} ${eq.patrimonio} ${eq.numeroSerie} ${eq.marca} ${eq.modelo}`.toLowerCase();
      return hay.includes(term);
    });
  }, [availableEquipments, equipSearch]);

  const handleSelectParceiro = async (nextId) => {
    setParceiroId(nextId);
    setEquipamentoAntigoId('');
    setOldEquipSearch('');
    setShowAllOutOfStock(false);
    setClientContratos([]);
    setClientContractItems([]);
    setLiveClientEquipamentos([]);

    const partner = parceiros.find((p) => String(p.id_parceiros ?? p.id) === String(nextId));
    const firstLoc = partner?.localizacoes?.[0]?.id_parceiros_localizacao ?? '';
    setLocalizacaoId(firstLoc ? String(firstLoc) : '');
    setContratoId('');

    ensureAvailableLoaded();

    if (!nextId) return;
    try {
      setLoadingClientCtx(true);
      const ctx = await apiFetchClientSwapContext(nextId);
      setClientContratos(ctx.contratos || []);
      setClientContractItems(ctx.contratoItensAtivos || []);
      setLiveClientEquipamentos(ctx.clientEquipamentos || []);
      if (ctx.contratos?.length > 0) {
        const ativo = ctx.contratos.find((c) => {
          const st = String(c.status || '').toLowerCase();
          return !st || st.includes('ativ') || st.includes('vig');
        });
        setContratoId(String((ativo || ctx.contratos[0]).id_contratos));
      }
    } catch (err) {
      console.warn('Erro ao carregar contratos do cliente:', err);
    } finally {
      setLoadingClientCtx(false);
    }
  };

  const handleSelectEquipNovo = (nextId) => {
    setEquipamentoNovoId(nextId);
    const found = availableEquipments.find((eq) => String(eq.id) === String(nextId));
    if (found && contadorInicialNovo === '' && found.contadorInicial) {
      setContadorInicialNovo(String(found.contadorInicial));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!parceiroId) {
      if (showToast) showToast('Selecione o cliente da remessa.', 'warning');
      return;
    }
    if (!equipamentoNovoId) {
      if (showToast) showToast('Selecione o equipamento disponível para reservar.', 'warning');
      return;
    }
    if (modoOperacao === 'troca' && !equipamentoAntigoId) {
      if (showToast) showToast('Selecione qual impressora será retirada do cliente ou mude para Nova Instalação.', 'warning');
      return;
    }

    const matchedContractItem =
      modoOperacao === 'troca' && equipamentoAntigoId
        ? clientContractItems.find((ci) => String(ci.equipamentos_id) === String(equipamentoAntigoId))
        : null;

    setSubmitting(true);
    try {
      const ok = await onCreate({
        parceiroId,
        localizacaoId: localizacaoId || matchedContractItem?.parceiros_localizacao_id || null,
        contratoId: contratoId || matchedContractItem?.contratos_id || null,
        equipamentoNovoId,
        equipamentoAntigoId: modoOperacao === 'troca' && equipamentoAntigoId ? equipamentoAntigoId : null,
        contratoItemId: matchedContractItem?.id_contratos_itens || null,
        destinoAntigo,
        enderecoIp: enderecoIp.trim(),
        contadorInicialNovo: contadorInicialNovo !== '' ? parseInt(contadorInicialNovo, 10) : 0,
        observacoes: observacoes.trim(),
        tecnicoNome
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-truck-ramp-box" style={{ color: '#38bdf8' }}></i>
            Nova Remessa / Reserva
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting}>
            &times;
          </button>
        </div>

        <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '14px', lineHeight: 1.4 }}>
          Reserve uma máquina disponível no estoque para envio/instalação ou troca em um cliente. O equipamento fica reservado até a entrega ser confirmada em campo.
        </p>

        <form onSubmit={handleSubmit}>
          {/* 1. Cliente */}
          <div className="form-group-field">
            <label className="form-label-styled">1. Cliente Destino *</label>
            <input
              type="text"
              className="input-styled"
              style={{ fontSize: '0.8rem', padding: '7px 10px', marginBottom: '6px' }}
              placeholder="Filtrar cliente por nome, cidade ou CNPJ..."
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              disabled={submitting}
            />
            <select
              className="input-styled"
              value={parceiroId}
              onChange={(e) => handleSelectParceiro(e.target.value)}
              disabled={submitting}
              required
            >
              <option value="">-- Selecionar cliente ({filteredParceiros.length}) --</option>
              {filteredParceiros.map((p) => {
                const pId = p.id_parceiros ?? p.id;
                const city = p.end_cidade ? ` · ${p.end_cidade}` : '';
                return (
                  <option key={pId} value={String(pId)}>
                    {p.nome_principal}{city}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Unidade e Contrato (quando cliente selecionado) */}
          {selectedParceiro && (
            <div className="form-row-responsive" style={{ marginBottom: '12px' }}>
              {(selectedParceiro.localizacoes || []).length > 0 && (
                <div className="form-group-field" style={{ marginBottom: 0 }}>
                  <label className="form-label-styled" style={{ fontSize: '0.72rem' }}>Unidade / Local</label>
                  <select
                    className="input-styled"
                    style={{ fontSize: '0.78rem', padding: '7px 10px' }}
                    value={localizacaoId}
                    onChange={(e) => setLocalizacaoId(e.target.value)}
                    disabled={submitting}
                  >
                    <option value="">Principal / Não especificado</option>
                    {selectedParceiro.localizacoes.map((loc) => (
                      <option
                        key={loc.id_parceiros_localizacao}
                        value={String(loc.id_parceiros_localizacao)}
                      >
                        {loc.nome_site || loc.end_bairro || loc.end_cidade || 'Unidade'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {clientContratos.length > 0 && (
                <div className="form-group-field" style={{ marginBottom: 0 }}>
                  <label className="form-label-styled" style={{ fontSize: '0.72rem' }}>Contrato</label>
                  <select
                    className="input-styled"
                    style={{ fontSize: '0.78rem', padding: '7px 10px' }}
                    value={contratoId}
                    onChange={(e) => setContratoId(e.target.value)}
                    disabled={submitting || loadingClientCtx}
                  >
                    <option value="">Sem vínculo de contrato</option>
                    {clientContratos.map((c) => (
                      <option key={c.id_contratos} value={String(c.id_contratos)}>
                        {c.numero_contrato ? `Contrato ${c.numero_contrato}` : `Contrato #${c.id_contratos}`}
                        {c.status ? ` (${c.status})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* 2. Tipo de Operação */}
          <div className="form-group-field">
            <label className="form-label-styled">2. Tipo de Remessa</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { id: 'troca', label: 'Troca de Máquina', icon: 'fa-right-left' },
                { id: 'instalacao', label: 'Nova Instalação / Backup', icon: 'fa-plus-circle' }
              ].map((opt) => {
                const active = modoOperacao === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => setModoOperacao(opt.id)}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '10px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: `1px solid ${active ? 'rgba(56, 189, 248, 0.55)' : 'rgba(255,255,255,0.1)'}`,
                      background: active ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.04)',
                      color: active ? '#38bdf8' : '#94a3b8'
                    }}
                  >
                    <i className={`fa-solid ${opt.icon}`} style={{ marginRight: '5px' }}></i>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Máquina a retirar (se troca) */}
          {modoOperacao === 'troca' && selectedParceiro && (
            <div
              className="form-group-field"
              style={{
                background: 'rgba(249, 115, 22, 0.08)',
                border: '1px solid rgba(249, 115, 22, 0.25)',
                borderRadius: '10px',
                padding: '10px 12px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <label className="form-label-styled" style={{ color: '#fb923c', fontSize: '0.74rem', margin: 0 }}>
                  <i className="fa-solid fa-arrow-up-from-bracket" style={{ marginRight: '5px' }}></i>
                  Impressora a ser retirada do cliente
                </label>

                <button
                  type="button"
                  onClick={handleToggleAllOutOfStock}
                  disabled={submitting}
                  style={{
                    background: showAllOutOfStock ? 'rgba(249, 115, 22, 0.22)' : 'rgba(255, 255, 255, 0.06)',
                    border: `1px solid ${showAllOutOfStock ? 'rgba(249, 115, 22, 0.5)' : 'rgba(255, 255, 255, 0.14)'}`,
                    color: showAllOutOfStock ? '#fb923c' : '#cbd5e1',
                    borderRadius: '8px',
                    padding: '3px 8px',
                    fontSize: '0.69rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {showAllOutOfStock ? 'Somente do cliente' : 'Buscar em todas locadas'}
                </button>
              </div>

              {loadingClientCtx || loadingOutOfStock ? (
                <div style={{ fontSize: '0.78rem', color: '#94a3b8', padding: '8px 0' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px', color: '#fb923c' }}></i>
                  Carregando impressoras do cliente...
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    className="input-styled"
                    style={{ fontSize: '0.78rem', padding: '7px 10px', marginBottom: '6px' }}
                    placeholder="Filtrar por série (ex: BRBSQCF02V), patrimônio ou modelo..."
                    value={oldEquipSearch}
                    onChange={(e) => setOldEquipSearch(e.target.value)}
                    disabled={submitting}
                  />

                  {withdrawCandidateList.length === 0 ? (
                    <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginBottom: '8px' }}>
                      {showAllOutOfStock
                        ? 'Nenhuma máquina encontrada com este filtro.'
                        : 'Nenhuma impressora vinculada ao contrato/local deste cliente. Clique em "Buscar em todas locadas" acima para localizar por série ou patrimônio.'}
                    </div>
                  ) : (
                    <select
                      className="input-styled"
                      style={{ fontSize: '0.8rem', marginBottom: '8px' }}
                      value={equipamentoAntigoId}
                      onChange={(e) => {
                        const nextEqId = e.target.value;
                        setEquipamentoAntigoId(nextEqId);
                        const foundEq = withdrawCandidateList.find((eq) => String(eq.id_equipamentos) === String(nextEqId));
                        if (foundEq?.endereco_ip && !enderecoIp) {
                          setEnderecoIp(foundEq.endereco_ip);
                        }
                      }}
                      disabled={submitting}
                    >
                      <option value="">
                        -- Selecionar impressora a retirar ({withdrawCandidateList.length}) --
                      </option>
                      {withdrawCandidateList.map((eq) => (
                        <option key={eq.id_equipamentos} value={String(eq.id_equipamentos)}>
                          {eq.nome}
                          {eq.patrimonio ? ` (Pat. ${eq.patrimonio})` : ''}
                          {eq.numero_serie ? ` · Série ${eq.numero_serie}` : ''}
                          {eq.status && eq.status !== 'Locado' ? ` [${eq.status}]` : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  <div style={{ display: 'flex', gap: '6px' }}>
                    {[
                      { id: 'Em Manutenção', label: 'Destino: Manutenção' },
                      { id: 'Disponível', label: 'Destino: Estoque' }
                    ].map((d) => {
                      const active = destinoAntigo === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDestinoAntigo(d.id)}
                          disabled={submitting}
                          style={{
                            flex: 1,
                            padding: '6px 8px',
                            borderRadius: '8px',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: `1px solid ${active ? 'rgba(249, 115, 22, 0.55)' : 'rgba(255,255,255,0.1)'}`,
                            background: active ? 'rgba(249, 115, 22, 0.16)' : 'rgba(255,255,255,0.04)',
                            color: active ? '#fb923c' : '#94a3b8'
                          }}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 3. Equipamento Disponível a Reservar */}
          <div
            className="form-group-field"
            style={{
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              borderRadius: '10px',
              padding: '10px 12px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label className="form-label-styled" style={{ color: '#34d399', fontSize: '0.74rem', margin: 0 }}>
                <i className="fa-solid fa-box-open" style={{ marginRight: '5px' }}></i>
                3. Equipamento a Reservar (Disponível) *
              </label>
              {!availLoaded && !loadingAvail && (
                <button
                  type="button"
                  onClick={ensureAvailableLoaded}
                  style={{
                    background: 'rgba(16, 185, 129, 0.16)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#34d399',
                    borderRadius: '8px',
                    padding: '3px 8px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Carregar estoque
                </button>
              )}
            </div>

            <input
              type="text"
              className="input-styled"
              style={{ fontSize: '0.78rem', padding: '7px 10px', marginBottom: '6px' }}
              placeholder="Filtrar por patrimônio, série ou modelo..."
              value={equipSearch}
              onFocus={ensureAvailableLoaded}
              onChange={(e) => setEquipSearch(e.target.value)}
              disabled={submitting}
            />

            <select
              className="input-styled"
              style={{ fontSize: '0.8rem' }}
              value={equipamentoNovoId}
              onFocus={ensureAvailableLoaded}
              onChange={(e) => handleSelectEquipNovo(e.target.value)}
              disabled={submitting || loadingAvail}
              required
            >
              <option value="">
                {loadingAvail
                  ? '-- Carregando máquinas disponíveis --'
                  : availLoaded
                  ? `-- Selecionar impressora disponível (${filteredAvailable.length}) --`
                  : '-- Clique para carregar máquinas disponíveis --'}
              </option>
              {filteredAvailable.map((eq) => (
                <option key={eq.id} value={String(eq.id)}>
                  {eq.fullLabel}{eq.status && eq.status !== 'Disponível' ? ` [${eq.status}]` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.72rem' }}>Contador Inicial</label>
              <input
                type="number"
                className="input-styled"
                style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                placeholder="Ex: 1200"
                value={contadorInicialNovo}
                onChange={(e) => setContadorInicialNovo(e.target.value)}
                min="0"
                disabled={submitting}
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.72rem' }}>IP Previsto (opcional)</label>
              <input
                type="text"
                className="input-styled"
                style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                placeholder="Ex: 10.100.12.50"
                value={enderecoIp}
                onChange={(e) => setEnderecoIp(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-group-field" style={{ marginBottom: '16px' }}>
            <label className="form-label-styled" style={{ fontSize: '0.72rem' }}>Observações (opcional)</label>
            <textarea
              className="input-styled"
              rows="2"
              placeholder="Ex: Levar cabo USB, instalar na recepção, entrega combinada amanhã..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              disabled={submitting}
            ></textarea>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-mobile"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-mobile"
              disabled={submitting}
              style={{
                flex: 2,
                background: 'linear-gradient(135deg, #00a2e8, #0284c7)',
                color: '#ffffff',
                fontWeight: 700
              }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Reservando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-bookmark"></i> Criar Remessa / Reserva
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConfirmarEntregaModal({ remessa, item, tecnicoNome, usuarioId, onClose, onConfirm }) {
  const [contadorFinalAntigo, setContadorFinalAntigo] = useState(
    item.contador_final_antigo != null ? String(item.contador_final_antigo) : ''
  );
  const [contadorInicialNovo, setContadorInicialNovo] = useState(
    item.contador_inicial_novo != null ? String(item.contador_inicial_novo) : ''
  );
  const [destinoAntigo, setDestinoAntigo] = useState(item.destino_antigo || 'Em Manutenção');
  const [enderecoIp, setEnderecoIp] = useState(item.endereco_ip || '');
  const [setor, setSetor] = useState('');
  const [observacoes, setObservacoes] = useState(item.observacoes || '');
  const [submitting, setSubmitting] = useState(false);

  const isSwap = Boolean(item.equipamento_antigo_id);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm({
        remessa,
        item,
        contadorFinalAntigo: contadorFinalAntigo !== '' ? parseInt(contadorFinalAntigo, 10) : 0,
        contadorInicialNovo: contadorInicialNovo !== '' ? parseInt(contadorInicialNovo, 10) : 0,
        destinoAntigo,
        enderecoIp: enderecoIp.trim(),
        setor: setor.trim(),
        observacoes: observacoes.trim(),
        tecnicoNome,
        usuarioId
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-circle-check" style={{ color: '#34d399' }}></i>
            Confirmar Entrega {remessa.codigo ? `(${remessa.codigo})` : ''}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting}>
            &times;
          </button>
        </div>

        <div
          style={{
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: '10px',
            padding: '10px 12px',
            marginBottom: '12px',
            fontSize: '0.8rem',
            color: '#e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px'
          }}
        >
          <div>
            <span style={{ color: '#34d399', fontWeight: 700 }}>Instalando:</span>{' '}
            <strong>{item.equipamentoNovo?.fullLabel || `Equipamento #${item.equipamento_novo_id}`}</strong>
          </div>
          {isSwap && (
            <div>
              <span style={{ color: '#fb923c', fontWeight: 700 }}>Retirando:</span>{' '}
              <strong>{item.equipamentoAntigo?.fullLabel || `Equipamento #${item.equipamento_antigo_id}`}</strong>
            </div>
          )}
          <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>
            Cliente: <strong style={{ color: '#cbd5e1' }}>{remessa.parceiro?.nome_principal || 'Cliente'}</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {isSwap && (
            <>
              <div className="form-group-field">
                <label className="form-label-styled" style={{ fontSize: '0.74rem' }}>
                  Destino da máquina retirada
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {['Em Manutenção', 'Disponível'].map((opt) => {
                    const active = destinoAntigo === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={submitting}
                        onClick={() => setDestinoAntigo(opt)}
                        style={{
                          flex: 1,
                          padding: '7px 8px',
                          borderRadius: '8px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${active ? 'rgba(249, 115, 22, 0.6)' : 'rgba(255,255,255,0.1)'}`,
                          background: active ? 'rgba(249, 115, 22, 0.16)' : 'rgba(255,255,255,0.04)',
                          color: active ? '#fb923c' : '#94a3b8'
                        }}
                      >
                        {opt === 'Disponível' ? 'Estoque (Disponível)' : 'Em Manutenção'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="form-group-field">
                <label className="form-label-styled" style={{ fontSize: '0.74rem' }}>
                  Contador Final (Máquina Retirada)
                </label>
                <input
                  type="number"
                  className="input-styled"
                  placeholder="Ex: 78540"
                  value={contadorFinalAntigo}
                  onChange={(e) => setContadorFinalAntigo(e.target.value)}
                  min="0"
                  disabled={submitting}
                />
              </div>
            </>
          )}

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.74rem' }}>
                Contador Inicial (Nova)
              </label>
              <input
                type="number"
                className="input-styled"
                placeholder="Ex: 1200"
                value={contadorInicialNovo}
                onChange={(e) => setContadorInicialNovo(e.target.value)}
                min="0"
                disabled={submitting}
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled" style={{ fontSize: '0.74rem' }}>
                IP de Rede
              </label>
              <input
                type="text"
                className="input-styled"
                placeholder="Ex: 10.100.12.50"
                value={enderecoIp}
                onChange={(e) => setEnderecoIp(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="form-group-field">
            <label className="form-label-styled" style={{ fontSize: '0.74rem' }}>Setor / Departamento (opcional)</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: Recepção, Financeiro..."
              value={setor}
              onChange={(e) => setSetor(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="form-group-field" style={{ marginBottom: '16px' }}>
            <label className="form-label-styled" style={{ fontSize: '0.74rem' }}>Observação da Entrega (opcional)</label>
            <textarea
              className="input-styled"
              rows="2"
              placeholder="Detalhes da instalação, testes ou recebedor..."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              disabled={submitting}
            ></textarea>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-mobile"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-mobile btn-complete"
              disabled={submitting}
              style={{ flex: 2 }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Efetivando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check"></i> Efetivar Entrega
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CancelarRemessaModal({ remessa, tecnicoNome, onClose, onConfirm }) {
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pendingItems = (remessa.itens || []).filter((it) => it.statusGroup === 'ativa');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm({ remessa, motivo: motivo.trim(), tecnicoNome });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal-card" style={{ maxWidth: '450px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-title-row">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-ban" style={{ color: '#f87171' }}></i>
            Cancelar Reserva {remessa.codigo ? `(${remessa.codigo})` : ''}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={submitting}>
            &times;
          </button>
        </div>

        <p style={{ fontSize: '0.82rem', color: '#cbd5e1', marginBottom: '12px', lineHeight: 1.45 }}>
          Ao cancelar, a remessa de <strong style={{ color: '#f8fafc' }}>{remessa.parceiro?.nome_principal || 'Cliente'}</strong> será encerrada e os equipamentos pendentes voltarão imediatamente para <strong style={{ color: '#34d399' }}>Disponível</strong> no estoque.
        </p>

        {pendingItems.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '12px' }}>
            {pendingItems.map((it) => (
              <div
                key={it.id_remessa_item}
                style={{
                  fontSize: '0.76rem',
                  color: '#e2e8f0',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  borderRadius: '8px',
                  padding: '6px 10px'
                }}
              >
                <i className="fa-solid fa-warehouse" style={{ color: '#34d399', marginRight: '6px' }}></i>
                Retorna ao estoque: <strong>{it.equipamentoNovo?.fullLabel || `ID ${it.equipamento_novo_id}`}</strong>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group-field" style={{ marginBottom: '16px' }}>
            <label className="form-label-styled">Motivo do cancelamento (opcional)</label>
            <input
              type="text"
              className="input-styled"
              placeholder="Ex: Cliente desistiu / Máquina consertada no local..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn-mobile"
              onClick={onClose}
              disabled={submitting}
              style={{ flex: 1, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
            >
              Voltar
            </button>
            <button
              type="submit"
              className="btn-mobile"
              disabled={submitting}
              style={{
                flex: 2,
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                color: '#ffffff',
                fontWeight: 700
              }}
            >
              {submitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Cancelando...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-ban"></i> Confirmar Cancelamento
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RemessasView({
  remessas = [],
  loading = false,
  parceiros = [],
  selectedCity = '',
  tecnicoNome = '',
  usuarioId = null,
  onCreateRemessa,
  onConfirmRemessaItem,
  onCancelRemessa,
  showToast
}) {
  const [statusFilter, setStatusFilter] = useState('ativa');
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deliveryTarget, setDeliveryTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const cityFiltered = useMemo(() => {
    const selCityKey = normalizeCityKey(selectedCity);
    if (!selCityKey) return remessas;
    return remessas.filter((rem) => {
      if (rem.localizacao?.end_cidade && normalizeCityKey(rem.localizacao.end_cidade) === selCityKey) {
        return true;
      }
      if (rem.parceiro) {
        const pCities = extractPartnerCities(rem.parceiro);
        return Array.from(pCities).some((c) => normalizeCityKey(c) === selCityKey);
      }
      return false;
    });
  }, [remessas, selectedCity]);

  const counts = useMemo(() => {
    const c = { ativa: 0, concluida: 0, cancelada: 0 };
    cityFiltered.forEach((r) => {
      if (c[r.statusGroup] !== undefined) c[r.statusGroup] += 1;
    });
    return c;
  }, [cityFiltered]);

  const filteredList = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return cityFiltered.filter((rem) => {
      if (rem.statusGroup !== statusFilter) return false;
      if (!term) return true;
      const itemsText = (rem.itens || [])
        .map(
          (it) =>
            `${it.equipamentoNovo?.fullLabel || ''} ${it.equipamentoAntigo?.fullLabel || ''} ${it.endereco_ip || ''}`
        )
        .join(' ');
      const hay = `${rem.codigo || ''} ${rem.status || ''} ${rem.parceiro?.nome_principal || ''} ${rem.localizacao?.nome_site || ''} ${rem.localizacao?.end_cidade || rem.parceiro?.end_cidade || ''} ${rem.observacoes || ''} ${itemsText}`.toLowerCase();
      return hay.includes(term);
    });
  }, [cityFiltered, statusFilter, searchTerm]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '0 16px 24px' }}>
      {/* Barra Superior: Busca, Nova Reserva e Filtros de Status */}
      <div className="os-card" style={{ padding: '14px 16px', margin: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-truck-ramp-box" style={{ color: '#38bdf8', fontSize: '1.05rem' }}></i>
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#f8fafc' }}>
                Remessas & Reservas de Equipamentos
              </div>
              <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>
                Reserve máquinas antes da visita e efetive a troca ou instalação no cliente
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-mobile"
            onClick={() => setShowCreateModal(true)}
            style={{
              background: 'linear-gradient(135deg, #00a2e8, #0284c7)',
              color: '#ffffff',
              padding: '8px 14px',
              fontSize: '0.78rem',
              fontWeight: 700
            }}
          >
            <i className="fa-solid fa-plus"></i> Nova Remessa / Reserva
          </button>
        </div>

        <div style={{ position: 'relative', marginBottom: '10px' }}>
          <input
            type="text"
            className="input-styled"
            style={{ paddingLeft: '36px', fontSize: '0.82rem' }}
            placeholder="Buscar por código, cliente, cidade, patrimônio ou série..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <i
            className="fa-solid fa-magnifying-glass"
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#94a3b8',
              fontSize: '0.82rem'
            }}
          ></i>
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                fontSize: '1rem'
              }}
            >
              &times;
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  flex: '1 1 110px',
                  padding: '7px 10px',
                  borderRadius: '10px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  border: `1px solid ${active ? 'rgba(56, 189, 248, 0.5)' : 'rgba(255,255,255,0.08)'}`,
                  background: active ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.03)',
                  color: active ? '#f8fafc' : '#94a3b8'
                }}
              >
                <i className={`fa-solid ${tab.icon}`} style={{ color: active ? '#38bdf8' : undefined }}></i>
                <span>{tab.label}</span>
                <span
                  style={{
                    fontSize: '0.7rem',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    background: active ? 'rgba(56, 189, 248, 0.28)' : 'rgba(255,255,255,0.08)',
                    color: active ? '#e0f2fe' : '#cbd5e1'
                  }}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista de Remessas */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: '#94a3b8' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: '#00a2e8' }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando remessas e reservas...</p>
        </div>
      ) : filteredList.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: '#94a3b8' }}>
          <i className="fa-solid fa-truck-ramp-box fa-3x" style={{ opacity: 0.45 }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>
            {searchTerm
              ? 'Nenhuma remessa encontrada para esta busca.'
              : statusFilter === 'ativa'
              ? 'Nenhuma remessa ou reserva pendente no momento.'
              : statusFilter === 'concluida'
              ? 'Nenhuma remessa concluída encontrada.'
              : 'Nenhuma remessa cancelada.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filteredList.map((rem) => {
            const loc = rem.localizacao || {};
            const parc = rem.parceiro || {};
            const clienteNome = parc.nome_principal || 'Cliente não informado';
            const cidade = loc.end_cidade || parc.end_cidade || '';
            const unidade = loc.nome_site || '';
            const endLog = loc.end_logradouro || parc.end_logradouro || '';
            const endNum = loc.end_numero || parc.end_numero || '';
            const endBairro = loc.end_bairro || parc.end_bairro || '';
            const endereco = [endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '', endBairro, cidade]
              .filter(Boolean)
              .join(' - ');

            const foneRaw = loc.contato1_fone || parc.contato1_fone || '';
            const foneClean = String(foneRaw).replace(/\D/g, '');
            const hasPhone = foneClean.length >= 8;
            const waNumber = foneClean.startsWith('55') && foneClean.length >= 12 ? foneClean : `55${foneClean}`;
            const badgeStyle = getStatusBadgeStyle(rem.statusGroup);

            return (
              <article key={rem.id_remessa} className="os-card" style={{ padding: '14px 16px', margin: 0 }}>
                {/* Cabeçalho da Remessa */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, color: '#38bdf8', fontSize: '0.84rem' }}>
                      {rem.codigo || `REM #${rem.id_remessa}`}
                    </span>
                    <span
                      style={{
                        ...badgeStyle,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '999px'
                      }}
                    >
                      {rem.status || 'Reservada'}
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        background: rem.isTroca ? 'rgba(249, 115, 22, 0.14)' : 'rgba(56, 189, 248, 0.14)',
                        color: rem.isTroca ? '#fb923c' : '#7dd3fc'
                      }}
                    >
                      <i className={`fa-solid ${rem.isTroca ? 'fa-right-left' : 'fa-plus-circle'}`} style={{ marginRight: '4px' }}></i>
                      {rem.isTroca ? 'Troca' : 'Instalação'}
                    </span>
                  </div>

                  <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    <i className="fa-regular fa-calendar" style={{ marginRight: '4px' }}></i>
                    {formatDateBr(rem.data_envio || rem.created_at)}
                  </span>
                </div>

                {/* Cliente e Local */}
                <div className="client-title" style={{ fontSize: '1rem', marginBottom: '2px' }}>
                  {clienteNome}
                  {cidade && <span style={{ color: '#94a3b8', fontWeight: 500, fontSize: '0.84rem' }}> · {cidade}</span>}
                </div>

                {(unidade || rem.contrato?.numero_contrato) && (
                  <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginBottom: '8px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {unidade && (
                      <span>
                        <i className="fa-solid fa-location-dot" style={{ color: '#38bdf8', marginRight: '4px' }}></i>
                        {unidade}
                      </span>
                    )}
                    {rem.contrato?.numero_contrato && (
                      <span>
                        <i className="fa-solid fa-file-contract" style={{ color: '#94a3b8', marginRight: '4px' }}></i>
                        Contrato {rem.contrato.numero_contrato}
                      </span>
                    )}
                  </div>
                )}

                {/* Itens da Remessa */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                  {rem.itens.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontStyle: 'italic' }}>
                      Nenhum equipamento vinculado a esta remessa.
                    </div>
                  ) : (
                    rem.itens.map((it) => {
                      const isPending = it.statusGroup === 'ativa';
                      return (
                        <div
                          key={it.id_remessa_item}
                          style={{
                            background: 'rgba(7, 11, 18, 0.52)',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            borderRadius: '10px',
                            padding: '10px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                              <div style={{ fontSize: '0.8rem', color: '#e2e8f0' }}>
                                <span style={{ color: '#34d399', fontWeight: 700, marginRight: '5px' }}>
                                  <i className="fa-solid fa-arrow-down-to-bracket"></i> Envia:
                                </span>
                                <strong>{it.equipamentoNovo?.fullLabel || `Equipamento #${it.equipamento_novo_id}`}</strong>
                              </div>

                              {it.equipamento_antigo_id && (
                                <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                                  <span style={{ color: '#fb923c', fontWeight: 700, marginRight: '5px' }}>
                                    <i className="fa-solid fa-arrow-up-from-bracket"></i> Retira:
                                  </span>
                                  <strong>{it.equipamentoAntigo?.fullLabel || `Equipamento #${it.equipamento_antigo_id}`}</strong>
                                  {it.destino_antigo && (
                                    <span style={{ color: '#94a3b8' }}> → {it.destino_antigo}</span>
                                  )}
                                </div>
                              )}

                              {(it.endereco_ip || it.contador_inicial_novo > 0 || it.contador_final_antigo > 0) && (
                                <div style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                  {it.endereco_ip && <span>IP: <strong style={{ color: '#cbd5e1' }}>{it.endereco_ip}</strong></span>}
                                  {it.contador_inicial_novo > 0 && <span>Cont. inicial: {it.contador_inicial_novo}</span>}
                                  {it.contador_final_antigo > 0 && <span>Cont. retirada: {it.contador_final_antigo}</span>}
                                </div>
                              )}
                            </div>

                            {isPending && rem.statusGroup === 'ativa' && (
                              <button
                                type="button"
                                className="btn-mobile btn-complete"
                                style={{ padding: '7px 12px', fontSize: '0.76rem', whiteSpace: 'nowrap' }}
                                onClick={() => setDeliveryTarget({ remessa: rem, item: it })}
                              >
                                <i className="fa-solid fa-check"></i> Confirmar Entrega
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {rem.observacoes && (
                  <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '8px', whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                    <strong style={{ color: '#cbd5e1' }}>Obs.:</strong> {rem.observacoes}
                  </div>
                )}

                {/* Rodapé de Ações */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed rgba(255,255,255,0.08)' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {endereco && (
                      <a
                        href={`https://maps.google.com/?q=${encodeURIComponent(endereco)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-mobile btn-maps"
                        style={{ padding: '6px 10px', fontSize: '0.74rem' }}
                      >
                        <i className="fa-solid fa-map-location-dot"></i> Maps
                      </a>
                    )}
                    {hasPhone && (
                      <a
                        href={`https://wa.me/${waNumber}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-mobile btn-wats"
                        style={{ padding: '6px 10px', fontSize: '0.74rem' }}
                      >
                        <i className="fa-brands fa-whatsapp"></i> WhatsApp
                      </a>
                    )}
                  </div>

                  {rem.statusGroup === 'ativa' && (
                    <button
                      type="button"
                      className="btn-mobile"
                      style={{
                        padding: '6px 10px',
                        fontSize: '0.74rem',
                        background: 'rgba(239, 68, 68, 0.14)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        color: '#f87171'
                      }}
                      onClick={() => setCancelTarget(rem)}
                    >
                      <i className="fa-solid fa-ban"></i> Cancelar Reserva
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modais */}
      {showCreateModal && (
        <NovaRemessaModal
          parceiros={parceiros}
          tecnicoNome={tecnicoNome}
          onClose={() => setShowCreateModal(false)}
          onCreate={onCreateRemessa}
          showToast={showToast}
        />
      )}

      {deliveryTarget && (
        <ConfirmarEntregaModal
          remessa={deliveryTarget.remessa}
          item={deliveryTarget.item}
          tecnicoNome={tecnicoNome}
          usuarioId={usuarioId}
          onClose={() => setDeliveryTarget(null)}
          onConfirm={onConfirmRemessaItem}
        />
      )}

      {cancelTarget && (
        <CancelarRemessaModal
          remessa={cancelTarget}
          tecnicoNome={tecnicoNome}
          onClose={() => setCancelTarget(null)}
          onConfirm={onCancelRemessa}
        />
      )}
    </div>
  );
}
