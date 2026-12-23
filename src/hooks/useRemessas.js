import { useState, useCallback } from 'react';
import {
  apiFetchRemessas,
  apiCriarRemessa,
  apiEfetivarRemessaItem,
  apiCancelarRemessa
} from '../services/supabase/remessasService';

export function useRemessas({ showToast, onAfterMutation }) {
  const [remessas, setRemessas] = useState([]);
  const [loadingRemessas, setLoadingRemessas] = useState(false);

  const loadRemessas = useCallback(async (existingParceiros = null) => {
    try {
      setLoadingRemessas(true);
      const data = await apiFetchRemessas(existingParceiros);
      setRemessas(data);
    } catch (err) {
      console.warn('Erro ao carregar remessas/reservas:', err);
      if (showToast) {
        showToast(err.message || 'Não foi possível carregar Remessas/Reservas.', 'warning');
      }
    } finally {
      setLoadingRemessas(false);
    }
  }, [showToast]);

  const clearRemessas = useCallback(() => {
    setRemessas([]);
    setLoadingRemessas(false);
  }, []);

  const createRemessa = useCallback(async (payload) => {
    try {
      const res = await apiCriarRemessa(payload);
      if (showToast) {
        showToast(`Remessa/Reserva ${res.codigo} criada e máquina reservada!`, 'success');
      }
      if (onAfterMutation) await onAfterMutation();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao criar remessa/reserva.', 'error');
      return false;
    }
  }, [showToast, onAfterMutation]);

  const confirmRemessaItem = useCallback(async (payload) => {
    try {
      await apiEfetivarRemessaItem(payload);
      if (showToast) {
        showToast('Entrega efetivada! Impressora atualizada no cliente e no contrato.', 'success');
      }
      if (onAfterMutation) await onAfterMutation();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao efetivar remessa.', 'warning');
      if (onAfterMutation) await onAfterMutation();
      return false;
    }
  }, [showToast, onAfterMutation]);

  const cancelRemessa = useCallback(async (payload) => {
    try {
      const res = await apiCancelarRemessa(payload);
      if (showToast) {
        const msg =
          res.equipamentosLiberados > 0
            ? `Reserva cancelada e ${res.equipamentosLiberados} máquina(s) devolvida(s) ao estoque Disponível!`
            : 'Remessa cancelada com sucesso.';
        showToast(msg, 'success');
      }
      if (onAfterMutation) await onAfterMutation();
      return true;
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao cancelar remessa.', 'error');
      return false;
    }
  }, [showToast, onAfterMutation]);

  const activeRemessasCount = remessas.filter((r) => r.statusGroup === 'ativa').length;

  return {
    remessas,
    loadingRemessas,
    activeRemessasCount,
    loadRemessas,
    clearRemessas,
    createRemessa,
    confirmRemessaItem,
    cancelRemessa
  };
}
