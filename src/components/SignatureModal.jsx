import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { getEstoqueVolante } from '../services/supabase/produtosService';
import { extractPrinterInfo } from '../domain/equipamentos/brandDetector';
import { classifySupplyForOs, groupSuppliesByModel } from '../domain/produtos/supplyOrganizer';
import {
  createInitialChecklistData,
  getChecklistStats,
  formatChecklistForLaudo
} from '../domain/chamados/checklistTemplate';
import { OsChecklistSection } from './OsChecklistSection';
import { EquipmentSwapSection } from './EquipmentSwapSection';
import { apiFetchEquipamentosDisponiveis } from '../services/supabase/equipamentosService';
import { apiFetchWhatsappTemplate } from '../services/supabase/whatsappService';
import {
  DEFAULT_OS_STATUS_TEMPLATE,
  resolveOsWhatsappTarget,
  renderOsStatusMessage,
  sanitizePhoneDigits
} from '../domain/whatsapp/osSummaryBuilder';

export function SignatureModal({ os, tecnicoNome = '', onClose, onSubmit, showToast }) {
  const canvasRef = useRef(null);
  const hasSignatureRef = useRef(false);
  const [laudo, setLaudo] = useState('');
  const [contadorPb, setContadorPb] = useState('');
  const [contadorCor, setContadorCor] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [loading, setLoading] = useState(false);

  // Estados para Peças da Maleta
  const [estoqueVolante, setEstoqueVolante] = useState([]);
  const [selectedPecaId, setSelectedPecaId] = useState('');
  const [qtdPecaUsada, setQtdPecaUsada] = useState('1');
  const [pecasUtilizadas, setPecasUtilizadas] = useState([]);
  const [showAllModels, setShowAllModels] = useState(false);

  // Estado do Checklist Técnico (7 categorias, 20 itens + observações)
  const [checklistData, setChecklistData] = useState(() => createInitialChecklistData());
  const [expandedCategories, setExpandedCategories] = useState({ 0: true });

  // Estado do Comprovante Automático no WhatsApp (marcado por padrão)
  const initialWhatsappTarget = useMemo(() => resolveOsWhatsappTarget(os), [os]);
  const [enviarWhatsapp, setEnviarWhatsapp] = useState(true);
  const [whatsappPhone, setWhatsappPhone] = useState(() => initialWhatsappTarget.rawPhone);
  const [whatsappTemplateContent, setWhatsappTemplateContent] = useState(DEFAULT_OS_STATUS_TEMPLATE);
  const [showWhatsappPreview, setShowWhatsappPreview] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadTemplate() {
      const tpl = await apiFetchWhatsappTemplate('os_status');
      if (active && tpl?.conteudo) {
        setWhatsappTemplateContent(tpl.conteudo);
      }
    }
    loadTemplate();
    return () => {
      active = false;
    };
  }, []);

  // Estado de Troca de Equipamento
  const [houveTrocaEquipamento, setHouveTrocaEquipamento] = useState(false);
  const [availableEquipments, setAvailableEquipments] = useState([]);
  const [loadingEquipments, setLoadingEquipments] = useState(false);
  const [equipmentsLoaded, setEquipmentsLoaded] = useState(false);
  const [swapData, setSwapData] = useState({
    novoEquipamentoId: '',
    destinoAntigo: 'Em Manutenção',
    tipoTroca: 'definitiva',
    contadorRetirada: '',
    contadorInstalacao: '',
    enderecoIp: '',
    setor: ''
  });

  const handleToggleTroca = async (nextEnabled) => {
    setHouveTrocaEquipamento(nextEnabled);
    if (!nextEnabled || equipmentsLoaded || loadingEquipments) return;

    try {
      setLoadingEquipments(true);
      const list = await apiFetchEquipamentosDisponiveis();
      setAvailableEquipments(list);
      setEquipmentsLoaded(true);
    } catch (err) {
      console.warn('Erro ao carregar equipamentos disponíveis:', err);
      if (showToast) {
        showToast(err.message || 'Não foi possível carregar equipamentos disponíveis.', 'warning');
      }
    } finally {
      setLoadingEquipments(false);
    }
  };

  const selectedSwapEquip = useMemo(
    () => availableEquipments.find((eq) => String(eq.id) === String(swapData.novoEquipamentoId)) || null,
    [availableEquipments, swapData.novoEquipamentoId]
  );

  const swapSummaryForPreview = useMemo(() => {
    if (!houveTrocaEquipamento || !selectedSwapEquip) return null;
    return {
      equipamentoNovoNome: selectedSwapEquip.fullLabel,
      destinoAntigo: swapData.destinoAntigo,
      tipoTroca: swapData.tipoTroca,
      contadorRetirada: swapData.contadorRetirada !== '' ? swapData.contadorRetirada : contadorPb,
      contadorInstalacao: swapData.contadorInstalacao,
      enderecoIp: swapData.enderecoIp.trim(),
      setor: swapData.setor.trim()
    };
  }, [houveTrocaEquipamento, selectedSwapEquip, swapData, contadorPb]);

  const whatsappPreviewMessage = useMemo(() => {
    if (!showWhatsappPreview) return '';
    return renderOsStatusMessage({
      templateContent: whatsappTemplateContent,
      os,
      laudoPrincipal: laudo.trim() || '(Laudo técnico será inserido aqui)',
      pecasUtilizadas,
      contadorPb: contadorPb !== '' ? contadorPb : undefined,
      contadorCor: contadorCor !== '' ? contadorCor : undefined,
      checklistData,
      trocaEquipamento: swapSummaryForPreview,
      hasSignature: true,
      tecnicoNome
    });
  }, [
    showWhatsappPreview,
    whatsappTemplateContent,
    os,
    laudo,
    pecasUtilizadas,
    contadorPb,
    contadorCor,
    checklistData,
    swapSummaryForPreview,
    tecnicoNome
  ]);

  const handleToggleCategory = (catIdx) => {
    setExpandedCategories(prev => ({ ...prev, [catIdx]: !prev[catIdx] }));
  };

  const handleSetItemStatus = (catIdx, itemIdx, nextStatus) => {
    setChecklistData(prev => ({
      ...prev,
      checklist: prev.checklist.map((cat, cIdx) =>
        cIdx !== catIdx
          ? cat
          : {
              ...cat,
              itens: cat.itens.map((item, iIdx) =>
                iIdx !== itemIdx ? item : { ...item, status: nextStatus }
              )
            }
      )
    }));
  };

  const handleMarkCategoryOk = (catIdx) => {
    setChecklistData(prev => ({
      ...prev,
      checklist: prev.checklist.map((cat, cIdx) =>
        cIdx !== catIdx
          ? cat
          : {
              ...cat,
              itens: cat.itens.map(item => ({ ...item, status: 'ok' }))
            }
      )
    }));
  };

  const handleChangeChecklistObs = (value) => {
    setChecklistData(prev => ({ ...prev, observacoes: value }));
  };

  const printerInfo = useMemo(
    () => extractPrinterInfo(os?.equipamento || {}, os || {}),
    [os]
  );

  useEffect(() => {
    let active = true;
    async function loadItems() {
      try {
        const items = await getEstoqueVolante();
        if (active) {
          setEstoqueVolante(items.filter(i => i.quantidade > 0));
        }
      } catch (err) {
        console.warn('Erro ao carregar peças da maleta:', err);
      }
    }
    loadItems();
    return () => {
      active = false;
    };
  }, []);

  const { compatibleItems, sameBrandGroups, otherGroups } = useMemo(() => {
    const exact = [];
    const sameBrand = [];
    const others = [];

    estoqueVolante.forEach(item => {
      const tier = classifySupplyForOs(item, os);
      if (tier === 'exact') exact.push(item);
      else if (tier === 'brand') sameBrand.push(item);
      else others.push(item);
    });

    exact.sort((a, b) => a.nome.localeCompare(b.nome));

    return {
      compatibleItems: exact,
      sameBrandGroups: groupSuppliesByModel(sameBrand),
      otherGroups: groupSuppliesByModel(others)
    };
  }, [estoqueVolante, os]);

  const hasExactMatches = compatibleItems.length > 0;
  const showingOnlyCompatible = hasExactMatches && !showAllModels;

  const handleAddPecaOS = () => {
    if (!selectedPecaId) {
      showToast('Selecione uma peça da maleta.', 'warning');
      return;
    }

    const pecaObj = estoqueVolante.find(p => String(p.id) === String(selectedPecaId));
    if (!pecaObj) return;

    const qtd = parseInt(qtdPecaUsada, 10);
    if (isNaN(qtd) || qtd < 1) {
      showToast('Informe uma quantidade válida (mínimo 1).', 'warning');
      return;
    }

    const existente = pecasUtilizadas.find(p => String(p.id) === String(pecaObj.id));
    const qtdAcumulada = (existente ? existente.qtdUtilizada : 0) + qtd;

    if (qtdAcumulada > pecaObj.quantidade) {
      showToast(`Você possui apenas ${pecaObj.quantidade} unidades de ${pecaObj.nome} na maleta.`, 'warning');
      return;
    }

    if (existente) {
      setPecasUtilizadas(prev =>
        prev.map(p =>
          String(p.id) === String(pecaObj.id)
            ? { ...p, qtdUtilizada: p.qtdUtilizada + qtd }
            : p
        )
      );
    } else {
      setPecasUtilizadas(prev => [
        ...prev,
        {
          id: pecaObj.id,
          nome: pecaObj.nome,
          codigo: pecaObj.codigo,
          qtdUtilizada: qtd
        }
      ]);
    }

    setSelectedPecaId('');
    setQtdPecaUsada('1');
    showToast(`Peça "${pecaObj.nome}" adicionada à Ordem de Serviço!`, 'info');
  };

  const handleRemovePecaOS = (id) => {
    setPecasUtilizadas(prev => prev.filter(p => String(p.id) !== String(id)));
  };

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const targetWidth = Math.max(1, Math.round(rect.width));

    if (canvas.width === targetWidth && canvas.height === 160) {
      return;
    }

    let tempImgData = null;
    if (canvas.width > 0 && canvas.height > 0 && hasSignatureRef.current) {
      try {
        tempImgData = canvas.toDataURL('image/png');
      } catch {
        tempImgData = null;
      }
    }

    canvas.width = targetWidth;
    canvas.height = 160;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tempImgData) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0);
      };
      img.src = tempImgData;
    }
  }, []);

  useEffect(() => {
    resizeCanvas();

    const handleResize = () => {
      resizeCanvas();
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [resizeCanvas]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    const clientX = e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches && e.touches.length > 0 ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const handleStart = (e) => {
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsDrawing(true);
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(pos.x + 0.01, pos.y + 0.01);
    ctx.stroke();
    if (!hasSignatureRef.current) {
      hasSignatureRef.current = true;
      setHasSignature(true);
    }
  };

  const handleMove = (e) => {
    if (!isDrawing) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!hasSignatureRef.current) {
      hasSignatureRef.current = true;
      setHasSignature(true);
    }
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleEnd = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    hasSignatureRef.current = false;
    setHasSignature(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const checklistStats = getChecklistStats(checklistData.checklist);
    if (checklistStats.pendentes > 0) {
      const firstPendingIdx = checklistData.checklist.findIndex(cat =>
        cat.itens.some(item => item.status === 'pendente')
      );
      if (firstPendingIdx !== -1) {
        setExpandedCategories(prev => ({ ...prev, [firstPendingIdx]: true }));
        const catName = checklistData.checklist[firstPendingIdx].categoria;
        showToast(
          `Faltam ${checklistStats.pendentes} item(ns) no checklist (ex.: ${catName}).`,
          'warning'
        );
      } else {
        showToast('Preencha todos os itens do checklist técnico antes de concluir.', 'warning');
      }
      return;
    }

    if (!laudo.trim()) {
      showToast('Por favor, descreva o laudo técnico do atendimento.', 'warning');
      return;
    }
    if (!hasSignature) {
      showToast('Por favor, solicite a assinatura do cliente no celular.', 'warning');
      return;
    }

    if (enviarWhatsapp && sanitizePhoneDigits(whatsappPhone).length < 8) {
      showToast('Informe um WhatsApp válido do cliente ou desmarque o envio do resumo.', 'warning');
      return;
    }

    if (houveTrocaEquipamento && !selectedSwapEquip) {
      showToast('Selecione a impressora substituta disponível ou desmarque a opção de troca.', 'warning');
      return;
    }

    const canvas = canvasRef.current;
    const signatureBase64 = canvas.toDataURL('image/png');

    try {
      setLoading(true);

      const rawPb = contadorPb !== '' ? parseInt(contadorPb, 10) : undefined;
      const rawCor = contadorCor !== '' ? parseInt(contadorCor, 10) : undefined;
      if ((rawPb !== undefined && (isNaN(rawPb) || rawPb < 0)) || (rawCor !== undefined && (isNaN(rawCor) || rawCor < 0))) {
        showToast('Os contadores devem ser números inteiros maiores ou iguais a zero.', 'warning');
        setLoading(false);
        return;
      }

      const rawContRet = swapData.contadorRetirada !== '' ? parseInt(swapData.contadorRetirada, 10) : rawPb;
      const rawContInst = swapData.contadorInstalacao !== '' ? parseInt(swapData.contadorInstalacao, 10) : undefined;
      if (
        houveTrocaEquipamento &&
        ((rawContRet !== undefined && (isNaN(rawContRet) || rawContRet < 0)) ||
          (rawContInst !== undefined && (isNaN(rawContInst) || rawContInst < 0)))
      ) {
        showToast('Os contadores da troca de equipamento devem ser números maiores ou iguais a zero.', 'warning');
        setLoading(false);
        return;
      }

      const trocaPayload =
        houveTrocaEquipamento && selectedSwapEquip
          ? {
              enabled: true,
              equipamentoNovo: selectedSwapEquip,
              equipamentoNovoNome: selectedSwapEquip.fullLabel,
              destinoAntigo: swapData.destinoAntigo,
              tipoTroca: swapData.tipoTroca,
              contadorRetirada: rawContRet ?? 0,
              contadorInstalacao: rawContInst ?? 0,
              enderecoIp: swapData.enderecoIp.trim(),
              setor: swapData.setor.trim()
            }
          : null;

      const checklistPayload = {
        checklist: checklistData.checklist,
        observacoes: (checklistData.observacoes || '').trim(),
        ...(tecnicoNome ? { tecnico_finalizacao_nome: tecnicoNome } : {}),
        ...(trocaPayload
          ? {
              troca_equipamento: {
                equipamento_novo_id: trocaPayload.equipamentoNovo.id,
                equipamento_novo_nome: trocaPayload.equipamentoNovoNome,
                destino_antigo: trocaPayload.destinoAntigo,
                tipo_troca: trocaPayload.tipoTroca,
                contador_retirada: trocaPayload.contadorRetirada,
                contador_instalacao: trocaPayload.contadorInstalacao,
                endereco_ip: trocaPayload.enderecoIp || null,
                setor: trocaPayload.setor || null
              }
            }
          : {})
      };

      const checklistSummaryText = formatChecklistForLaudo(checklistPayload);

      let resumoPecasText = '';
      if (pecasUtilizadas.length > 0) {
        resumoPecasText = '\n--- PEÇAS UTILIZADAS (ESTOQUE VOLANTE) ---\n' +
          pecasUtilizadas.map(p => `- ${p.qtdUtilizada}x ${p.nome} [${p.codigo}]`).join('\n');
      }

      let resumoTrocaText = '';
      if (trocaPayload) {
        const tipoLabel = trocaPayload.tipoTroca === 'provisoria' ? 'Provisória (Backup)' : 'Definitiva';
        const linhasTroca = [
          `Tipo: ${tipoLabel}`,
          `Retirado: ${printerInfo.fullPrinterName || 'Equipamento da OS'}${printerInfo.numSerie ? ` (Série ${printerInfo.numSerie})` : ''} -> ${trocaPayload.destinoAntigo} (Cont.: ${trocaPayload.contadorRetirada})`,
          `Instalado: ${trocaPayload.equipamentoNovoNome} (Cont. inicial: ${trocaPayload.contadorInstalacao})`
        ];
        if (trocaPayload.setor) linhasTroca.push(`Setor: ${trocaPayload.setor}`);
        if (trocaPayload.enderecoIp) linhasTroca.push(`IP: ${trocaPayload.enderecoIp}`);
        resumoTrocaText = `\n--- TROCA DE EQUIPAMENTO ---\n${linhasTroca.join('\n')}`;
      }

      const pbVal = rawPb;
      const corVal = rawCor;
      const contadoresParts = [];
      if (pbVal !== undefined) contadoresParts.push(`P&B: ${pbVal}`);
      if (corVal !== undefined) contadoresParts.push(`Color: ${corVal}`);
      const resumoContadoresText = contadoresParts.length > 0
        ? `\n--- CONTADORES ---\n${contadoresParts.join(' | ')}`
        : '';

      const laudoSanitizado = laudo.trim()
        .replace(/---ASSINATURA---/g, '[ASSINATURA]')
        .replace(/\[Assinatura Digital\]:/g, '[Assinatura Digital]')
        .replace(/---\s*(PEÇAS UTILIZADAS(?:\s*\([^)]*\))?|CONTADORES|CHECKLIST TÉCNICO|TROCA DE EQUIPAMENTO)\s*---/gi, '[$1]');

      const laudoCompleto = `${laudoSanitizado}${resumoTrocaText}${resumoPecasText}${resumoContadoresText}\n${checklistSummaryText}\n---ASSINATURA---\n${signatureBase64}`;

      await onSubmit(
        {
          status_chamado: 'concluido',
          laudo_tecnico: laudoCompleto,
          checklist_atendimento: checklistPayload,
          contador_pb_atendimento: pbVal,
          contador_cor_atendimento: corVal
        },
        pecasUtilizadas,
        {
          enabled: enviarWhatsapp,
          telefone: whatsappPhone.trim(),
          laudoPrincipal: laudoSanitizado,
          contadorPb: pbVal,
          contadorCor: corVal,
          checklistData: checklistPayload,
          trocaEquipamento: trocaPayload,
          hasSignature: true,
          cachedTemplateContent: whatsappTemplateContent
        },
        trocaPayload
      );
    } catch (err) {
      showToast(err.message || 'Erro ao finalizar chamado.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: '540px' }}>
        <div className="modal-title-row">
          <h3 className="modal-title">
            <i className="fa-solid fa-signature" style={{ color: '#60a5fa', marginRight: '8px' }}></i>
            Finalizar Ordem de Serviço {os?.numero_os ? `#${os.numero_os}` : ''}
          </h3>
          <button type="button" className="modal-close-icon" onClick={onClose} disabled={loading}>&times;</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <OsChecklistSection
            checklistData={checklistData}
            expandedCategories={expandedCategories}
            onToggleCategory={handleToggleCategory}
            onSetItemStatus={handleSetItemStatus}
            onMarkCategoryOk={handleMarkCategoryOk}
            onChangeObservacoes={handleChangeChecklistObs}
          />

          <div className="form-group-field">
            <label className="form-label-styled">Laudo Técnico / Solução Aplicada *</label>
            <textarea
              className="input-styled"
              rows="3"
              placeholder="Descreva testes executados, causa do defeito e solução..."
              value={laudo}
              onChange={(e) => setLaudo(e.target.value)}
              required
            ></textarea>
          </div>

          {/* Seção de Peças & Suprimentos Separados por Modelo da Impressora */}
          <div className="form-group-field" style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <label className="form-label-styled" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <i className="fa-solid fa-briefcase" style={{ color: '#00a2e8' }}></i>
                Suprimentos / Peças Utilizadas
              </label>

              {hasExactMatches && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAllModels(prev => !prev);
                    setSelectedPecaId('');
                  }}
                  style={{
                    background: showingOnlyCompatible ? 'rgba(16, 185, 129, 0.16)' : 'rgba(56, 189, 248, 0.14)',
                    border: `1px solid ${showingOnlyCompatible ? 'rgba(16, 185, 129, 0.4)' : 'rgba(56, 189, 248, 0.35)'}`,
                    color: showingOnlyCompatible ? '#34d399' : '#38bdf8',
                    padding: '3px 9px',
                    borderRadius: '10px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {showingOnlyCompatible
                    ? `Somente ${printerInfo.fullPrinterName} (${compatibleItems.length}) • Ver todos`
                    : `Filtrar p/ ${printerInfo.fullPrinterName} (${compatibleItems.length})`}
                </button>
              )}
            </div>

            {printerInfo.fullPrinterName && (
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-print" style={{ color: '#38bdf8' }}></i>
                <span>Equipamento da OS: <strong style={{ color: '#e2e8f0' }}>{printerInfo.fullPrinterName}</strong></span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <select
                className="input-styled"
                style={{ flex: '3 1 180px', fontSize: '0.8rem' }}
                value={selectedPecaId}
                onChange={(e) => setSelectedPecaId(e.target.value)}
              >
                <option value="">
                  {showingOnlyCompatible
                    ? `-- Selecionar suprimento compatível (${compatibleItems.length}) --`
                    : '-- Selecionar suprimento por modelo --'}
                </option>

                {compatibleItems.length > 0 && (
                  <optgroup label={`★ Compatíveis com ${printerInfo.fullPrinterName}`}>
                    {compatibleItems.map(p => (
                      <option key={p.id} value={String(p.id)}>
                        {p.nome} [{p.codigo}] (Disp: {p.quantidade} {p.unidade})
                      </option>
                    ))}
                  </optgroup>
                )}

                {!showingOnlyCompatible && sameBrandGroups.map(group => (
                  <optgroup key={group.key} label={`${group.label} (mesma marca)`}>
                    {group.items.map(p => (
                      <option key={p.id} value={String(p.id)}>
                        {p.nome} [{p.codigo}] (Disp: {p.quantidade} {p.unidade})
                      </option>
                    ))}
                  </optgroup>
                ))}

                {!showingOnlyCompatible && otherGroups.map(group => (
                  <optgroup key={group.key} label={group.label}>
                    {group.items.map(p => (
                      <option key={p.id} value={String(p.id)}>
                        {p.nome} [{p.codigo}] (Disp: {p.quantidade} {p.unidade})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              <div style={{ display: 'flex', gap: '6px', flex: '1 1 100px' }}>
                <input
                  type="number"
                  className="input-styled"
                  style={{ flex: 1, textAlign: 'center', fontSize: '0.8rem' }}
                  value={qtdPecaUsada}
                  onChange={(e) => setQtdPecaUsada(e.target.value)}
                  min="1"
                />

                <button
                  type="button"
                  className="btn-mobile"
                  onClick={handleAddPecaOS}
                  style={{ background: '#00a2e8', color: '#fff', padding: '0 14px' }}
                  title="Adicionar à OS"
                >
                  <i className="fa-solid fa-plus"></i>
                </button>
              </div>
            </div>

            {/* Lista de Peças Selecionadas */}
            {pecasUtilizadas.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
                {pecasUtilizadas.map(p => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'rgba(0, 162, 232, 0.12)',
                      border: '1px solid rgba(0, 162, 232, 0.25)',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      fontSize: '0.78rem'
                    }}
                  >
                    <span style={{ color: '#f8fafc', fontWeight: '600' }}>
                      {p.qtdUtilizada}x {p.nome} <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>[{p.codigo}]</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePecaOS(p.id)}
                      style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                    >
                      <i className="fa-solid fa-trash-can"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <EquipmentSwapSection
            enabled={houveTrocaEquipamento}
            onToggleEnabled={handleToggleTroca}
            printerInfo={printerInfo}
            availableEquipments={availableEquipments}
            loadingEquipments={loadingEquipments}
            swapData={swapData}
            onChangeSwapData={setSwapData}
            disabled={loading}
          />

          <div className="form-row-responsive">
            <div className="form-group-field">
              <label className="form-label-styled">Contador P&B Atual</label>
              <input
                type="number"
                className="input-styled"
                placeholder="Ex: 15420"
                value={contadorPb}
                onChange={(e) => setContadorPb(e.target.value)}
                min="0"
              />
            </div>
            <div className="form-group-field">
              <label className="form-label-styled">Contador Color Atual</label>
              <input
                type="number"
                className="input-styled"
                placeholder="Ex: 3200"
                value={contadorCor}
                onChange={(e) => setContadorCor(e.target.value)}
                min="0"
              />
            </div>
          </div>

          <div className="form-group-field">
            <label className="form-label-styled">
              <i className="fa-solid fa-pen-nib" style={{ marginRight: '6px' }}></i>
              Assinatura do Cliente no Celular *
            </label>
            <div className="signature-box">
              <canvas
                ref={canvasRef}
                className="signature-canvas-element"
                onTouchStart={handleStart}
                onTouchMove={handleMove}
                onTouchEnd={handleEnd}
                onMouseDown={handleStart}
                onMouseMove={handleMove}
                onMouseUp={handleEnd}
                onMouseLeave={handleEnd}
              ></canvas>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
              <button
                type="button"
                className="btn-mobile"
                onClick={clearCanvas}
                style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', border: '1px solid rgba(248, 113, 113, 0.3)', padding: '4px 12px' }}
              >
                <i className="fa-solid fa-eraser"></i> Limpar Assinatura
              </button>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', alignSelf: 'center' }}>Desenhe com o dedo acima</span>
            </div>
          </div>

          {/* Comprovante Automático no WhatsApp */}
          <div
            className="form-group-field"
            style={{
              background: enviarWhatsapp ? 'rgba(34, 197, 94, 0.08)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${enviarWhatsapp ? 'rgba(34, 197, 94, 0.32)' : 'rgba(255, 255, 255, 0.08)'}`,
              borderRadius: '12px',
              padding: '12px',
              marginTop: '14px',
              transition: 'all 0.2s ease'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                cursor: 'pointer',
                userSelect: 'none'
              }}
            >
              <input
                type="checkbox"
                checked={enviarWhatsapp}
                onChange={(e) => setEnviarWhatsapp(e.target.checked)}
                style={{
                  width: '18px',
                  height: '18px',
                  marginTop: '2px',
                  accentColor: '#22c55e',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', fontWeight: 700, color: '#f8fafc' }}>
                  <i className="fa-brands fa-whatsapp" style={{ color: '#25d366', fontSize: '1rem' }}></i>
                  Enviar resumo da OS no WhatsApp do cliente
                </div>
                <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: '3px', lineHeight: 1.35 }}>
                  Usa o template oficial <strong style={{ color: '#cbd5e1' }}>os_status</strong> (Concluído) com laudo, peças, contadores e confirmação da assinatura.
                </div>
              </div>
            </label>

            {enviarWhatsapp && (
              <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed rgba(34, 197, 94, 0.25)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 180px' }}>
                    <label className="form-label-styled" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                      WhatsApp do Destinatário {initialWhatsappTarget.contatoNome ? `(${initialWhatsappTarget.contatoNome})` : ''}
                    </label>
                    <input
                      type="tel"
                      className="input-styled"
                      style={{ fontSize: '0.82rem', padding: '8px 10px' }}
                      placeholder="Ex: (13) 99728-8661"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWhatsappPreview(prev => !prev)}
                    style={{
                      alignSelf: 'flex-end',
                      background: 'rgba(34, 197, 94, 0.14)',
                      border: '1px solid rgba(34, 197, 94, 0.35)',
                      color: '#4ade80',
                      padding: '8px 11px',
                      borderRadius: '10px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <i className={`fa-solid ${showWhatsappPreview ? 'fa-eye-slash' : 'fa-eye'}`} style={{ marginRight: '5px' }}></i>
                    {showWhatsappPreview ? 'Ocultar prévia' : 'Ver prévia'}
                  </button>
                </div>

                {sanitizePhoneDigits(whatsappPhone).length < 8 && (
                  <div style={{ fontSize: '0.73rem', color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-triangle-exclamation"></i>
                    Nenhum telefone válido encontrado no cadastro. Informe o WhatsApp acima ou desmarque a opção.
                  </div>
                )}

                {showWhatsappPreview && (
                  <div
                    style={{
                      background: 'rgba(7, 11, 18, 0.72)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      fontSize: '0.76rem',
                      color: '#e2e8f0',
                      whiteSpace: 'pre-wrap',
                      lineHeight: 1.45,
                      maxHeight: '170px',
                      overflowY: 'auto'
                    }}
                  >
                    {whatsappPreviewMessage}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
            <button
              type="button"
              className="btn-mobile"
              onClick={onClose}
              disabled={loading}
              style={{ flex: 1, background: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-mobile btn-complete"
              disabled={loading}
              style={{ flex: 2 }}
            >
              {loading ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Concluindo...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check"></i> Concluir OS
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
