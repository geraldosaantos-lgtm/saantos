import React, { useState, useEffect } from 'react';
import {
  ActiveTab,
  CompanyProfile,
  Client,
  ServiceItem,
  ServiceLaunch,
  GoalsConfig,
  AccountPlanItem,
  FinancialEntry,
  FinancialCustomField,
  BankAccount,
} from './types';
import {
  loadStoredData,
  saveStoredData,
  AppState,
  normalizePlate,
  formatPlate,
  findPlateOwner,
  normalizeClientName,
  deduplicateClients,
  defaultAccountsPlan,
  defaultFinancialCustomFields,
  defaultBankAccounts,
} from './utils/storage';
import { generateLaunchEmailContent, openEmailClient } from './utils/emailService';
import { getSupabaseConfig, getSupabaseClient } from './lib/supabase';
import {
  fetchStateFromSupabase,
  syncCompanyToSupabase,
  syncServiceToSupabase,
  deleteServiceFromSupabase,
  syncClientToSupabase,
  deleteClientFromSupabase,
  syncLaunchToSupabase,
  deleteLaunchFromSupabase,
  clearAllLaunchesFromSupabase,
  syncGoalsToSupabase,
  syncAccountPlanToSupabase,
  deleteAccountPlanFromSupabase,
  syncFinancialEntryToSupabase,
  deleteFinancialEntryFromSupabase,
  syncFinancialCustomFieldToSupabase,
  deleteFinancialCustomFieldFromSupabase,
  syncBankAccountToSupabase,
  deleteBankAccountFromSupabase,
  uploadAllLocalDataToSupabase,
} from './services/supabaseService';
import { DashboardHome } from './components/DashboardHome';
import { LancamentosView } from './components/LancamentosView';
import { LancamentoModal, LaunchEmailOption } from './components/LancamentoModal';
import { ClientesView } from './components/ClientesView';
import { ServicosView } from './components/ServicosView';
import { MetasView } from './components/MetasView';
import { RelatoriosView } from './components/RelatoriosView';
import { FinanceiroView } from './components/FinanceiroView';
import { CompanyModal } from './components/CompanyModal';
import { InfraModal } from './components/InfraModal';
import { EmailModal } from './components/EmailModal';
import {
  Car,
  Users,
  Wrench,
  Target,
  FileText,
  Building2,
  Plus,
  Home,
  LayoutDashboard,
  BarChart3,
  Menu,
  X,
  AlertCircle,
  MoreHorizontal,
  RefreshCw,
  Check,
  Wallet,
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');
  const [data, setData] = useState(() => loadStoredData());
  const [isFirstAccess, setIsFirstAccess] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isLancamentoModalOpen, setIsLancamentoModalOpen] = useState(false);
  const [isInfraModalOpen, setIsInfraModalOpen] = useState(false);
  const [editingLaunch, setEditingLaunch] = useState<ServiceLaunch | null>(null);
  const [emailModalData, setEmailModalData] = useState<{
    isOpen: boolean;
    launch: ServiceLaunch | null;
    email: string;
  } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSupabaseOnline, setIsSupabaseOnline] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);
  const [infraInitialTab, setInfraInitialTab] = useState<'supabase' | 'migrations' | 'sql' | 'vercel' | 'github'>('supabase');
  const [financeiroInitialSubTab, setFinanceiroInitialSubTab] = useState<'movimentacoes' | 'extrato' | 'bancos' | 'plano'>('movimentacoes');

  // Inicialização e Sincronização em Tempo Real (Celular + Computador)
  useEffect(() => {
    const cfg = getSupabaseConfig();
    const hasConfig = !!cfg.url && !!cfg.anonKey;
    setIsSupabaseOnline(hasConfig);

    if (!hasConfig) return;

    // 1. Carrega dados do Supabase e sincroniza bidirecionalmente com o cache local
    const runInitialSync = async () => {
      try {
        const demoIds = ['lnc-1', 'lnc-2', 'lnc-3'];
        // Garante a remoção ativa de quaisquer lançamentos de demonstração antigos no Supabase
        for (const dId of demoIds) {
          await deleteLaunchFromSupabase(dId);
        }
        const supabase = getSupabaseClient();
        if (supabase) {
          await supabase.from('service_launches').delete().in('numero_os', ['OS-00101', 'OS-00102', 'OS-00103']);
        }

        const remoteData = await fetchStateFromSupabase();
        if (remoteData) {
          setData((prev) => {
            const rawRemoteLaunches = remoteData.launches || [];
            // Remove demos do retorno remoto
            const remoteLaunches = rawRemoteLaunches.filter(
              (l) => !demoIds.includes(l.id) && !['OS-00101', 'OS-00102', 'OS-00103'].includes(l.numeroOS)
            );
            const remoteLaunchIds = new Set(remoteLaunches.map((l) => l.id));
            const localOnlyLaunches = prev.launches.filter(
              (l) =>
                !remoteLaunchIds.has(l.id) &&
                !demoIds.includes(l.id) &&
                !['OS-00101', 'OS-00102', 'OS-00103'].includes(l.numeroOS)
            );
            if (localOnlyLaunches.length > 0) {
              localOnlyLaunches.forEach((l) => syncLaunchToSupabase(l));
            }

            // Clientes locais não presentes na nuvem (evita ressuscitar duplicatas locais cujo nome já existe na nuvem)
            const DEMO_CLIENT_CNPJS = ['45.123.789/0001-12', '18.990.456/0001-34', '23.888.777/0001-55'];
            const remoteClients = remoteData.clients || [];
            const remoteClientIds = new Set(remoteClients.map((c) => c.id));
            const remoteClientNames = new Set(
              remoteClients
                .map((c) => normalizeClientName(c.nomeFantasia || c.razaoSocial || ''))
                .filter(Boolean)
            );
            const localOnlyClients = prev.clients.filter((c) => {
              if (remoteClientIds.has(c.id) || DEMO_CLIENT_CNPJS.includes(c.cnpj)) return false;
              const normName = normalizeClientName(c.nomeFantasia || c.razaoSocial || '');
              if (normName && remoteClientNames.has(normName)) return false;
              return true;
            });
            if (localOnlyClients.length > 0) {
              localOnlyClients.forEach((c) => syncClientToSupabase(c));
            }
            const rawMergedClients =
              remoteClients.length > 0 ? [...remoteClients, ...localOnlyClients] : prev.clients;
            const dedupedClients = deduplicateClients(rawMergedClients, [
              ...remoteLaunches,
              ...localOnlyLaunches,
            ]);
            if (dedupedClients.removedIds.length > 0) {
              dedupedClients.removedIds.forEach((remId) => {
                if (remoteClientIds.has(remId)) {
                  deleteClientFromSupabase(remId);
                }
              });
            }
            const mergedClients = dedupedClients.clients;

            // Serviços locais não presentes na nuvem
            const remoteServices = remoteData.services || [];
            const remoteServiceIds = new Set(remoteServices.map((s) => s.id));
            const localOnlyServices = prev.services.filter((s) => !remoteServiceIds.has(s.id));
            if (localOnlyServices.length > 0) {
              localOnlyServices.forEach((s) => syncServiceToSupabase(s));
            }
            const mergedServices =
              remoteServices.length > 0 ? [...remoteServices, ...localOnlyServices] : prev.services;

            // Empresa: se foi configurada localmente e a remota ainda não, sobe
            if (prev.company.isConfigured && !remoteData.company?.isConfigured) {
              syncCompanyToSupabase(prev.company);
            }

            // Plano de Contas Financeiro
            const remoteAccounts = remoteData.accountsPlan || [];
            const remoteAccountIds = new Set(remoteAccounts.map((a) => a.id));
            const localOnlyAccounts = (prev.accountsPlan || []).filter((a) => !remoteAccountIds.has(a.id));
            const mergedAccountsPlan =
              remoteAccounts.length > 0 ? [...remoteAccounts, ...localOnlyAccounts] : prev.accountsPlan;

            // Campos Personalizados Financeiros
            const remoteCustomFields = remoteData.financialCustomFields || [];
            const remoteFieldIds = new Set(remoteCustomFields.map((f) => f.id));
            const localOnlyFields = (prev.financialCustomFields || []).filter((f) => !remoteFieldIds.has(f.id));
            const mergedCustomFields =
              remoteCustomFields.length > 0
                ? [...remoteCustomFields, ...localOnlyFields]
                : prev.financialCustomFields;

            // Contas Bancárias
            const remoteBankAccounts = remoteData.bankAccounts || [];
            const remoteBankIds = new Set(remoteBankAccounts.map((b) => b.id));
            const localOnlyBanks = (prev.bankAccounts || []).filter((b) => !remoteBankIds.has(b.id));
            if (localOnlyBanks.length > 0) {
              localOnlyBanks.forEach((b) => syncBankAccountToSupabase(b));
            }
            const mergedBankAccounts =
              remoteBankAccounts.length > 0 ? [...remoteBankAccounts, ...localOnlyBanks] : prev.bankAccounts;

            // Movimentações Financeiras
            const remoteFinancialEntries = remoteData.financialEntries || [];
            const remoteFinIds = new Set(remoteFinancialEntries.map((e) => e.id));
            const localOnlyFinEntries = (prev.financialEntries || []).filter((e) => !remoteFinIds.has(e.id));
            if (localOnlyFinEntries.length > 0) {
              localOnlyFinEntries.forEach((e) => syncFinancialEntryToSupabase(e));
            }
            const mergedFinancialEntries = [...remoteFinancialEntries, ...localOnlyFinEntries];
            mergedFinancialEntries.sort((a, b) => b.data.localeCompare(a.data));

            const finalLaunches = [...remoteLaunches, ...localOnlyLaunches];
            finalLaunches.sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());

            const merged: AppState = {
              company: remoteData.company?.isConfigured ? remoteData.company : prev.company,
              services: mergedServices,
              clients: mergedClients,
              launches: finalLaunches,
              goals: remoteData.goals
                ? {
                    ...remoteData.goals,
                    calendarConfig: remoteData.goals.calendarConfig || prev.goals.calendarConfig,
                  }
                : prev.goals,
              accountsPlan: mergedAccountsPlan,
              financialEntries: mergedFinancialEntries,
              financialCustomFields: mergedCustomFields,
              bankAccounts: mergedBankAccounts,
            };

            saveStoredData(merged);
            return merged;
          });
        }
      } catch (err) {
        console.error('Erro na sincronização inicial com Supabase:', err);
      }
    };

    runInitialSync();

    // 2. Realtime: ouve inserções e alterações instantâneas no Supabase
    const supabase = getSupabaseClient();
    if (supabase) {
      const channel = supabase
        .channel('autolava_realtime_sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'service_launches' },
          () => {
            fetchStateFromSupabase().then((remote) => {
              if (remote && Array.isArray(remote.launches)) {
                const demoIds = ['lnc-1', 'lnc-2', 'lnc-3'];
                const cleanRemote = remote.launches.filter(
                  (l) => !demoIds.includes(l.id) && !['OS-00101', 'OS-00102', 'OS-00103'].includes(l.numeroOS)
                );
                setData((prev) => {
                  const remoteMap = new Map(cleanRemote.map((r) => [r.id, r]));
                  const localOnly = prev.launches.filter((l) => !remoteMap.has(l.id));
                  const merged = [...cleanRemote, ...localOnly];
                  const updated = { ...prev, launches: merged };
                  saveStoredData(updated);
                  return updated;
                });
              }
            });
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'clients' },
          () => {
            fetchStateFromSupabase().then((remote) => {
              if (remote?.clients) {
                setData((prev) => {
                  const DEMO_CLIENT_CNPJS = ['45.123.789/0001-12', '18.990.456/0001-34', '23.888.777/0001-55'];
                  const remoteClientIds = new Set(remote.clients!.map((c) => c.id));
                  const remoteClientNames = new Set(
                    remote.clients!
                      .map((c) => normalizeClientName(c.nomeFantasia || c.razaoSocial || ''))
                      .filter(Boolean)
                  );
                  const localOnly = prev.clients.filter((c) => {
                    if (remoteClientIds.has(c.id) || DEMO_CLIENT_CNPJS.includes(c.cnpj)) return false;
                    const normName = normalizeClientName(c.nomeFantasia || c.razaoSocial || '');
                    if (normName && remoteClientNames.has(normName)) return false;
                    return true;
                  });
                  const deduped = deduplicateClients([...remote.clients!, ...localOnly], prev.launches);
                  const updated = { ...prev, clients: deduped.clients };
                  saveStoredData(updated);
                  return updated;
                });
              }
            });
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [isInfraModalOpen]);

  // Função manual para forçar sincronização a qualquer momento
  const handleForceSync = async () => {
    setIsSyncing(true);
    try {
      const preUploadDedup = deduplicateClients(data.clients, data.launches);
      const dataToUpload =
        preUploadDedup.removedIds.length > 0
          ? { ...data, clients: preUploadDedup.clients }
          : data;
      await uploadAllLocalDataToSupabase(dataToUpload);
      const remote = await fetchStateFromSupabase();
      if (remote) {
        setData((prev) => {
          const rawRemoteLaunches = remote.launches || [];
          const cleanRemote = rawRemoteLaunches.filter(
            (l) =>
              !['lnc-1', 'lnc-2', 'lnc-3'].includes(l.id) &&
              !['OS-00101', 'OS-00102', 'OS-00103'].includes(l.numeroOS)
          );
          const DEMO_CLIENT_CNPJS = ['45.123.789/0001-12', '18.990.456/0001-34', '23.888.777/0001-55'];
          const remoteClients = remote.clients || [];
          const remoteClientIds = new Set(remoteClients.map((c) => c.id));
          const remoteClientNames = new Set(
            remoteClients
              .map((c) => normalizeClientName(c.nomeFantasia || c.razaoSocial || ''))
              .filter(Boolean)
          );
          const localOnlyClients = prev.clients.filter((c) => {
            if (remoteClientIds.has(c.id) || DEMO_CLIENT_CNPJS.includes(c.cnpj)) return false;
            const normName = normalizeClientName(c.nomeFantasia || c.razaoSocial || '');
            if (normName && remoteClientNames.has(normName)) return false;
            return true;
          });
          const rawMergedClients =
            remoteClients.length > 0 ? [...remoteClients, ...localOnlyClients] : prev.clients;
          const mergedClients = deduplicateClients(rawMergedClients, cleanRemote).clients;

          const remoteAccounts = remote.accountsPlan || [];
          const remoteAccountIds = new Set(remoteAccounts.map((a) => a.id));
          const localOnlyAccounts = (prev.accountsPlan || []).filter((a) => !remoteAccountIds.has(a.id));
          const mergedAccountsPlan =
            remoteAccounts.length > 0 ? [...remoteAccounts, ...localOnlyAccounts] : prev.accountsPlan;

          const remoteCustomFields = remote.financialCustomFields || [];
          const remoteFieldIds = new Set(remoteCustomFields.map((f) => f.id));
          const localOnlyFields = (prev.financialCustomFields || []).filter((f) => !remoteFieldIds.has(f.id));
          const mergedCustomFields =
            remoteCustomFields.length > 0
              ? [...remoteCustomFields, ...localOnlyFields]
              : prev.financialCustomFields;

          const remoteBankAccounts = remote.bankAccounts || [];
          const remoteBankIds = new Set(remoteBankAccounts.map((b) => b.id));
          const localOnlyBanks = (prev.bankAccounts || []).filter((b) => !remoteBankIds.has(b.id));
          const mergedBankAccounts =
            remoteBankAccounts.length > 0 ? [...remoteBankAccounts, ...localOnlyBanks] : prev.bankAccounts;

          const remoteFinancialEntries = remote.financialEntries || [];
          const remoteFinIds = new Set(remoteFinancialEntries.map((e) => e.id));
          const localOnlyFinEntries = (prev.financialEntries || []).filter((e) => !remoteFinIds.has(e.id));
          const mergedFinancialEntries =
            remoteFinancialEntries.length > 0
              ? [...remoteFinancialEntries, ...localOnlyFinEntries]
              : prev.financialEntries;

          const merged: AppState = {
            company: remote.company?.isConfigured ? remote.company : prev.company,
            services: remote.services?.length ? remote.services : prev.services,
            clients: mergedClients,
            launches: Array.isArray(remote.launches) ? cleanRemote : prev.launches,
            goals: remote.goals
              ? {
                  ...remote.goals,
                  calendarConfig: remote.goals.calendarConfig || prev.goals.calendarConfig,
                }
              : prev.goals,
            accountsPlan: mergedAccountsPlan,
            financialEntries: mergedFinancialEntries,
            financialCustomFields: mergedCustomFields,
            bankAccounts: mergedBankAccounts,
          };
          saveStoredData(merged);
          return merged;
        });
      }
      setSyncStatusMsg('Dados sincronizados com o Supabase!');
      setTimeout(() => setSyncStatusMsg(null), 3500);
    } catch (e: any) {
      console.error(e);
      setSyncStatusMsg('Erro ao sincronizar.');
      setTimeout(() => setSyncStatusMsg(null), 3500);
    } finally {
      setIsSyncing(false);
    }
  };

  // Primeiro acesso: verifica se a empresa já foi configurada
  useEffect(() => {
    if (!data.company.isConfigured) {
      setIsFirstAccess(true);
      setIsCompanyModalOpen(true);
    }
  }, [data.company.isConfigured]);

  // Salva no localStorage sempre que houver alteração
  const updateData = (updater: (prev: typeof data) => typeof data) => {
    setData((prev) => {
      const next = updater(prev);
      saveStoredData(next);
      return next;
    });
  };

  // Handlers para Minha Empresa
  const handleSaveCompany = (updatedCompany: CompanyProfile) => {
    const normalizedCompany: CompanyProfile = {
      ...updatedCompany,
      cnpj: (updatedCompany.cnpj || '').toUpperCase(),
      razaoSocial: (updatedCompany.razaoSocial || '').toUpperCase(),
      nomeFantasia: (updatedCompany.nomeFantasia || '').toUpperCase(),
      email: (updatedCompany.email || '').toLowerCase().trim(),
      telefone: (updatedCompany.telefone || '').toUpperCase(),
      endereco: (updatedCompany.endereco || '').toUpperCase(),
      dadosBancarios: {
        ...updatedCompany.dadosBancarios,
        banco: (updatedCompany.dadosBancarios?.banco || '').toUpperCase(),
        agencia: (updatedCompany.dadosBancarios?.agencia || '').toUpperCase(),
        conta: (updatedCompany.dadosBancarios?.conta || '').toUpperCase(),
        tipoConta: (updatedCompany.dadosBancarios?.tipoConta || '').toUpperCase(),
        chavePix:
          updatedCompany.dadosBancarios?.tipoChavePix === 'Email'
            ? (updatedCompany.dadosBancarios?.chavePix || '').toLowerCase().trim()
            : (updatedCompany.dadosBancarios?.chavePix || '').toUpperCase(),
      },
    };
    updateData((prev) => ({
      ...prev,
      company: normalizedCompany,
    }));
    syncCompanyToSupabase(normalizedCompany);
    setIsFirstAccess(false);
  };

  // Handlers para Lançamentos
  const handleSaveLaunch = (
    launch: ServiceLaunch,
    emailOption?: LaunchEmailOption
  ) => {
    // 1. Verificação de segurança: Checa se a placa pertence ou foi lançada em outro cliente (ignora o próprio lançamento ao editar)
    const plateConflict = findPlateOwner(launch.placa, data.clients, launch.clienteId, data.launches, launch.id);
    if (plateConflict) {
      const proprietario = plateConflict.client.nomeFantasia || plateConflict.client.razaoSocial || 'Outro Cliente';
      const motivo = plateConflict.origem === 'lancamento' ? 'já foi lançada anteriormente no cliente' : 'já está cadastrada no cliente';
      setSyncStatusMsg(
        `BLOQUEADO: A placa ${formatPlate(launch.placa)} ${motivo} "${proprietario}".`
      );
      setTimeout(() => setSyncStatusMsg(null), 5000);
      return;
    }

    let updatedClientToSync: Client | null = null;

    updateData((prev) => {
      const index = prev.launches.findIndex((l) => l.id === launch.id);
      let updatedLaunches = [...prev.launches];
      if (index >= 0) {
        updatedLaunches[index] = launch;
      } else {
        updatedLaunches = [launch, ...updatedLaunches];
      }

      // REGRA: Ao lançar pela primeira vez um veículo para o cliente, o mesmo fica salvo automaticamente
      let updatedClients = [...prev.clients];
      if (launch.clienteId && launch.placa) {
        const cleanPlate = normalizePlate(launch.placa);
        const cliIndex = updatedClients.findIndex((c) => c.id === launch.clienteId);
        if (cliIndex >= 0) {
          const cli = updatedClients[cliIndex];
          const alreadyHas =
            Array.isArray(cli.veiculos) &&
            cli.veiculos.some((v) => normalizePlate(v.placa) === cleanPlate);

          if (!alreadyHas) {
            const newVehicle = {
              placa: formatPlate(launch.placa).toUpperCase(),
              modelo: launch.modelo.trim().toUpperCase(),
              cadastradoEm: new Date().toISOString(),
            };
            const updatedCli: Client = {
              ...cli,
              veiculos: [...(cli.veiculos || []), newVehicle],
            };
            updatedClients[cliIndex] = updatedCli;
            updatedClientToSync = updatedCli;
          }
        }
      }

      return {
        ...prev,
        launches: updatedLaunches,
        clients: updatedClients,
      };
    });

    setEditingLaunch(null);

    // Sincroniza lançamento com a nuvem e notifica o usuário
    syncLaunchToSupabase(launch).then((ok) => {
      if (ok) {
        setSyncStatusMsg(`Lançamento #${launch.numeroOS} salvo na nuvem com sucesso!`);
      } else {
        setSyncStatusMsg(`Lançamento #${launch.numeroOS} salvo localmente (aguardando reconexão)`);
      }
      setTimeout(() => setSyncStatusMsg(null), 3500);
    });

    if (updatedClientToSync) {
      syncClientToSupabase(updatedClientToSync);
    }

    // Envio imediato de e-mail se o cliente estiver com envio de e-mail habilitado na aba Clientes
    const targetCli = data.clients.find((c) => c.id === launch.clienteId);
    const shouldSend =
      (emailOption?.sendEmail && Boolean(emailOption.recipientEmail)) ||
      Boolean(targetCli && targetCli.enviarEmail !== false && targetCli.email?.trim());
    const recipient = (emailOption?.recipientEmail || targetCli?.email || '').toLowerCase().trim();

    if (shouldSend && recipient) {
      const companyName = data.company?.nomeFantasia || data.company?.razaoSocial || 'AUTOLAVA';
      const emailData = generateLaunchEmailContent(launch, recipient, companyName);
      openEmailClient(recipient, emailData.subject, emailData.body);
    }
  };

  const handleDeleteLaunch = (id: string) => {
    updateData((prev) => ({
      ...prev,
      launches: prev.launches.filter((l) => l.id !== id),
    }));
    deleteLaunchFromSupabase(id);
  };

  const handleClearAllLaunches = async () => {
    updateData((prev) => ({
      ...prev,
      launches: [],
    }));
    data.launches.forEach((l) => {
      deleteLaunchFromSupabase(l.id);
    });
    await clearAllLaunchesFromSupabase();
  };

  const handleEditLaunch = (launch: ServiceLaunch) => {
    setEditingLaunch(launch);
    setIsLancamentoModalOpen(true);
  };

  // Handlers para Clientes
  const handleSaveClient = async (client: Client) => {
    const normalizedClient: Client = {
      ...client,
      cnpj: (client.cnpj || '').toUpperCase(),
      razaoSocial: (client.razaoSocial || client.nomeFantasia || '').toUpperCase(),
      nomeFantasia: (client.nomeFantasia || '').toUpperCase(),
      email: (client.email || '').toLowerCase().trim(),
      enviarEmail: client.enviarEmail !== false,
      telefone: (client.telefone || '').toUpperCase(),
      endereco: (client.endereco || '').toUpperCase(),
      veiculos: Array.isArray(client.veiculos)
        ? client.veiculos.map((v) => ({
            ...v,
            placa: formatPlate(v.placa || '').toUpperCase(),
            modelo: (v.modelo || '').toUpperCase(),
          }))
        : [],
    };

    updateData((prev) => {
      const index = prev.clients.findIndex((c) => c.id === normalizedClient.id);
      let updatedClients = [...prev.clients];
      if (index >= 0) {
        updatedClients[index] = normalizedClient;
      } else {
        updatedClients = [...updatedClients, normalizedClient];
      }
      return {
        ...prev,
        clients: updatedClients,
      };
    });

    const ok = await syncClientToSupabase(normalizedClient);
    if (ok) {
      setSyncStatusMsg(`Cliente "${normalizedClient.nomeFantasia}" salvo na nuvem!`);
      setTimeout(() => setSyncStatusMsg(null), 3000);
    }
  };

  const handleDeleteClient = (id: string) => {
    updateData((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== id),
    }));
    deleteClientFromSupabase(id);
  };

  // Handlers para Serviços
  const handleSaveService = async (service: ServiceItem) => {
    const normalizedService: ServiceItem = {
      ...service,
      codigo: (service.codigo || '').toUpperCase(),
      nome: (service.nome || '').toUpperCase(),
      descricao: service.descricao ? service.descricao.toUpperCase() : '',
    };
    updateData((prev) => {
      const index = prev.services.findIndex((s) => s.id === normalizedService.id);
      let updatedServices = [...prev.services];
      if (index >= 0) {
        updatedServices[index] = normalizedService;
      } else {
        updatedServices = [...updatedServices, normalizedService];
      }
      return {
        ...prev,
        services: updatedServices,
      };
    });
    await syncServiceToSupabase(normalizedService);
  };

  const handleDeleteService = (id: string) => {
    updateData((prev) => ({
      ...prev,
      services: prev.services.filter((s) => s.id !== id),
    }));
    deleteServiceFromSupabase(id);
  };

  // Handlers para Metas
  const handleSaveGoals = (updatedGoals: GoalsConfig) => {
    updateData((prev) => ({
      ...prev,
      goals: updatedGoals,
    }));
    syncGoalsToSupabase(updatedGoals);
  };

  // Handlers para Financeiro (Movimentações, Plano de Contas e Campos Personalizados)
  const handleSaveFinancialEntry = (entry: FinancialEntry) => {
    updateData((prev) => {
      const idx = (prev.financialEntries || []).findIndex((e) => e.id === entry.id);
      let nextEntries = [...(prev.financialEntries || [])];
      if (idx >= 0) {
        nextEntries[idx] = entry;
      } else {
        nextEntries = [entry, ...nextEntries];
      }
      nextEntries.sort((a, b) => b.data.localeCompare(a.data));
      return {
        ...prev,
        financialEntries: nextEntries,
      };
    });
    syncFinancialEntryToSupabase(entry);
  };

  const handleSaveFinancialEntriesBatch = (batch: FinancialEntry[]) => {
    if (!batch.length) return;
    updateData((prev) => {
      const map = new Map<string, FinancialEntry>(
        (prev.financialEntries || []).map((e) => [e.id, e])
      );
      batch.forEach((entry) => map.set(entry.id, entry));
      const nextEntries = Array.from(map.values()).sort((a, b) => b.data.localeCompare(a.data));
      return {
        ...prev,
        financialEntries: nextEntries,
      };
    });
    batch.forEach((entry) => syncFinancialEntryToSupabase(entry));
    setSyncStatusMsg(`${batch.length} movimentação(ões) financeira(s) salva(s) com sucesso!`);
    setTimeout(() => setSyncStatusMsg(null), 3500);
  };

  const handleDeleteFinancialEntry = (id: string) => {
    updateData((prev) => ({
      ...prev,
      financialEntries: (prev.financialEntries || []).filter((e) => e.id !== id),
    }));
    deleteFinancialEntryFromSupabase(id);
  };

  const handleDeleteFinancialEntriesBatch = (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    updateData((prev) => ({
      ...prev,
      financialEntries: (prev.financialEntries || []).filter((e) => !idSet.has(e.id)),
    }));
    ids.forEach((id) => deleteFinancialEntryFromSupabase(id));
  };

  const handleSaveAccountPlan = (account: AccountPlanItem) => {
    const updatedEntriesToSync: FinancialEntry[] = [];
    updateData((prev) => {
      const idx = (prev.accountsPlan || []).findIndex((a) => a.id === account.id);
      let nextAccounts = [...(prev.accountsPlan || [])];
      if (idx >= 0) {
        nextAccounts[idx] = account;
      } else {
        nextAccounts = [...nextAccounts, account];
      }
      // Atualiza o nome/grupo nos lançamentos já vinculados a esta conta
      const nextEntries = (prev.financialEntries || []).map((e) => {
        if (e.contaId === account.id && (e.contaNome !== account.nome || e.grupo !== account.grupo)) {
          const updated = { ...e, contaNome: account.nome, grupo: account.grupo };
          updatedEntriesToSync.push(updated);
          return updated;
        }
        return e;
      });
      return {
        ...prev,
        accountsPlan: nextAccounts,
        financialEntries: nextEntries,
      };
    });
    syncAccountPlanToSupabase(account);
    updatedEntriesToSync.forEach((e) => syncFinancialEntryToSupabase(e));
  };

  const handleSaveAccountsBatch = (accounts: AccountPlanItem[]) => {
    if (!accounts.length) return;
    const updatedEntriesToSync: FinancialEntry[] = [];
    updateData((prev) => {
      const map = new Map<string, AccountPlanItem>((prev.accountsPlan || []).map((a) => [a.id, a]));
      accounts.forEach((acc) => map.set(acc.id, acc));
      const nextAccounts = Array.from(map.values());
      const nextEntries = (prev.financialEntries || []).map((e) => {
        const matched = map.get(e.contaId);
        if (matched && (e.contaNome !== matched.nome || e.grupo !== matched.grupo)) {
          const updated = { ...e, contaNome: matched.nome, grupo: matched.grupo };
          updatedEntriesToSync.push(updated);
          return updated;
        }
        return e;
      });
      return {
        ...prev,
        accountsPlan: nextAccounts,
        financialEntries: nextEntries,
      };
    });
    accounts.forEach((acc) => syncAccountPlanToSupabase(acc));
    updatedEntriesToSync.forEach((e) => syncFinancialEntryToSupabase(e));
  };

  const handleDeleteAccountPlan = (id: string) => {
    updateData((prev) => ({
      ...prev,
      accountsPlan: (prev.accountsPlan || []).filter((a) => a.id !== id),
    }));
    deleteAccountPlanFromSupabase(id);
  };

  const handleDeleteAccountsBatch = (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    updateData((prev) => ({
      ...prev,
      accountsPlan: (prev.accountsPlan || []).filter((a) => !idSet.has(a.id)),
    }));
    ids.forEach((id) => deleteAccountPlanFromSupabase(id));
  };

  const handleRestoreDefaultAccounts = () => {
    updateData((prev) => {
      const existingIds = new Set((prev.accountsPlan || []).map((a) => a.id));
      const missingDefaults = defaultAccountsPlan.filter((d) => !existingIds.has(d.id));
      const merged = [...(prev.accountsPlan || []), ...missingDefaults];
      missingDefaults.forEach((a) => syncAccountPlanToSupabase(a));
      return {
        ...prev,
        accountsPlan: merged,
      };
    });
    setSyncStatusMsg('Modelo padrão de Plano de Contas restaurado!');
    setTimeout(() => setSyncStatusMsg(null), 3000);
  };

  const handleSaveBankAccount = (bank: BankAccount) => {
    const updatedEntriesToSync: FinancialEntry[] = [];
    updateData((prev) => {
      const list = prev.bankAccounts || [];
      const idx = list.findIndex((b) => b.id === bank.id);
      const nextBanks = idx >= 0 ? list.map((b, i) => (i === idx ? bank : b)) : [...list, bank];
      const nextEntries = (prev.financialEntries || []).map((e) => {
        const matchOrigem = e.bancoId === bank.id && e.banco !== bank.nome;
        const matchDestino = e.bancoDestinoId === bank.id && e.bancoDestino !== bank.nome;
        if (matchOrigem || matchDestino) {
          const updated = {
            ...e,
            ...(matchOrigem ? { banco: bank.nome } : {}),
            ...(matchDestino ? { bancoDestino: bank.nome } : {}),
          };
          updatedEntriesToSync.push(updated);
          return updated;
        }
        return e;
      });
      return {
        ...prev,
        bankAccounts: nextBanks,
        financialEntries: nextEntries,
      };
    });
    syncBankAccountToSupabase(bank);
    updatedEntriesToSync.forEach((e) => syncFinancialEntryToSupabase(e));
  };

  const handleDeleteBankAccount = (id: string) => {
    updateData((prev) => ({
      ...prev,
      bankAccounts: (prev.bankAccounts || []).filter((b) => b.id !== id),
    }));
    deleteBankAccountFromSupabase(id);
  };

  const handleRestoreDefaultBankAccounts = () => {
    updateData((prev) => {
      const existingIds = new Set((prev.bankAccounts || []).map((b) => b.id));
      const missingDefaults = defaultBankAccounts.filter((d) => !existingIds.has(d.id));
      const merged = [...(prev.bankAccounts || []), ...missingDefaults];
      missingDefaults.forEach((b) => syncBankAccountToSupabase(b));
      return {
        ...prev,
        bankAccounts: merged,
      };
    });
    setSyncStatusMsg('Contas bancárias padrão restauradas!');
    setTimeout(() => setSyncStatusMsg(null), 3000);
  };

  const handleSaveFinancialCustomField = (field: FinancialCustomField) => {
    updateData((prev) => {
      const list = prev.financialCustomFields || defaultFinancialCustomFields;
      const idx = list.findIndex((f) => f.id === field.id);
      const nextFields = idx >= 0 ? list.map((f, i) => (i === idx ? field : f)) : [...list, field];
      return {
        ...prev,
        financialCustomFields: nextFields,
      };
    });
    syncFinancialCustomFieldToSupabase(field);
  };

  const handleDeleteFinancialCustomField = (id: string) => {
    updateData((prev) => ({
      ...prev,
      financialCustomFields: (prev.financialCustomFields || []).filter((f) => f.id !== id),
    }));
    deleteFinancialCustomFieldFromSupabase(id);
  };

  const navItems = [
    { id: 'inicio', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'lancamentos', label: 'Lançamentos', icon: Car },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'servicos', label: 'Serviços', icon: Wrench },
    { id: 'metas', label: 'Metas', icon: Target },
    { id: 'financeiro', label: 'Financeiro', icon: Wallet },
    { id: 'relatorios', label: 'Relatórios', icon: FileText },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900">
      {/* Top Bar Contract: Zone 1 (Brand) — Zone 2 (Nav links) — Zone 3 (Actions) */}
      <header className="sticky top-0 z-40 bg-white border-b border-neutral-200 shadow-2xs print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          
          {/* Zone 1: Brand title wordmark */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab('inicio')}
              className="text-left flex items-center gap-2 group focus:outline-none"
            >
              <div className="p-1.5 bg-neutral-900 text-white rounded-lg group-hover:bg-neutral-800 transition-colors">
                <Car className="w-5 h-5" />
              </div>
              <div>
                <span className="text-base font-bold text-neutral-950 tracking-tight block leading-tight">
                  AutoLava
                </span>
                <span className="text-[10px] text-neutral-500 font-medium block leading-none">
                  Serviços Automotivos
                </span>
              </div>
            </button>
          </div>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as ActiveTab)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    isActive
                      ? 'bg-neutral-100 text-neutral-950 font-bold'
                      : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-neutral-900' : 'text-neutral-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Actions */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            {/* Botão de Sincronização Nuvem (Celular + PC) */}
            <button
              onClick={handleForceSync}
              disabled={isSyncing}
              className="p-2 sm:px-3 sm:py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
              title="Sincronizar dados entre Celular e Computador via Supabase"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-neutral-900' : 'text-neutral-500'}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
            </button>

            <button
              onClick={() => {
                setIsFirstAccess(false);
                setIsCompanyModalOpen(true);
              }}
              className="hidden sm:flex px-3 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors items-center gap-1.5 whitespace-nowrap"
              title="Dados da Minha Empresa (CNPJ, Razão, PIX, Banco, Logotipo)"
            >
              <Building2 className="w-3.5 h-3.5 text-neutral-500" />
              <span>Minha Empresa</span>
            </button>

            <button
              onClick={() => {
                setEditingLaunch(null);
                setIsLancamentoModalOpen(true);
              }}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Lançamento</span>
            </button>

            {/* Mobile menu trigger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-neutral-600 hover:text-neutral-900 rounded-lg"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Notificação de Sincronização */}
        {syncStatusMsg && (
          <div className="bg-emerald-700 text-white px-4 py-1.5 text-xs text-center font-medium flex items-center justify-center gap-2 transition-all shadow-inner">
            <Check className="w-3.5 h-3.5" />
            <span>{syncStatusMsg}</span>
          </div>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-neutral-200 bg-white px-4 py-3 space-y-1 shadow-lg animate-in slide-in-from-top-2">
            <div className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider px-3 py-1">
              Menu de Navegação
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id as ActiveTab);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 text-xs font-medium rounded-lg flex items-center gap-2.5 text-left ${
                    isActive
                      ? 'bg-neutral-100 text-neutral-950 font-bold'
                      : 'text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  <Icon className="w-4 h-4 text-neutral-500" />
                  {item.label}
                </button>
              );
            })}

            <div className="border-t border-neutral-100 my-2 pt-2 space-y-1">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleForceSync();
                }}
                disabled={isSyncing}
                className="w-full px-3 py-2.5 text-xs font-medium rounded-lg flex items-center gap-2.5 text-neutral-800 hover:bg-neutral-50"
              >
                <RefreshCw className={`w-4 h-4 text-emerald-600 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Sincronizando Nuvem...' : 'Sincronizar com Computador (Nuvem)'}
              </button>

              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsCompanyModalOpen(true);
                }}
                className="w-full px-3 py-2.5 text-xs font-medium rounded-lg flex items-center gap-2.5 text-neutral-700 hover:bg-neutral-50"
              >
                <Building2 className="w-4 h-4 text-neutral-500" />
                Dados da Minha Empresa (CNPJ / PIX)
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Alerta de Primeiro Acesso se a empresa ainda não tiver sido preenchida */}
      {!data.company.isConfigured && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Atenção:</strong> Por favor, confirme os dados cadastrais da sua empresa (CNPJ, Razão Social, PIX e Logotipo) para compor os relatórios.
            </span>
          </div>
          <button
            onClick={() => {
              setIsFirstAccess(true);
              setIsCompanyModalOpen(true);
            }}
            className="font-bold underline ml-2 text-amber-950 hover:text-amber-800"
          >
            Configurar Agora
          </button>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 md:pb-8">
        {activeTab === 'inicio' && (
          <DashboardHome
            company={data.company}
            goals={data.goals}
            launches={data.launches}
            clients={data.clients}
            services={data.services}
            financialEntries={data.financialEntries}
            accountsPlan={data.accountsPlan}
            bankAccounts={data.bankAccounts || defaultBankAccounts}
            onOpenLancamento={() => {
              setEditingLaunch(null);
              setIsLancamentoModalOpen(true);
            }}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenFinanceiro={(subTab) => {
              setFinanceiroInitialSubTab(subTab || 'movimentacoes');
              setActiveTab('financeiro');
            }}
            onOpenCompanyModal={() => {
              setIsFirstAccess(false);
              setIsCompanyModalOpen(true);
            }}
            onSendEmail={(launch) => {
              const cli = data.clients.find((c) => c.id === launch.clienteId);
              setEmailModalData({
                isOpen: true,
                launch,
                email: cli?.email || '',
              });
            }}
          />
        )}

        {activeTab === 'lancamentos' && (
          <LancamentosView
            launches={data.launches}
            onOpenNewLaunch={() => {
              setEditingLaunch(null);
              setIsLancamentoModalOpen(true);
            }}
            onEditLaunch={handleEditLaunch}
            onDeleteLaunch={handleDeleteLaunch}
            onClearAllLaunches={handleClearAllLaunches}
            onSendEmail={(launch) => {
              const cli = data.clients.find((c) => c.id === launch.clienteId);
              setEmailModalData({
                isOpen: true,
                launch,
                email: cli?.email || '',
              });
            }}
          />
        )}

        {activeTab === 'clientes' && (
          <ClientesView
            clients={data.clients}
            services={data.services}
            launches={data.launches}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
          />
        )}

        {activeTab === 'servicos' && (
          <ServicosView
            services={data.services}
            onSaveService={handleSaveService}
            onDeleteService={handleDeleteService}
          />
        )}

        {activeTab === 'metas' && (
          <MetasView
            goals={data.goals}
            launches={data.launches}
            onSaveGoals={handleSaveGoals}
          />
        )}

        {activeTab === 'financeiro' && (
          <FinanceiroView
            entries={data.financialEntries || []}
            accountsPlan={data.accountsPlan || defaultAccountsPlan}
            customFields={data.financialCustomFields || defaultFinancialCustomFields}
            bankAccounts={data.bankAccounts || defaultBankAccounts}
            initialSubTab={financeiroInitialSubTab}
            onSaveEntry={handleSaveFinancialEntry}
            onSaveEntriesBatch={handleSaveFinancialEntriesBatch}
            onDeleteEntry={handleDeleteFinancialEntry}
            onDeleteEntriesBatch={handleDeleteFinancialEntriesBatch}
            onSaveAccount={handleSaveAccountPlan}
            onSaveAccountsBatch={handleSaveAccountsBatch}
            onDeleteAccount={handleDeleteAccountPlan}
            onDeleteAccountsBatch={handleDeleteAccountsBatch}
            onRestoreDefaultAccounts={handleRestoreDefaultAccounts}
            onSaveCustomField={handleSaveFinancialCustomField}
            onDeleteCustomField={handleDeleteFinancialCustomField}
            onSaveBankAccount={handleSaveBankAccount}
            onDeleteBankAccount={handleDeleteBankAccount}
            onRestoreDefaultBankAccounts={handleRestoreDefaultBankAccounts}
          />
        )}

        {activeTab === 'relatorios' && (
          <RelatoriosView
            company={data.company}
            clients={data.clients}
            launches={data.launches}
            onOpenCompanyModal={() => {
              setIsFirstAccess(false);
              setIsCompanyModalOpen(true);
            }}
          />
        )}
      </main>

      {/* Modal: Lançamento de Serviço */}
      <LancamentoModal
        isOpen={isLancamentoModalOpen}
        onClose={() => {
          setIsLancamentoModalOpen(false);
          setEditingLaunch(null);
        }}
        clients={data.clients}
        services={data.services}
        launches={data.launches}
        onSave={handleSaveLaunch}
        onSaveClient={handleSaveClient}
        existingLaunch={editingLaunch}
      />

      {/* Modal: Configuração / Edição de Dados da Minha Empresa */}
      <CompanyModal
        isOpen={isCompanyModalOpen}
        onClose={() => setIsCompanyModalOpen(false)}
        company={data.company}
        onSave={handleSaveCompany}
        isFirstAccess={isFirstAccess}
      />

      {/* Modal: Infraestrutura (GitHub + Vercel + Supabase) */}
      <InfraModal
        isOpen={isInfraModalOpen}
        onClose={() => setIsInfraModalOpen(false)}
        currentState={data}
        onStateUpdated={(newState) => {
          setData(newState);
          saveStoredData(newState);
        }}
        initialTab={infraInitialTab}
      />

      {/* Modal: Envio de Comprovante por E-mail */}
      {emailModalData && (
        <EmailModal
          isOpen={emailModalData.isOpen}
          onClose={() => setEmailModalData(null)}
          launch={emailModalData.launch}
          defaultEmail={emailModalData.email}
          companyName={data.company?.nomeFantasia || data.company?.razaoSocial}
          onSaveClientEmail={(clientId, newEmail) => {
            const targetCli = data.clients.find((c) => c.id === clientId);
            if (targetCli) {
              handleSaveClient({ ...targetCli, email: newEmail });
            }
          }}
        />
      )}

      {/* Footer discreto */}
      <footer className="mt-auto border-t border-neutral-200 bg-white py-4 px-6 text-center text-xs text-neutral-500 print:hidden hidden md:block">
        <p>
          AutoLava · Sistema de Gestão Operacional de Serviços Automotivos e Frotas
        </p>
      </footer>

      {/* Barra de Navegação Inferior Fixa para Celular (Mobile Navigation Bar) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200 px-3 py-1.5 flex items-center justify-around shadow-lg print:hidden">
        <button
          onClick={() => setActiveTab('inicio')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg text-[10px] transition-colors ${
            activeTab === 'inicio' ? 'text-neutral-950 font-bold' : 'text-neutral-500'
          }`}
        >
          <LayoutDashboard className={`w-5 h-5 mb-0.5 ${activeTab === 'inicio' ? 'text-neutral-950' : 'text-neutral-400'}`} />
          <span>Dashboard</span>
        </button>

        <button
          onClick={() => setActiveTab('lancamentos')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg text-[10px] transition-colors ${
            activeTab === 'lancamentos' ? 'text-neutral-950 font-bold' : 'text-neutral-500'
          }`}
        >
          <Car className={`w-5 h-5 mb-0.5 ${activeTab === 'lancamentos' ? 'text-neutral-950' : 'text-neutral-400'}`} />
          <span>Ordens</span>
        </button>

        {/* Botão de Destaque: Novo Lançamento Rápido no Pátio */}
        <button
          onClick={() => {
            setEditingLaunch(null);
            setIsLancamentoModalOpen(true);
          }}
          className="-mt-5 w-12 h-12 bg-neutral-950 text-white rounded-full shadow-lg flex items-center justify-center border-4 border-white active:scale-95 transition-transform"
          aria-label="Novo Lançamento de Serviço"
        >
          <Plus className="w-6 h-6" />
        </button>

        <button
          onClick={() => setActiveTab('clientes')}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg text-[10px] transition-colors ${
            activeTab === 'clientes' ? 'text-neutral-950 font-bold' : 'text-neutral-500'
          }`}
        >
          <Users className={`w-5 h-5 mb-0.5 ${activeTab === 'clientes' ? 'text-neutral-950' : 'text-neutral-400'}`} />
          <span>Clientes</span>
        </button>

        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg text-[10px] transition-colors ${
            mobileMenuOpen || ['servicos', 'metas', 'financeiro', 'relatorios'].includes(activeTab)
              ? 'text-neutral-950 font-bold'
              : 'text-neutral-500'
          }`}
        >
          <MoreHorizontal className={`w-5 h-5 mb-0.5 ${mobileMenuOpen || ['servicos', 'metas', 'financeiro', 'relatorios'].includes(activeTab) ? 'text-neutral-950' : 'text-neutral-400'}`} />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}
