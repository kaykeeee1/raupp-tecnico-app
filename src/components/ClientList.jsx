import React, { useState, useMemo } from 'react';
import { extractPartnerCities, normalizeCityKey } from '../domain/parceiros/cityExtractor';

export function ClientList({
  parceiros,
  loading,
  selectedCity,
  onOpenHistory,
  onRequestReturnEquipment,
  onRequestAssignEquipment
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const filteredParceiros = useMemo(() => {
    const selCityKey = normalizeCityKey(selectedCity);
    const term = searchTerm.trim().toLowerCase();

    return parceiros.filter((p) => {
      if (selCityKey) {
        const pCities = extractPartnerCities(p);
        const cityMatch = Array.from(pCities).some(c => normalizeCityKey(c) === selCityKey);
        if (!cityMatch) return false;
      }

      if (!term) return true;

      const nome = (p.nome_principal || '').toLowerCase();
      const fantasia = (p.nome_secundario || '').toLowerCase();
      const doc = (p.doc_principal || '').toLowerCase();
      const cidade = (p.end_cidade || p.cidade || '').toLowerCase();
      const bairro = (p.end_bairro || '').toLowerCase();
      const locInfo = Array.isArray(p.localizacoes)
        ? p.localizacoes.map((l) => `${l.nome_site || ''} ${l.end_cidade || l.cidade || ''} ${l.end_bairro || ''} ${l.end_logradouro || ''}`).join(' ').toLowerCase()
        : '';
      const eqInfo = Array.isArray(p.equipamentos)
        ? p.equipamentos.map((e) => `${e.nome || ''} ${e.patrimonio || ''} ${e.numero_serie || ''} ${e.departamento || ''} ${e.endereco_ip || ''}`).join(' ').toLowerCase()
        : '';

      return (
        nome.includes(term) ||
        fantasia.includes(term) ||
        doc.includes(term) ||
        cidade.includes(term) ||
        bairro.includes(term) ||
        locInfo.includes(term) ||
        eqInfo.includes(term)
      );
    });
  }, [parceiros, selectedCity, searchTerm]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Barra de Pesquisa */}
      <div className="os-card" style={{ padding: '14px 16px', margin: 0 }}>
        <div className="form-group-field" style={{ margin: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <label className="form-label-styled" style={{ margin: 0 }}>
              <i className="fa-solid fa-magnifying-glass" style={{ marginRight: '6px', color: '#60a5fa' }}></i>
              Buscar Cliente / Parceiro
            </label>
            {onRequestReturnEquipment && (
              <button
                type="button"
                onClick={() => onRequestReturnEquipment(null)}
                style={{
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: '#34d399',
                  padding: '5px 10px',
                  borderRadius: '10px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <i className="fa-solid fa-warehouse"></i>
                Devolver Máquina p/ Estoque
              </button>
            )}
          </div>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              className="input-styled"
              style={{ paddingLeft: '40px' }}
              placeholder="Digite o nome, CNPJ/CPF, cidade, impressora ou série..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <i
              className="fa-solid fa-search"
              style={{
                position: 'absolute',
                left: '14px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94a3b8'
              }}
            ></i>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: '14px',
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
        </div>
        <div style={{ marginTop: '8px', fontSize: '0.78rem', color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
          <span>Exibindo {filteredParceiros.length} de {parceiros.length} clientes</span>
          {searchTerm && <span>Filtro ativo: "{searchTerm}"</span>}
        </div>
      </div>

      {/* Lista de Clientes */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: '#94a3b8' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: '#00a2e8' }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando cadastro de clientes...</p>
        </div>
      ) : filteredParceiros.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
          <i className="fa-solid fa-building-user fa-3x" style={{ opacity: 0.5 }}></i>
          <p style={{ marginTop: '12px', fontWeight: 500 }}>Nenhum cliente encontrado.</p>
        </div>
      ) : (
        <div className="client-cards-container">
          {filteredParceiros.map((p, idx) => {
            const pKey = p.id_parceiros ?? p.id ?? idx;
            const isExpanded = expandedId === pKey;
            const foneClean = (p.contato1_fone || '').replace(/\D/g, '');
            const hasPhone = foneClean.length >= 8;
            const waNumber = foneClean.startsWith('55') && foneClean.length >= 12 ? foneClean : `55${foneClean}`;

            // Endereço principal
            const endLog = p.end_logradouro || '';
            const endNum = p.end_numero || '';
            const endComp = p.end_complemento || '';
            const endBairro = p.end_bairro || '';
            const endCid = p.end_cidade || '';
            const endUf = p.end_uf || '';

            const partesEndereco = [
              endLog ? `${endLog}${endNum ? `, ${endNum}` : ''}` : '',
              endComp,
              endBairro,
              endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : ''
            ].filter(Boolean);

            const enderecoCompleto = partesEndereco.join(' - ');
            const mapsUrl = enderecoCompleto ? `https://maps.google.com/?q=${encodeURIComponent(enderecoCompleto)}` : '#';
            const localizacoes = p.localizacoes || [];
            const equipamentos = p.equipamentos || [];

            return (
              <div className="os-card" key={pKey} style={{ padding: '14px 16px', margin: 0 }}>
                {/* Visão Compacta */}
                <div className="os-card-top" style={{ marginBottom: '6px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="os-tag" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
                      <i className="fa-solid fa-building" style={{ marginRight: '4px' }}></i>
                      {p.tipo_pessoa || 'PJ'}
                    </span>
                    {equipamentos.length > 0 && (
                      <span className="os-tag" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#34d399' }}>
                        <i className="fa-solid fa-print" style={{ marginRight: '4px' }}></i>
                        {equipamentos.length} {equipamentos.length === 1 ? 'impressora' : 'impressoras'}
                      </span>
                    )}
                    {p.doc_principal && (
                      <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 500 }}>
                        Doc: <strong style={{ color: '#f1f5f9' }}>{p.doc_principal}</strong>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn-expand-toggle"
                    onClick={() => toggleExpand(pKey)}
                    style={{
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: '1px solid rgba(255, 255, 255, 0.12)',
                      color: '#38bdf8',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    {isExpanded ? (
                      <>
                        <i className="fa-solid fa-chevron-up"></i> Recolher
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-chevron-down"></i> Detalhes
                      </>
                    )}
                  </button>
                </div>

                <div className="client-title" style={{ fontSize: '1.05rem', marginBottom: '4px' }}>
                  {p.nome_principal}
                </div>

                {!isExpanded && endCid && (
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    <i className="fa-solid fa-location-dot" style={{ marginRight: '4px', color: '#38bdf8' }}></i>
                    {[endBairro, endCid ? `${endCid}${endUf ? ` - ${endUf}` : ''}` : ''].filter(Boolean).join(', ')}
                  </div>
                )}

                {/* Visão Expandida */}
                {isExpanded && (
                  <div style={{ animation: 'fadeIn 0.2s ease-out', marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                    {p.nome_secundario && p.nome_secundario !== p.nome_principal && (
                      <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '8px' }}>
                        Fantasia: <strong style={{ color: '#cbd5e1' }}>{p.nome_secundario}</strong>
                      </div>
                    )}

                    {enderecoCompleto && (
                      <div className="card-detail-row">
                        <i className="fa-solid fa-location-dot" style={{ color: '#f43f5e' }}></i>
                        <span>{enderecoCompleto}</span>
                      </div>
                    )}

                    {(p.contato1_nome || p.contato1_fone) && (
                      <div className="card-detail-row">
                        <i className="fa-solid fa-user-gear" style={{ color: '#34d399' }}></i>
                        <span>
                          Contato: <strong style={{ color: '#fff' }}>{p.contato1_nome || 'Responsável'}</strong>{' '}
                          {p.contato1_fone ? `(${p.contato1_fone})` : ''}
                        </span>
                      </div>
                    )}

                    {/* Locais / Filiais cadastradas */}
                    {localizacoes.length > 0 && (
                      <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                        <strong style={{ fontSize: '0.72rem', color: '#60a5fa', display: 'block', textTransform: 'uppercase', marginBottom: '4px' }}>
                          <i className="fa-solid fa-sitemap" style={{ marginRight: '4px' }}></i> Locais / Unidades ({localizacoes.length}):
                        </strong>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {localizacoes.map((loc, locIdx) => {
                            const locAddr = [loc.end_logradouro, loc.end_numero, loc.end_bairro, loc.end_cidade].filter(Boolean).join(', ');
                            return (
                              <div
                                key={loc.id_parceiros_localizacao ?? loc.id ?? locIdx}
                                style={{
                                  fontSize: '0.78rem',
                                  color: '#cbd5e1',
                                  background: 'rgba(15, 23, 42, 0.6)',
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid rgba(255,255,255,0.05)'
                                }}
                              >
                                <strong style={{ color: '#38bdf8' }}>{loc.nome_site || 'Unidade'}:</strong> {locAddr || 'Endereço não informado'}
                                {loc.contato1_fone && <span style={{ color: '#94a3b8', marginLeft: '6px' }}>({loc.contato1_fone})</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Impressoras Instaladas no Cliente */}
                    <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                        <strong style={{ fontSize: '0.72rem', color: '#34d399', textTransform: 'uppercase' }}>
                          <i className="fa-solid fa-print" style={{ marginRight: '5px' }}></i>
                          Impressoras Instaladas ({equipamentos.length}):
                        </strong>
                        {onRequestAssignEquipment && (
                          <button
                            type="button"
                            onClick={() => onRequestAssignEquipment(p)}
                            style={{
                              background: 'rgba(56, 189, 248, 0.15)',
                              border: '1px solid rgba(56, 189, 248, 0.35)',
                              color: '#38bdf8',
                              padding: '4px 9px',
                              borderRadius: '8px',
                              fontSize: '0.71rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <i className="fa-solid fa-plus"></i> Instalar / Retornar Máquina
                          </button>
                        )}
                      </div>

                      {equipamentos.length === 0 ? (
                        <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                          Nenhuma impressora instalada vinculada a este cliente.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {equipamentos.map((eq) => (
                            <div
                              key={eq.id_equipamentos}
                              style={{
                                fontSize: '0.78rem',
                                color: '#e2e8f0',
                                background: 'rgba(16, 185, 129, 0.08)',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: '1px solid rgba(16, 185, 129, 0.2)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '8px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <strong style={{ color: '#f8fafc' }}>{eq.nome}</strong>
                                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                                  {[
                                    eq.patrimonio ? `Pat. ${eq.patrimonio}` : '',
                                    eq.numero_serie ? `Série: ${eq.numero_serie}` : '',
                                    eq.departamento ? `Setor: ${eq.departamento}` : '',
                                    eq.endereco_ip ? `IP: ${eq.endereco_ip}` : ''
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'Sem dados adicionais'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {onOpenHistory && (
                                  <button
                                    type="button"
                                    className="btn-mobile btn-call"
                                    style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                                    onClick={() => onOpenHistory(eq.id_equipamentos, eq.nome, eq.numero_serie)}
                                  >
                                    <i className="fa-solid fa-clock-rotate-left"></i> Histórico
                                  </button>
                                )}
                                {onRequestReturnEquipment && (
                                  <button
                                    type="button"
                                    className="btn-mobile"
                                    style={{
                                      padding: '4px 10px',
                                      fontSize: '0.72rem',
                                      background: 'rgba(16, 185, 129, 0.16)',
                                      border: '1px solid rgba(16, 185, 129, 0.35)',
                                      color: '#34d399'
                                    }}
                                    onClick={() =>
                                      onRequestReturnEquipment({
                                        id: eq.id_equipamentos,
                                        nome: eq.nome,
                                        fullLabel: `${eq.nome}${eq.patrimonio ? ` (Pat. ${eq.patrimonio})` : ''}${eq.numero_serie ? ` · Série ${eq.numero_serie}` : ''}`
                                      })
                                    }
                                  >
                                    <i className="fa-solid fa-warehouse"></i> Estoque
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Botões de Ação Rápida */}
                    <div className="actions-grid" style={{ marginTop: '14px' }}>
                      {enderecoCompleto && (
                        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-mobile btn-maps">
                          <i className="fa-solid fa-map-location-dot"></i> Maps / Waze
                        </a>
                      )}

                      {hasPhone && (
                        <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" className="btn-mobile btn-wats">
                          <i className="fa-brands fa-whatsapp"></i> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
