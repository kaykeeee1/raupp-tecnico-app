import { supabase, ensureAuthSession } from './client';

const INACTIVE_CONTRACT_ITEM_STATUSES = ['retirado', 'inativo', 'cancelado', 'substituido', 'substituído', 'encerrado'];

const isActiveContractItem = (item) => {
  if (!item || item.data_retirada) return false;
  const st = String(item.status || '').trim().toLowerCase();
  return !st || !INACTIVE_CONTRACT_ITEM_STATUSES.includes(st);
};

async function fetchAllRows(buildQuery, pageSize = 1000, maxPages = 10) {
  const all = [];
  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery().range(from, to);
    if (error) {
      return { data: all, error };
    }
    const chunk = data || [];
    all.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return { data: all, error: null };
}

async function fetchPartnerEquipmentsAux() {
  try {
    const [eqRes, marcasRes, modelosRes, contratosRes, itensRes] = await Promise.all([
      fetchAllRows(() =>
        supabase
          .from('equipamentos')
          .select('id_equipamentos, patrimonio, numero_serie, status, localizacao_id, marca_id, modelo_id, detalhes_equipamento')
          .is('deleted_at', null)
          .order('id_equipamentos', { ascending: true })
      ),
      supabase.from('equipamentos_marcas').select('id_marca, nome_marca'),
      supabase.from('equipamentos_modelos').select('id_modelo, nome_modelo'),
      fetchAllRows(() =>
        supabase
          .from('contratos')
          .select('id_contratos, parceiros_id, status')
          .order('id_contratos', { ascending: true })
      ),
      fetchAllRows(() =>
        supabase
          .from('contratos_itens')
          .select('id_contratos_itens, contratos_id, equipamentos_id, parceiros_localizacao_id, status, departamento, endereco_ip, data_retirada')
          .order('id_contratos_itens', { ascending: true })
      )
    ]);

    return {
      equipamentos: eqRes.error ? [] : (eqRes.data || []),
      marcas: marcasRes.error ? [] : (marcasRes.data || []),
      modelos: modelosRes.error ? [] : (modelosRes.data || []),
      contratos: contratosRes.error ? [] : (contratosRes.data || []),
      contratoItens: itensRes.error ? [] : (itensRes.data || [])
    };
  } catch (err) {
    console.warn('Aviso ao carregar equipamentos dos clientes:', err);
    return { equipamentos: [], marcas: [], modelos: [], contratos: [], contratoItens: [] };
  }
}

