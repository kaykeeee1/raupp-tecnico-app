import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { useToast } from './hooks/useToast';
import { useEstoqueVolante } from './hooks/useEstoqueVolante';
import { useChamados } from './hooks/useChamados';
import { useRemessas } from './hooks/useRemessas';

import { Login } from './components/Login';
import { Header } from './components/Header';
import { TabNav } from './components/TabNav';
import { OsCard } from './components/OsCard';
import { ClientList } from './components/ClientList';
import { CityFilter } from './components/CityFilter';
import { TechMaleta } from './components/TechMaleta';
import { SignatureModal } from './components/SignatureModal';
import { EquipmentHistoryModal } from './components/EquipmentHistoryModal';
import { ClosedOsList } from './components/ClosedOsList';
import { WhatsappReceiptModal } from './components/WhatsappReceiptModal';
import { ReturnEquipmentModal } from './components/ReturnEquipmentModal';
import { AssignEquipmentModal } from './components/AssignEquipmentModal';
import { RemessasView } from './components/RemessasView';
import {
  apiDevolverEquipamentoEstoque,
  apiVincularEquipamentoCliente
} from './services/supabase/equipamentosService';

function TechnicalApp() {
  const { user, loading: authLoading, logout } = useAuth();
  const { showToast } = useToast();
  const { maletaMetrics, updateMaletaMetrics } = useEstoqueVolante();

  const [currentTab, setCurrentTab] = useState('aberto');
  const [selectedCity, setSelectedCity] = useState('');
  const [activeOsForSignature, setActiveOsForSignature] = useState(null);
  const [historyModalData, setHistoryModalData] = useState(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState(null);
  const [returnModalState, setReturnModalState] = useState(null);
  const [assignPartnerTarget, setAssignPartnerTarget] = useState(null);

  const {
    loading: dataLoading,
    loadingParceiros,
    parceiros,
    loadData,
    clearData,
    startOs,
    completeOs,
    reopenOs,
    getFilteredData
  } = useChamados({ showToast, updateMaletaMetrics });

  const {
    remessas,
    loadingRemessas,
    activeRemessasCount,
    loadRemessas,
    clearRemessas,
    createRemessa,
    confirmRemessaItem,
    cancelRemessa
  } = useRemessas({
    showToast,
    onAfterMutation: async () => {
      const updatedParceiros = await loadData();
      await loadRemessas(updatedParceiros);
    }
  });

  const refreshAll = useCallback(async () => {
    const loadedParceiros = await loadData();
    await loadRemessas(loadedParceiros);
  }, [loadData, loadRemessas]);

  useEffect(() => {
    if (user) {
      refreshAll();
    } else {
      clearData();
      clearRemessas();
    }
  }, [user, refreshAll, clearData, clearRemessas]);

  const filteredData = useMemo(
    () => getFilteredData(currentTab, selectedCity),
    [getFilteredData, currentTab, selectedCity]
  );

  const handleOpenHistory = (equipamentoId, equipamentoLabel, numeroSerie) => {
    setHistoryModalData({ equipamentoId, equipamentoLabel, numeroSerie });
  };

  const handleStartOs = async (osId) => {
    const ok = await startOs(osId);
    if (ok) {
      setCurrentTab('em_atendimento');
    }
  };

  const handleCompleteOsSubmit = async (
    payload,
    pecasUtilizadas = [],
    whatsappOptions = null,
    trocaOptions = null
  ) => {
    if (!activeOsForSignature) return;
    const clienteNome =
      activeOsForSignature.parceiro?.nome_principal ||
      activeOsForSignature.solicitante_nome ||
      'Cliente';

    const result = await completeOs(
      activeOsForSignature.id_os_chamados,
      payload,
      pecasUtilizadas,
      {
        numero_os: activeOsForSignature.numero_os,
        clienteNome,
        os: activeOsForSignature,
        tecnicoNome: user?.nome || '',
        usuarioId: user?.id || null
      },
      whatsappOptions,
      trocaOptions
    );
    setActiveOsForSignature(null);
    setCurrentTab('concluido');

    if (result?.whatsappReceipt?.mode === 'wa_link') {
      setWhatsappReceipt(result.whatsappReceipt);
    }
  };

  const handleReopenOs = async (os, options = {}) => {
    const targetStatus = options.targetStatus === 'aberto' ? 'aberto' : 'em_atendimento';
    const ok = await reopenOs(os, {
      targetStatus,
      motivo: options.motivo || '',
      tecnicoNome: user?.nome || '',
      estornarPecas: Boolean(options.estornarPecas)
    });
    if (ok) {
      setCurrentTab(targetStatus);
    }
    return ok;
  };

  const handleOpenReturnModal = (equipmentOrNull = null) => {
    setReturnModalState({ initialEquipment: equipmentOrNull });
  };

  const handleConfirmReturnEquipment = async ({
    equipamentoId,
    equipamentoLabel,
    motivo,
    ordemServicoId
  }) => {
    try {
      await apiDevolverEquipamentoEstoque({
        equipamentoId,
        motivo,
        tecnicoNome: user?.nome || '',
        usuarioId: user?.id || null,
        ordemServicoId
      });
      showToast(`${equipamentoLabel} devolvido ao estoque (Disponível)!`, 'success');
      await refreshAll();
      return true;
    } catch (err) {
      showToast(err.message || 'Erro ao devolver equipamento ao estoque.', 'error');
      return false;
    }
  };

  const handleConfirmAssignEquipment = async (payload) => {
    try {
      const res = await apiVincularEquipamentoCliente(payload);
      showToast(
        `${payload.equipamento.fullLabel} vinculada a ${payload.parceiro?.nome_principal || 'cliente'} (${res.tipoMovimentacao})!`,
        'success'
      );
      await refreshAll();
      return true;
    } catch (err) {
      showToast(err.message || 'Erro ao vincular equipamento ao cliente.', 'error');
      return false;
    }
  };

  const handleLogout = async () => {
    await logout();
    clearData();
    clearRemessas();
    setSelectedCity('');
    setActiveOsForSignature(null);
    setHistoryModalData(null);
    setWhatsappReceipt(null);
    setReturnModalState(null);
    setAssignPartnerTarget(null);
    setCurrentTab('aberto');
  };

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
        <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: '#00a2e8' }}></i>
        <p style={{ marginTop: '12px', fontWeight: 500 }}>Verificando sessão...</p>
      </div>
    );
  }

  if (!user) {
    return <Login showToast={showToast} />;
  }

  const {
    availableCities,
    abertos,
    emCurso,
    concluidos,
    filteredList,
    filteredByCityParceiros,
    totalForCurrentTab
  } = filteredData;

  return (
    <div className="app-container">
      {/* Ambient Background */}
      <div className="bg-decor bg-decor-1"></div>
      <div className="bg-decor bg-decor-2"></div>

      <Header user={user} onRefresh={refreshAll} onLogout={handleLogout} />

      <TabNav
        currentTab={currentTab}
        onChangeTab={setCurrentTab}
        counts={{
          abertos: abertos.length,
          emCurso: emCurso.length,
          concluidos: concluidos.length,
          clientes: filteredByCityParceiros.length,
          remessasAtivas: activeRemessasCount,
          maletaTotal: maletaMetrics.total,
          maletaAlertas: maletaMetrics.alertas
        }}
      />

      {!dataLoading && currentTab !== 'maleta' && (
        <CityFilter
          selectedCity={selectedCity}
          onSelectCity={setSelectedCity}
          cities={availableCities}
          totalCount={currentTab === 'remessas' ? remessas.length : totalForCurrentTab}
        />
      )}

      <main style={{ minHeight: '300px', position: 'relative', zIndex: 10 }}>
        {currentTab === 'maleta' ? (
          <TechMaleta showToast={showToast} onInventoryChange={updateMaletaMetrics} />
        ) : currentTab === 'remessas' ? (
          <RemessasView
            remessas={remessas}
            loading={loadingRemessas}
            parceiros={parceiros}
            selectedCity={selectedCity}
            tecnicoNome={user?.nome || ''}
            usuarioId={user?.id || null}
            onCreateRemessa={createRemessa}
            onConfirmRemessaItem={confirmRemessaItem}
            onCancelRemessa={cancelRemessa}
            showToast={showToast}
          />
        ) : currentTab === 'clientes' ? (
          <ClientList
            parceiros={parceiros}
            loading={loadingParceiros}
            selectedCity={selectedCity}
            onOpenHistory={handleOpenHistory}
            onRequestReturnEquipment={handleOpenReturnModal}
            onRequestAssignEquipment={setAssignPartnerTarget}
          />
        ) : dataLoading ? (
          <div style={{ textAlign: 'center', padding: '50px 20px', color: '#94a3b8' }}>
            <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ color: '#00a2e8' }}></i>
            <p style={{ marginTop: '12px', fontWeight: 500 }}>Carregando Ordens de Serviço...</p>
          </div>
        ) : currentTab === 'concluido' ? (
          <ClosedOsList
            list={filteredList}
            selectedCity={selectedCity}
            onOpenHistory={handleOpenHistory}
            onReopenOs={handleReopenOs}
            onRequestReturnEquipment={handleOpenReturnModal}
          />
        ) : filteredList.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
            <i className="fa-solid fa-folder-open fa-3x" style={{ opacity: 0.5 }}></i>
            <p style={{ marginTop: '12px', fontWeight: 500 }}>
              {selectedCity
                ? `Nenhuma Ordem de Serviço na cidade de ${selectedCity} nesta aba.`
                : 'Nenhuma Ordem de Serviço nesta aba.'}
            </p>
          </div>
        ) : (
          <div className="os-cards-container">
            {filteredList.map(os => (
              <OsCard
                key={`${currentTab}-${os.id_os_chamados}`}
                os={os}
                currentTab={currentTab}
                onStartOs={handleStartOs}
                onOpenSignatureModal={setActiveOsForSignature}
                onOpenHistory={handleOpenHistory}
              />
            ))}
          </div>
        )}
      </main>

      {activeOsForSignature && (
        <SignatureModal
          os={activeOsForSignature}
          tecnicoNome={user?.nome || ''}
          onClose={() => setActiveOsForSignature(null)}
          onSubmit={handleCompleteOsSubmit}
          showToast={showToast}
        />
      )}

      {whatsappReceipt && (
        <WhatsappReceiptModal
          receipt={whatsappReceipt}
          onClose={() => setWhatsappReceipt(null)}
          showToast={showToast}
        />
      )}

      {historyModalData && (
        <EquipmentHistoryModal
          equipamentoId={historyModalData.equipamentoId}
          equipamentoLabel={historyModalData.equipamentoLabel}
          numeroSerie={historyModalData.numeroSerie}
          onClose={() => setHistoryModalData(null)}
        />
      )}

      {returnModalState && (
        <ReturnEquipmentModal
          initialEquipment={returnModalState.initialEquipment}
          onClose={() => setReturnModalState(null)}
          onConfirm={handleConfirmReturnEquipment}
          showToast={showToast}
        />
      )}

      {assignPartnerTarget && (
        <AssignEquipmentModal
          parceiro={assignPartnerTarget}
          tecnicoNome={user?.nome || ''}
          usuarioId={user?.id || null}
          onClose={() => setAssignPartnerTarget(null)}
          onConfirm={handleConfirmAssignEquipment}
          showToast={showToast}
        />
      )}
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <TechnicalApp />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