function attachEquipmentsToParceiros(parceirosList, aux) {
  const marcasMap = {};
  (aux.marcas || []).forEach((m) => {
    if (m.id_marca) marcasMap[String(m.id_marca)] = m.nome_marca || '';
  });

  const modelosMap = {};
  (aux.modelos || []).forEach((m) => {
    if (m.id_modelo) modelosMap[String(m.id_modelo)] = m.nome_modelo || '';
  });

  const eqMap = {};
  (aux.equipamentos || []).forEach((eq) => {
    if (!eq.id_equipamentos) return;
    const marca = eq.marca_id ? marcasMap[String(eq.marca_id)] || '' : '';
    const modelo = eq.modelo_id ? modelosMap[String(eq.modelo_id)] || '' : '';
    const nome = [marca, modelo].filter(Boolean).join(' ').trim() || eq.detalhes_equipamento || 'Equipamento';
    eqMap[String(eq.id_equipamentos)] = {
      ...eq,
      marca,
      modelo,
      nome
    };
  });

  const locToParceiro = {};
  const locNameMap = {};
  parceirosList.forEach((p) => {
    const pId = p.id_parceiros ?? p.id;
    if (pId == null) return;
    (p.localizacoes || []).forEach((loc) => {
      const lId = loc.id_parceiros_localizacao ?? loc.id;
      if (lId != null) {
        locToParceiro[String(lId)] = String(pId);
        locNameMap[String(lId)] = loc.nome_site || '';
      }
    });
  });

  const contratoToParceiro = {};
  (aux.contratos || []).forEach((c) => {
    if (c.id_contratos != null && c.parceiros_id != null) {
      contratoToParceiro[String(c.id_contratos)] = String(c.parceiros_id);
    }
  });

  const parceiroEquipMap = {};
  const addEquipForParceiro = (parceiroKey, eqEntry) => {
    if (!parceiroKey || !eqEntry?.id_equipamentos) return;
    if (!parceiroEquipMap[parceiroKey]) parceiroEquipMap[parceiroKey] = new Map();
    const map = parceiroEquipMap[parceiroKey];
    const eqKey = String(eqEntry.id_equipamentos);
    if (!map.has(eqKey)) {
      map.set(eqKey, eqEntry);
    } else {
      const existing = map.get(eqKey);
      map.set(eqKey, {
        ...existing,
        departamento: existing.departamento || eqEntry.departamento || '',
        endereco_ip: existing.endereco_ip || eqEntry.endereco_ip || '',
        localizacaoNome: existing.localizacaoNome || eqEntry.localizacaoNome || '',
        contrato_item_id: existing.contrato_item_id || eqEntry.contrato_item_id || null,
        contratos_id: existing.contratos_id || eqEntry.contratos_id || null
      });
    }
  };

  // 1. Impressoras ativas vinculadas em contratos_itens
  (aux.contratoItens || []).forEach((item) => {
    if (!isActiveContractItem(item)) return;
    const eq = item.equipamentos_id != null ? eqMap[String(item.equipamentos_id)] : null;
    if (!eq) return;

    const pKey =
      (item.contratos_id != null ? contratoToParceiro[String(item.contratos_id)] : null) ||
      (item.parceiros_localizacao_id != null ? locToParceiro[String(item.parceiros_localizacao_id)] : null) ||
      (eq.localizacao_id != null ? locToParceiro[String(eq.localizacao_id)] : null);

    if (!pKey) return;

    const locId = item.parceiros_localizacao_id ?? eq.localizacao_id ?? null;
    addEquipForParceiro(pKey, {
      id_equipamentos: eq.id_equipamentos,
      nome: eq.nome,
      patrimonio: eq.patrimonio || '',
      numero_serie: eq.numero_serie || '',
      status: eq.status || 'Locado',
      departamento: item.departamento || '',
      endereco_ip: item.endereco_ip || '',
      localizacaoNome: locId != null ? locNameMap[String(locId)] || '' : '',
      contrato_item_id: item.id_contratos_itens || null,
      contratos_id: item.contratos_id || null
    });
  });

  // 2. Impressoras vinculadas diretamente via equipamentos.localizacao_id (inclusive se em manutenção no local)
  Object.values(eqMap).forEach((eq) => {
    if (eq.localizacao_id == null) return;
    const st = String(eq.status || '').trim().toLowerCase();
    if (st === 'disponível' || st === 'disponivel') {
      return;
    }
    const pKey = locToParceiro[String(eq.localizacao_id)];
    if (!pKey) return;

    addEquipForParceiro(pKey, {
      id_equipamentos: eq.id_equipamentos,
      nome: eq.nome,
      patrimonio: eq.patrimonio || '',
      numero_serie: eq.numero_serie || '',
      status: eq.status || 'Locado',
      departamento: '',
      endereco_ip: '',
      localizacaoNome: locNameMap[String(eq.localizacao_id)] || '',
      contrato_item_id: null,
      contratos_id: null
    });
  });

  return parceirosList.map((p) => {
    const pId = p.id_parceiros ?? p.id;
    const eqMapForPartner = pId != null ? parceiroEquipMap[String(pId)] : null;
    const equipamentos = eqMapForPartner
      ? Array.from(eqMapForPartner.values()).sort((a, b) => a.nome.localeCompare(b.nome))
      : [];
    return {
      ...p,
      equipamentos
    };
  });
}

export const apiFetchParceiros = async () => {
  await ensureAuthSession();

  let baseParceiros = null;

  // 1. Join primário com a tabela parceiros_localizacao
  const { data, error } = await supabase
    .from('parceiros')
    .select('*, localizacoes:parceiros_localizacao(*)')
    .order('nome_principal', { ascending: true });

  if (!error && Array.isArray(data)) {
    baseParceiros = data;
  }

  // 2. Join secundário sem alias
  if (!baseParceiros) {
    const { data: dataAlt, error: errAlt } = await supabase
      .from('parceiros')
      .select('*, parceiros_localizacao(*)')
      .order('nome_principal', { ascending: true });

    if (!errAlt && Array.isArray(dataAlt)) {
      baseParceiros = dataAlt.map((p) => ({
        ...p,
        localizacoes: p.localizacoes || p.parceiros_localizacao || []
      }));
    }
  }

  // 3. Fallback manual em memória seguro por ID do parceiro
  if (!baseParceiros) {
    const [parcRes, locRes] = await Promise.all([
      supabase.from('parceiros').select('*').order('nome_principal', { ascending: true }),
      supabase.from('parceiros_localizacao').select('*')
    ]);

    if (parcRes.error) {
      throw new Error(parcRes.error.message || 'Erro ao carregar parceiros no Supabase.');
    }

    const parceirosList = parcRes.data || [];
    const locsGrouped = {};
    (locRes.data || []).forEach((l) => {
      const pId = l.parceiros_id ?? l.id_parceiros ?? l.parceiro_id;
      if (pId !== undefined && pId !== null) {
        const key = String(pId);
        if (!locsGrouped[key]) locsGrouped[key] = [];
        locsGrouped[key].push(l);
      }
    });

    baseParceiros = parceirosList.map((p) => {
      const pId = p.id_parceiros ?? p.id;
      return {
        ...p,
        localizacoes: p.localizacoes || locsGrouped[String(pId)] || []
      };
    });
  }

  const aux = await fetchPartnerEquipmentsAux();
  return attachEquipmentsToParceiros(baseParceiros, aux);
};
