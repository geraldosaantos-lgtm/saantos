import {
  CompanyProfile,
  Client,
  ServiceItem,
  ServiceLaunch,
  GoalsConfig,
  AccountPlanItem,
  FinancialEntry,
  FinancialCustomField,
  BankAccount,
} from '../types';
import {
  defaultGoalsCalendarConfig,
  normalizeCalendarConfig,
  getEffectiveGoalsForDate,
  EffectiveGoalsSnapshot,
} from './holidaysCalendar';

const STORAGE_KEY = 'autolava_sistema_v1';

// Gerador de assinatura SVG/PNG simples para dados iniciais de demonstração
export const createSampleSignature = (text: string): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 300, 100);
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    // Traçado simulando assinatura cursiva
    ctx.beginPath();
    ctx.moveTo(30, 60);
    ctx.bezierCurveTo(60, 20, 80, 70, 110, 45);
    ctx.bezierCurveTo(130, 25, 140, 80, 170, 50);
    ctx.bezierCurveTo(190, 30, 210, 65, 240, 40);
    ctx.lineTo(270, 75);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '10px sans-serif';
    ctx.fillText(text, 35, 88);
  }
  return canvas.toDataURL('image/png');
};

export const SERVICE_CATEGORIES = [
  'CARRO PEQUENO / PASSEIO',
  'SUV / CAMINHONETE',
  'VAN / UTILITÁRIO',
  'CAMINHÃO / PESADO',
  'MOTO / OUTROS',
  'GERAL',
] as const;

export const normalizeServiceCategory = (cat?: string): string => {
  if (!cat) return 'GERAL';
  const upper = cat.trim().toUpperCase();
  if (upper.includes('PASSEIO') || upper.includes('LEVE') || upper.includes('PEQUENO')) {
    return 'CARRO PEQUENO / PASSEIO';
  }
  if (upper.includes('SUV') || upper.includes('CAMINHONET') || upper.includes('USV')) {
    return 'SUV / CAMINHONETE';
  }
  if (upper.includes('VAN') || upper.includes('UTILIT')) {
    return 'VAN / UTILITÁRIO';
  }
  if (upper.includes('CAMINH') || upper.includes('PESADO')) {
    return 'CAMINHÃO / PESADO';
  }
  if (upper.includes('MOTO')) {
    return 'MOTO / OUTROS';
  }
  if (upper === 'GERAL' || upper === '') {
    return 'GERAL';
  }
  return upper;
};

export const isEmailAddress = (val: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
};

export const toUpperCaseExceptEmail = (val: string): string => {
  if (!val) return '';
  if (isEmailAddress(val)) return val.trim().toLowerCase();
  return val.toUpperCase();
};

export const resolveLaunchItemCategory = (
  item: { serviceId?: string; nome?: string; categoria?: string; preco?: number },
  services: ServiceItem[] = defaultServices
): string => {
  const srvById = item.serviceId ? services.find((s) => s.id === item.serviceId) : undefined;
  const rawCat = item.categoria ? item.categoria.trim().toUpperCase() : '';

  // Se o item já tem uma categoria específica (diferente de GERAL/vazio), normaliza e retorna
  if (rawCat && rawCat !== 'GERAL') {
    return normalizeServiceCategory(rawCat);
  }

  // Se o serviço vinculado por ID tem categoria específica (ex: srv-2 -> CARRO PEQUENO / PASSEIO, srv-3 -> SUV / CAMINHONETE)
  if (srvById && srvById.categoria) {
    const srvCat = normalizeServiceCategory(srvById.categoria);
    if (srvCat !== 'GERAL') {
      return srvCat;
    }
  }

  // Fallback por nome e faixa de preço caso o serviceId seja antigo
  const upperName = (item.nome || '').trim().toUpperCase();
  if (upperName === 'DENTRO E FORA') {
    if (item.preco && item.preco >= 220) return 'VAN / UTILITÁRIO';
    if (item.preco && item.preco >= 135) return 'SUV / CAMINHONETE';
    return 'CARRO PEQUENO / PASSEIO';
  }
  if (upperName === 'GERAL') {
    if (item.preco && item.preco >= 195) return 'SUV / CAMINHONETE';
    return 'CARRO PEQUENO / PASSEIO';
  }

  return normalizeServiceCategory(rawCat || srvById?.categoria || 'GERAL');
};

export const DEMO_CLIENT_CNPJS = ['45.123.789/0001-12', '18.990.456/0001-34', '23.888.777/0001-55'];

export const defaultCompanyProfile: CompanyProfile = {
  cnpj: '43.928.496/0001-70',
  razaoSocial: 'GERALDO SANTOS ALCANTARA',
  nomeFantasia: 'SAANTOS FACILITE',
  email: 'saantosfacilite@gmail.com',
  telefone: '31999795303',
  endereco: 'RUA PORTELA N°241 CENTRO, CONGONHAS/MG-36410088',
  dadosBancarios: {
    banco: 'SICRED/748',
    agencia: '0179',
    conta: '19842-5',
    tipoConta: 'CONTA CORRENTE',
    chavePix: '31999795303',
    tipoChavePix: 'Telefone',
  },
  logoUrl: '',
  isConfigured: true,
};

export const defaultServices: ServiceItem[] = [
  {
    id: 'srv-1',
    codigo: 'SRV-01',
    nome: 'LAVAGEM SIMPLES (DUCHA + SECAGEM)',
    categoria: 'CARRO PEQUENO / PASSEIO',
    precoPadrao: 45.0,
    descricao: 'DUCHA EXTERNA COM SHAMPOO NEUTRO, SECAGEM E PRETINHO NOS PNEUS',
    ativo: true,
  },
  {
    id: 'srv-2',
    codigo: 'SRV-02',
    nome: 'DENTRO E FORA',
    categoria: 'CARRO PEQUENO / PASSEIO',
    precoPadrao: 110.0,
    descricao: 'LIMPEZA INTERNA E EXTERNA',
    ativo: true,
  },
  {
    id: 'srv-3',
    codigo: 'SRV-03',
    nome: 'DENTRO E FORA',
    categoria: 'SUV / CAMINHONETE',
    precoPadrao: 150.0,
    descricao: 'LIMPEZA INTERNA E EXTERNA',
    ativo: true,
  },
  {
    id: 'srv-4',
    codigo: 'SRV-04',
    nome: 'GERAL',
    categoria: 'CARRO PEQUENO / PASSEIO',
    precoPadrao: 170.0,
    descricao: 'LIMPEZA INTERNA E EXTERNA, FUNDO E MOTOR',
    ativo: true,
  },
  {
    id: 'srv-5',
    codigo: 'SRV-05',
    nome: 'GERAL',
    categoria: 'SUV / CAMINHONETE',
    precoPadrao: 200.0,
    descricao: 'LIMPEZA INTERNA E EXTERNA, FUNDO E MOTOR',
    ativo: true,
  },
  {
    id: 'srv-1790182761843',
    codigo: 'SRV-06',
    nome: 'TRANSPORTE',
    categoria: 'GERAL',
    precoPadrao: 35.0,
    descricao: 'DESLOCAMENTO PARA BUSCAR OU ENTREGAR VEÍCULOS',
    ativo: true,
  },
  {
    id: 'srv-6',
    codigo: 'SRV-06',
    nome: 'DENTRO E FORA',
    categoria: 'VAN / UTILITÁRIO',
    precoPadrao: 250.0,
    descricao: 'LAVAGEM INTERNA E EXTERNA',
    ativo: true,
  },
  {
    id: 'srv-1790250366026',
    codigo: 'SRV-07',
    nome: 'FUNDO',
    categoria: 'GERAL',
    precoPadrao: 50.0,
    descricao: 'LAVAGEM DO CHASSI',
    ativo: true,
  },
  {
    id: 'srv-1790250389017',
    codigo: 'SRV-08',
    nome: 'MOTOR',
    categoria: 'GERAL',
    precoPadrao: 100.0,
    descricao: 'LAVAGEM DO MOTOR',
    ativo: true,
  },
];

export const defaultClients: Client[] = [
  {
    id: 'cli-1',
    cnpj: '21.256.870/0002-87',
    razaoSocial: 'FERRO + MINERACAO S.A',
    nomeFantasia: 'FERRO + MINERACAO S.A',
    email: 'geovana.castro@jmendes.com.br',
    telefone: '31971433651',
    endereco: 'FAZENDA DO PIRES, S/N - BAIRRO DISTRITO MIGUEL BURNIER, OURO PRETO - MG - CEP: 35414-000',
    tabelaPrecos: {
      'srv-1': 38,
      'srv-2': 80,
      'srv-3': 100,
      'srv-4': 190,
      'srv-5': 210,
      'srv-6': 250,
      'srv-1790182761843': 35,
      'srv-1790250366026': 45,
      'srv-1790250389017': 65,
    },
    veiculos: [
      { placa: 'TXX-6J67', modelo: 'RENEGADE' },
      { placa: 'TXG-6E02', modelo: 'POLO' },
      { placa: 'TZD-9A54', modelo: 'POLO' },
      { placa: 'UVK-4H96', modelo: 'STRADA' },
      { placa: 'RVV-2A86', modelo: 'GOL' },
      { placa: 'UVL-0A85', modelo: 'STRADA' },
      { placa: 'RFCO0B26', modelo: 'GOL' },
    ],
    ativo: true,
    criadoEm: '2026-09-23',
  },
  {
    id: 'cli-2',
    cnpj: '14.892.124/0001-33',
    razaoSocial: 'INOVA MAQUINAS LTDA',
    nomeFantasia: 'INOVA MAQUINAS LTDA',
    email: 'alessandra.castro@inovamaquinas.com',
    telefone: '',
    endereco: 'SIMAO ANTONIO, 840, CINCAO CONTAGEM / MG CÓDIGO IBGE / CEP 31.18601 / 32.371-610',
    tabelaPrecos: {
      'srv-1': 40,
      'srv-2': 110,
      'srv-3': 150,
      'srv-4': 170,
      'srv-5': 200,
      'srv-6': 250,
      'srv-1790182761843': 35,
      'srv-1790250366026': 50,
      'srv-1790250389017': 100,
    },
    veiculos: [
      { placa: 'UVO-1C97', modelo: 'STRADA' },
      { placa: 'HIV-3J43', modelo: 'SAVEIRO' },
      { placa: 'TDC-4G87', modelo: 'SAVEIRO' },
      { placa: 'QMY-1A74', modelo: 'SAVEIRO' },
      { placa: 'TEV-1B96', modelo: 'SAVEIRO' },
      { placa: 'TDS-5F31', modelo: 'STRADA' },
      { placa: 'TZS-2A61', modelo: 'POLO' },
      { placa: 'TXZ-2E90', modelo: 'ARGO' },
      { placa: 'TCC-4E28', modelo: 'STRADA' },
      { placa: 'TCZ-7J26', modelo: 'STRADA' },
      { placa: 'SYF-1G19', modelo: 'SAVEIRO' },
      { placa: 'TWZ-7F32', modelo: 'SAVEIRO' },
    ],
    ativo: true,
    criadoEm: '2026-09-23',
  },
  {
    id: 'cli-3',
    cnpj: '05.026.648/0001-50',
    razaoSocial: 'TESTATO SERVICOS TECNICOS LTDA',
    nomeFantasia: 'TESTATO SERVICOS TECNICOS LTDA',
    email: 'timecontroladoria@testato.com.br',
    telefone: '31999795303',
    endereco: 'CANADA, 147, JARDIM CANADA - NOVA LIMA - CEP 31.44805 / 34.007-654',
    tabelaPrecos: {
      'srv-1': 45,
      'srv-2': 110,
      'srv-3': 150,
      'srv-4': 170,
      'srv-5': 200,
      'srv-6': 250,
      'srv-1790182761843': 35,
      'srv-1790250366026': 50,
      'srv-1790250389017': 100,
    },
    veiculos: [
      { placa: 'TXA-4F48', modelo: 'ARGO' },
      { placa: 'TWZ-8D10', modelo: 'ARGO' },
      { placa: 'TWZ-8D06', modelo: 'ARGO' },
      { placa: 'TDO-7B62', modelo: 'HILUX' },
      { placa: 'TDC-7F55', modelo: 'L200' },
      { placa: 'TZH-6I43', modelo: 'HB20' },
    ],
    ativo: true,
    criadoEm: '2026-09-10',
  },
  {
    id: 'cli-unimar',
    cnpj: 'NÃO INFORMADO',
    razaoSocial: 'UNIMAR',
    nomeFantasia: 'UNIMAR',
    email: '',
    telefone: '',
    endereco: '',
    tabelaPrecos: {
      'srv-1': 45,
      'srv-2': 110,
      'srv-3': 150,
      'srv-4': 170,
      'srv-5': 200,
      'srv-6': 250,
      'srv-1790182761843': 35,
      'srv-1790250366026': 50,
      'srv-1790250389017': 100,
    },
    veiculos: [],
    ativo: true,
    criadoEm: '2026-10-05',
  },
];

export const defaultGoals: GoalsConfig = {
  metaDiaria: 900.0,
  metaSemanal: 4800.0,
  metaMensal: 22000.0,
  metaDiariaQtd: 8,
  metaSemanalQtd: 50,
  metaMensalQtd: 90,
  calendarConfig: defaultGoalsCalendarConfig,
};

export const defaultLaunches: ServiceLaunch[] = [];

export const defaultAccountsPlan: AccountPlanItem[] = [
  {
    id: 'acc-rec-1',
    codigo: '1.01',
    nome: 'SERVIÇOS DE LAVAGEM E ESTÉTICA',
    tipo: 'receita',
    grupo: 'RECEITAS OPERACIONAIS',
    descricao: 'Entradas provenientes de lavagens avulsas e serviços no pátio',
    ativo: true,
  },
  {
    id: 'acc-rec-2',
    codigo: '1.02',
    nome: 'CONTRATOS DE FROTAS / MENSALISTAS',
    tipo: 'receita',
    grupo: 'RECEITAS OPERACIONAIS',
    descricao: 'Recebimentos de faturas e boletos de clientes corporativos',
    ativo: true,
  },
  {
    id: 'acc-rec-3',
    codigo: '1.03',
    nome: 'POLIMENTO, HIGIENIZAÇÃO E EXTRAS',
    tipo: 'receita',
    grupo: 'RECEITAS OPERACIONAIS',
    descricao: 'Serviços especiais de estética e higienização',
    ativo: true,
  },
  {
    id: 'acc-rec-4',
    codigo: '1.04',
    nome: 'OUTRAS RECEITAS / RENDIMENTOS',
    tipo: 'receita',
    grupo: 'RECEITAS FINANCEIRAS',
    descricao: 'Rendimentos bancários, reembolsos e entradas diversas',
    ativo: true,
  },
  {
    id: 'acc-desp-1',
    codigo: '2.01',
    nome: 'PRODUTOS QUÍMICOS E INSUMOS',
    tipo: 'despesa',
    grupo: 'INSUMOS E MATERIAIS',
    descricao: 'Shampoo, cera, desengraxante, pretinho, panos e EPIs',
    ativo: true,
  },
  {
    id: 'acc-desp-2',
    codigo: '2.02',
    nome: 'FOLHA DE PAGAMENTO / DIÁRIAS / COMISSÕES',
    tipo: 'despesa',
    grupo: 'PESSOAL E ENCARGOS',
    descricao: 'Salários, diárias de lavadores, encargos e benefícios',
    ativo: true,
  },
  {
    id: 'acc-desp-3',
    codigo: '2.03',
    nome: 'ALUGUEL DO PÁTIO / CONDOMÍNIO',
    tipo: 'despesa',
    grupo: 'DESPESAS FIXAS',
    descricao: 'Locação do espaço operacional e taxas prediais',
    ativo: true,
  },
  {
    id: 'acc-desp-4',
    codigo: '2.04',
    nome: 'ÁGUA E ESGOTO',
    tipo: 'despesa',
    grupo: 'DESPESAS FIXAS',
    descricao: 'Fatura mensal de abastecimento de água',
    ativo: true,
  },
  {
    id: 'acc-desp-5',
    codigo: '2.05',
    nome: 'ENERGIA ELÉTRICA',
    tipo: 'despesa',
    grupo: 'DESPESAS FIXAS',
    descricao: 'Conta de energia elétrica do pátio e compressores',
    ativo: true,
  },
  {
    id: 'acc-desp-6',
    codigo: '2.06',
    nome: 'MANUTENÇÃO DE EQUIPAMENTOS',
    tipo: 'despesa',
    grupo: 'MANUTENÇÃO',
    descricao: 'Reparos em lavadoras de alta pressão, mangueiras e bombas',
    ativo: true,
  },
  {
    id: 'acc-desp-7',
    codigo: '2.07',
    nome: 'IMPOSTOS, DAS / SIMPLES E TAXAS',
    tipo: 'despesa',
    grupo: 'IMPOSTOS E TAXAS',
    descricao: 'Guias de impostos, alvarás e contabilidade',
    ativo: true,
  },
  {
    id: 'acc-desp-8',
    codigo: '2.08',
    nome: 'TARIFAS BANCÁRIAS E MAQUININHA',
    tipo: 'despesa',
    grupo: 'DESPESAS FINANCEIRAS',
    descricao: 'Tarifas de conta corrente, boletos, PIX e cartão',
    ativo: true,
  },
  {
    id: 'acc-desp-9',
    codigo: '2.09',
    nome: 'COMBUSTÍVEL E DESPESAS GERAIS',
    tipo: 'despesa',
    grupo: 'DESPESAS VARIÁVEIS',
    descricao: 'Deslocamentos, alimentação, internet e materiais de escritório',
    ativo: true,
  },
  {
    id: 'acc-transf-1',
    codigo: '3.01',
    nome: 'TRANSFERÊNCIA ENTRE CONTAS',
    tipo: 'transferencia',
    grupo: 'TRANSFERÊNCIAS BANCÁRIAS',
    descricao: 'Movimentação entre contas bancárias e caixa interno (atualiza saldo sem entrar como receita ou despesa)',
    ativo: true,
  },
];

export const defaultFinancialCustomFields: FinancialCustomField[] = [
  {
    id: 'fld-fornecedor',
    nome: 'Fornecedor / Pagador',
    tipo: 'texto',
    ativo: true,
  },
  {
    id: 'fld-centro-custo',
    nome: 'Centro de Custo',
    tipo: 'texto',
    ativo: true,
  },
];

export const defaultBankAccounts: BankAccount[] = [
  {
    id: 'bank-sicredi',
    nome: 'SICREDI',
    banco: 'SICREDI / 748',
    agencia: '0179',
    numeroConta: '19842-5',
    tipoConta: 'Conta Corrente',
    saldoInicial: 0,
    dataSaldoInicial: '2026-01-01',
    chavePix: '31999795303',
    observacoes: 'CONTA PRINCIPAL DA EMPRESA',
    ativo: true,
  },
  {
    id: 'bank-caixa',
    nome: 'CAIXA INTERNO',
    banco: 'CAIXA FÍSICO (ESPÉCIE)',
    agencia: '',
    numeroConta: 'CAIXA-01',
    tipoConta: 'Caixa Físico',
    saldoInicial: 0,
    dataSaldoInicial: '2026-01-01',
    chavePix: '',
    observacoes: 'CAIXA DE MOVIMENTAÇÃO DIÁRIA NO PÁTIO',
    ativo: true,
  },
];

export const DEMO_LAUNCH_IDS = ['lnc-1', 'lnc-2', 'lnc-3'];
export const DEMO_LAUNCH_OS = ['OS-00101', 'OS-00102', 'OS-00103'];

export interface AppState {
  company: CompanyProfile;
  services: ServiceItem[];
  clients: Client[];
  launches: ServiceLaunch[];
  goals: GoalsConfig;
  accountsPlan: AccountPlanItem[];
  financialEntries: FinancialEntry[];
  financialCustomFields: FinancialCustomField[];
  bankAccounts: BankAccount[];
}

export const loadStoredData = (): AppState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);

      const rawServices = Array.isArray(parsed.services) && parsed.services.length > 0 ? parsed.services : defaultServices;
      const normalizedServices: ServiceItem[] = rawServices.map((s: any) => ({
        ...s,
        codigo: (s.codigo || '').toUpperCase(),
        nome: (s.nome || '').toUpperCase(),
        categoria: normalizeServiceCategory(s.categoria),
        descricao: s.descricao ? (s.descricao || '').toUpperCase() : undefined,
      }));

      // Remove quaisquer lançamentos residuais de demonstração da base local
      const rawLaunches: any[] = Array.isArray(parsed.launches) ? parsed.launches : [];
      const cleanLaunches = rawLaunches
        .filter((l) => !DEMO_LAUNCH_IDS.includes(l?.id) && !DEMO_LAUNCH_OS.includes(l?.numeroOS))
        .map((l: ServiceLaunch) => ({
          ...l,
          numeroOS: (l.numeroOS || '').toUpperCase(),
          clienteNome: (l.clienteNome || '').toUpperCase(),
          clienteCnpj: (l.clienteCnpj || '').toUpperCase(),
          placa: (l.placa || '').toUpperCase(),
          modelo: (l.modelo || '').toUpperCase(),
          responsavel: (l.responsavel || '').toUpperCase(),
          nomeCondutor: (l.nomeCondutor || '').toUpperCase(),
          matriculaCondutor: (l.matriculaCondutor || '').toUpperCase(),
          contratoCentroCusto: (l.contratoCentroCusto || '').toUpperCase(),
          observacoes: (l.observacoes || '').toUpperCase(),
          servicos: Array.isArray(l.servicos)
            ? l.servicos.map((s) => ({
                ...s,
                nome: (s.nome || '').toUpperCase(),
                categoria: resolveLaunchItemCategory(s, normalizedServices),
              }))
            : [],
        }));

      const rawCompany =
        parsed.company && parsed.company.cnpj !== '12.345.678/0001-90'
          ? parsed.company
          : defaultCompanyProfile;
      const normalizedCompany: CompanyProfile = {
        ...rawCompany,
        cnpj: (rawCompany.cnpj || '').toUpperCase(),
        razaoSocial: (rawCompany.razaoSocial || '').toUpperCase(),
        nomeFantasia: (rawCompany.nomeFantasia || '').toUpperCase(),
        email: (rawCompany.email || '').toLowerCase().trim(),
        telefone: (rawCompany.telefone || '').toUpperCase(),
        endereco: (rawCompany.endereco || '').toUpperCase(),
        dadosBancarios: {
          ...rawCompany.dadosBancarios,
          banco: (rawCompany.dadosBancarios?.banco || '').toUpperCase(),
          agencia: (rawCompany.dadosBancarios?.agencia || '').toUpperCase(),
          conta: (rawCompany.dadosBancarios?.conta || '').toUpperCase(),
          tipoConta: (rawCompany.dadosBancarios?.tipoConta || 'CONTA CORRENTE').toUpperCase(),
          chavePix:
            rawCompany.dadosBancarios?.tipoChavePix === 'Email'
              ? (rawCompany.dadosBancarios?.chavePix || '').toLowerCase().trim()
              : (rawCompany.dadosBancarios?.chavePix || '').toUpperCase(),
        },
      };

      const rawClients = Array.isArray(parsed.clients)
        ? parsed.clients.filter((c: any) => !DEMO_CLIENT_CNPJS.includes(c?.cnpj))
        : [];
      const baseClients = rawClients.length > 0 ? rawClients : defaultClients;
      const existingIds = new Set(baseClients.map((c: any) => c.id));
      const existingNames = new Set(baseClients.map((c: any) => (c.nomeFantasia || '').toUpperCase()));
      defaultClients.forEach((dc) => {
        if (!existingIds.has(dc.id) && !existingNames.has(dc.nomeFantasia.toUpperCase())) {
          baseClients.push(dc);
        }
      });

      const normalizedClients: Client[] = baseClients.map((c: any) => ({
        ...c,
        cnpj: (c.cnpj || '').toUpperCase(),
        razaoSocial: (c.razaoSocial || c.nomeFantasia || '').toUpperCase(),
        nomeFantasia: (c.nomeFantasia || c.razaoSocial || '').toUpperCase(),
        email: (c.email || '').toLowerCase().trim(),
        enviarEmail: c.enviarEmail !== false,
        telefone: (c.telefone || '').toUpperCase(),
        endereco: (c.endereco || '').toUpperCase(),
        veiculos: Array.isArray(c.veiculos)
          ? c.veiculos.map((v: any) => ({
              ...v,
              placa: (v.placa || '').toUpperCase(),
              modelo: (v.modelo || '').toUpperCase(),
            }))
          : [],
      }));

      const parsedAccountsPlan: AccountPlanItem[] = Array.isArray(parsed.accountsPlan)
        ? parsed.accountsPlan.map((a: any) => ({
            id: a.id || `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            codigo: (a.codigo || '').toUpperCase(),
            nome: (a.nome || '').toUpperCase(),
            tipo:
              a.tipo === 'receita'
                ? 'receita'
                : a.tipo === 'transferencia'
                ? 'transferencia'
                : 'despesa',
            grupo: (a.grupo || 'GERAL').toUpperCase(),
            descricao: a.descricao || '',
            ativo: a.ativo !== false,
          }))
        : defaultAccountsPlan;

      const defaultTransferAcc = defaultAccountsPlan.find((a) => a.tipo === 'transferencia');
      const rawAccountsPlan: AccountPlanItem[] =
        defaultTransferAcc && !parsedAccountsPlan.some((a) => a.tipo === 'transferencia')
          ? [...parsedAccountsPlan, defaultTransferAcc]
          : parsedAccountsPlan;

      const rawBankAccounts: BankAccount[] = Array.isArray(parsed.bankAccounts)
        ? parsed.bankAccounts.map((b: any) => ({
            id: b.id || `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            nome: (b.nome || 'CONTA BANCÁRIA').toUpperCase(),
            banco: (b.banco || b.nome || '').toUpperCase(),
            agencia: (b.agencia || '').toUpperCase(),
            numeroConta: (b.numeroConta || '').toUpperCase(),
            tipoConta: b.tipoConta || 'Conta Corrente',
            saldoInicial: Number(b.saldoInicial) || 0,
            dataSaldoInicial: b.dataSaldoInicial || '2026-01-01',
            chavePix: b.chavePix || '',
            observacoes: (b.observacoes || '').toUpperCase(),
            ativo: b.ativo !== false,
          }))
        : defaultBankAccounts;

      const rawFinancialEntries: FinancialEntry[] = Array.isArray(parsed.financialEntries)
        ? parsed.financialEntries.map((f: any) => ({
            ...f,
            id: f.id || `fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            data: f.data || new Date().toISOString().slice(0, 10),
            descricao: (f.descricao || '').toUpperCase(),
            tipo:
              f.tipo === 'receita'
                ? 'receita'
                : f.tipo === 'transferencia'
                ? 'transferencia'
                : 'despesa',
            contaId: f.contaId || '',
            contaNome: (f.contaNome || '').toUpperCase(),
            grupo: (f.grupo || '').toUpperCase(),
            valor: Math.abs(Number(f.valor) || 0),
            banco: (f.banco || 'CAIXA').toUpperCase(),
            bancoId: f.bancoId || '',
            bancoDestino: (f.bancoDestino || '').toUpperCase(),
            bancoDestinoId: f.bancoDestinoId || '',
            formaPagamento: (f.formaPagamento || '').toUpperCase(),
            documento: (f.documento || '').toUpperCase(),
            status: f.status === 'Pendente' ? 'Pendente' : 'Conciliado',
            origem: f.origem || 'manual',
            observacoes: (f.observacoes || '').toUpperCase(),
            camposExtras: f.camposExtras && typeof f.camposExtras === 'object' ? f.camposExtras : {},
          }))
        : [];

      const rawCustomFields: FinancialCustomField[] = Array.isArray(parsed.financialCustomFields)
        ? parsed.financialCustomFields
        : defaultFinancialCustomFields;

      const normalizedGoals: GoalsConfig = {
        ...(parsed.goals || defaultGoals),
        calendarConfig: normalizeCalendarConfig(parsed.goals?.calendarConfig),
      };

      const deduped = deduplicateClients(normalizedClients, cleanLaunches);
      const finalLaunches =
        Object.keys(deduped.idRemap).length > 0
          ? cleanLaunches.map((l) =>
              l.clienteId && deduped.idRemap[l.clienteId]
                ? { ...l, clienteId: deduped.idRemap[l.clienteId] }
                : l
            )
          : cleanLaunches;

      const state: AppState = {
        company: normalizedCompany,
        services: normalizedServices,
        clients: deduped.clients,
        launches: finalLaunches,
        goals: normalizedGoals,
        accountsPlan: rawAccountsPlan,
        financialEntries: rawFinancialEntries,
        financialCustomFields: rawCustomFields,
        bankAccounts: rawBankAccounts,
      };

      // Salva o estado normalizado em maiúsculo (exceto e-mails)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

      return state;
    }
  } catch (e) {
    console.error('Erro ao ler localStorage', e);
  }

  return {
    company: defaultCompanyProfile,
    services: defaultServices,
    clients: defaultClients,
    launches: [],
    goals: defaultGoals,
    accountsPlan: defaultAccountsPlan,
    financialEntries: [],
    financialCustomFields: defaultFinancialCustomFields,
    bankAccounts: defaultBankAccounts,
  };
};

export const saveStoredData = (state: AppState) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Erro ao salvar localStorage', e);
  }
};

// Formatadores auxiliares
export const formatCurrency = (val: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val || 0);
};

export const formatDate = (isoStr: string): string => {
  if (!isoStr) return '-';
  try {
    const d = parseLaunchDate(isoStr);
    if (!d) return isoStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return isoStr;
  }
};

export const formatDateTime = (isoStr: string): string => {
  if (!isoStr) return '-';
  try {
    const d = parseLaunchDate(isoStr);
    if (!d) return isoStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hour = String(d.getHours()).padStart(2, '0');
    const minute = String(d.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hour}:${minute}`;
  } catch {
    return isoStr;
  }
};

export const normalizePlate = (val: string): string => {
  return (val || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
};

export const formatPlate = (val: string): string => {
  const clean = normalizePlate(val);
  if (clean.length === 7) {
    // Padrão antigo ABC-1234 ou mercosul ABC1D23
    return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  }
  return clean;
};

export const normalizeClientName = (val: string): string => {
  return (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
};

export interface DeduplicateClientsResult {
  clients: Client[];
  removedIds: string[];
  idRemap: Record<string, string>;
}

/**
 * Unifica eventuais clientes duplicados com o mesmo Nome Fantasia / Razão Social,
 * preservando o cadastro principal (com mais lançamentos / dados completos) e mesclando os veículos.
 */
export const deduplicateClients = (
  clients: Client[],
  launches: ServiceLaunch[] = []
): DeduplicateClientsResult => {
  if (!Array.isArray(clients) || clients.length <= 1) {
    return { clients: clients || [], removedIds: [], idRemap: {} };
  }

  const launchCounts = new Map<string, number>();
  launches.forEach((l) => {
    if (l.clienteId) {
      launchCounts.set(l.clienteId, (launchCounts.get(l.clienteId) || 0) + 1);
    }
  });

  const groups = new Map<string, Client[]>();
  const orderedKeys: string[] = [];

  clients.forEach((c) => {
    const key = normalizeClientName(c.nomeFantasia || c.razaoSocial || '') || c.id;
    if (!groups.has(key)) {
      groups.set(key, []);
      orderedKeys.push(key);
    }
    groups.get(key)!.push(c);
  });

  const resultClients: Client[] = [];
  const removedIds: string[] = [];
  const idRemap: Record<string, string> = {};

  const scoreClient = (c: Client): number => {
    let score = (launchCounts.get(c.id) || 0) * 1000;
    const cleanEmail = (c.email || '').trim();
    if (cleanEmail && cleanEmail.includes('@')) score += 50;
    const digitsCnpj = (c.cnpj || '').replace(/\D/g, '');
    if (digitsCnpj.length >= 11) score += 40;
    if ((c.telefone || '').replace(/\D/g, '').length >= 8) score += 20;
    if ((c.endereco || '').trim().length >= 5) score += 15;
    if (Array.isArray(c.veiculos)) score += c.veiculos.length * 5;
    return score;
  };

  orderedKeys.forEach((key) => {
    const group = groups.get(key)!;
    if (group.length === 1) {
      resultClients.push(group[0]);
      return;
    }

    const sorted = [...group].sort((a, b) => scoreClient(b) - scoreClient(a));
    const primary = sorted[0];
    const duplicates = sorted.slice(1);

    const vehicleMap = new Map<string, { placa: string; modelo: string; cadastradoEm?: string }>();
    const addVehicles = (list?: { placa: string; modelo: string; cadastradoEm?: string }[]) => {
      if (!Array.isArray(list)) return;
      list.forEach((v) => {
        const norm = normalizePlate(v.placa);
        if (norm && !vehicleMap.has(norm)) {
          vehicleMap.set(norm, {
            placa: formatPlate(v.placa).toUpperCase(),
            modelo: (v.modelo || '').toUpperCase(),
            cadastradoEm: v.cadastradoEm,
          });
        }
      });
    };

    addVehicles(primary.veiculos);
    duplicates.forEach((dup) => {
      addVehicles(dup.veiculos);
      removedIds.push(dup.id);
      idRemap[dup.id] = primary.id;
    });

    resultClients.push({
      ...primary,
      veiculos: Array.from(vehicleMap.values()),
    });
  });

  return { clients: resultClients, removedIds, idRemap };
};

export interface PlateConflictInfo {
  client: Client | { id: string; nomeFantasia: string; razaoSocial?: string; cnpj?: string };
  vehicle?: { placa: string; modelo: string };
  origem: 'frota' | 'lancamento';
}

/**
 * Localiza se uma determinada placa já pertence a algum cliente cadastrado ou se já foi lançada em outro cliente.
 * Se currentClientId for fornecido, desconsidera o próprio cliente na checagem.
 */
export const findPlateOwner = (
  plate: string,
  clients: Client[],
  currentClientId?: string,
  launches?: ServiceLaunch[],
  excludeLaunchId?: string
): PlateConflictInfo | null => {
  const norm = normalizePlate(plate);
  if (!norm || norm.length < 4) return null;

  const currentClient = currentClientId
    ? clients.find((c) => c.id === currentClientId)
    : undefined;
  const currentNormName = currentClient
    ? normalizeClientName(currentClient.nomeFantasia || currentClient.razaoSocial || '')
    : '';

  const isSameClient = (otherId?: string, otherName?: string) => {
    if (currentClientId && otherId && otherId === currentClientId) return true;
    if (currentNormName && otherName && normalizeClientName(otherName) === currentNormName) {
      return true;
    }
    return false;
  };

  // 1. Checa se a placa está cadastrada na frota de outro cliente
  for (const c of clients) {
    if (isSameClient(c.id, c.nomeFantasia || c.razaoSocial)) continue;
    if (Array.isArray(c.veiculos)) {
      const v = c.veiculos.find((veh) => normalizePlate(veh.placa) === norm);
      if (v) {
        return { client: c, vehicle: v, origem: 'frota' };
      }
    }
  }

  // 2. Checa se a placa já foi lançada anteriormente em outro cliente (ignora o lançamento atual que está sendo editado)
  if (Array.isArray(launches)) {
    const launchConflict = launches.find(
      (l) =>
        (!excludeLaunchId || l.id !== excludeLaunchId) &&
        normalizePlate(l.placa) === norm &&
        l.clienteId &&
        !isSameClient(l.clienteId, l.clienteNome)
    );
    if (launchConflict) {
      const ownerClient = clients.find((c) => c.id === launchConflict.clienteId);
      return {
        client: ownerClient || {
          id: launchConflict.clienteId,
          nomeFantasia: launchConflict.clienteNome || 'Outro Cliente',
          cnpj: launchConflict.clienteCnpj || '',
        },
        vehicle: {
          placa: launchConflict.placa,
          modelo: launchConflict.modelo,
        },
        origem: 'lancamento',
      };
    }
  }

  return null;
};

export interface DuplicatePlateLaunchInfo {
  scope: 'dia' | 'semana';
  sameDayLaunches: ServiceLaunch[];
  sameWeekLaunches: ServiceLaunch[];
}

/**
 * Verifica se a placa já possui lançamento registrado no mesmo dia civil
 * ou na mesma semana civil da data informada (ignorando excludeLaunchId ao editar).
 */
export const findDuplicatePlateLaunches = (
  plate: string,
  targetDateStr: string,
  launches: ServiceLaunch[] = [],
  excludeLaunchId?: string
): DuplicatePlateLaunchInfo | null => {
  const norm = normalizePlate(plate);
  if (!norm || norm.length < 7 || !Array.isArray(launches) || launches.length === 0) {
    return null;
  }

  const targetDate = parseLaunchDate(targetDateStr) || new Date();
  if (isNaN(targetDate.getTime())) return null;

  const sameDayLaunches: ServiceLaunch[] = [];
  const sameWeekLaunches: ServiceLaunch[] = [];

  launches.forEach((l) => {
    if (excludeLaunchId && l.id === excludeLaunchId) return;
    if (normalizePlate(l.placa) !== norm) return;
    const launchDate = parseLaunchDate(l.dataHora);
    if (!launchDate) return;

    if (isSameDay(launchDate, targetDate)) {
      sameDayLaunches.push(l);
      sameWeekLaunches.push(l);
    } else if (isSameWeek(launchDate, targetDate)) {
      sameWeekLaunches.push(l);
    }
  });

  if (sameWeekLaunches.length === 0) return null;

  const sortByDateDesc = (a: ServiceLaunch, b: ServiceLaunch) => {
    const da = parseLaunchDate(a.dataHora)?.getTime() || 0;
    const db = parseLaunchDate(b.dataHora)?.getTime() || 0;
    return db - da;
  };

  sameDayLaunches.sort(sortByDateDesc);
  sameWeekLaunches.sort(sortByDateDesc);

  return {
    scope: sameDayLaunches.length > 0 ? 'dia' : 'semana',
    sameDayLaunches,
    sameWeekLaunches,
  };
};

export interface FlatVehicleItem {
  placa: string;
  modelo: string;
  cadastradoEm?: string;
  clientId: string;
  clientNome: string;
  clientCnpj: string;
}

/**
 * Extrai todos os veículos de todos os clientes em uma lista plana para consulta e gestão centralizada.
 */
export const getAllRegisteredVehicles = (clients: Client[]): FlatVehicleItem[] => {
  const list: FlatVehicleItem[] = [];
  clients.forEach((c) => {
    if (Array.isArray(c.veiculos)) {
      c.veiculos.forEach((v) => {
        list.push({
          placa: v.placa,
          modelo: v.modelo,
          cadastradoEm: v.cadastradoEm,
          clientId: c.id,
          clientNome: c.nomeFantasia || c.razaoSocial || 'Cliente',
          clientCnpj: c.cnpj || '',
        });
      });
    }
  });
  return list;
};

// Retorna YYYY-MM-DD com base no horário local (evita bug de fuso horário UTC em viradas de dia)
export const getLocalDateString = (d: Date | string = new Date()): string => {
  const dateObj = typeof d === 'string' ? parseLaunchDate(d) || new Date(d) : d;
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Retorna HH:mm com base no horário local (ex: "14:30")
export const getLocalTimeString = (d: Date | string = new Date()): string => {
  const dateObj = typeof d === 'string' ? parseLaunchDate(d) || new Date(d) : d;
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

// Combina data (YYYY-MM-DD) e hora (HH:mm) locais preservando estritamente a data civil informada
export const combineDateTimeToIso = (dateStr: string, timeStr: string): string => {
  if (!dateStr || !dateStr.trim()) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const h = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const sec = String(now.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d}T${h}:${min}:${sec}`;
  }
  const cleanDate = dateStr.trim();
  const time = timeStr && timeStr.trim() ? timeStr.trim() : '12:00';
  const timeParts = time.split(':');
  const h = String(parseInt(timeParts[0] || '12', 10)).padStart(2, '0');
  const min = String(parseInt(timeParts[1] || '0', 10)).padStart(2, '0');
  // Salva no formato local 'YYYY-MM-DDTHH:mm:00' sem conversão UTC que possa deslocar o dia civil
  return `${cleanDate}T${h}:${min}:00`;
};

/**
 * Converte qualquer formato de data de lançamento (ISO, YYYY-MM-DD, DD/MM/YYYY)
 * em um objeto Date seguro no fuso local, garantindo que o dia civil corresponda exatamente à data do serviço.
 */
export const parseLaunchDate = (val: string | Date | undefined | null): Date | null => {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const str = String(val).trim();
  if (!str) return null;

  // Se a string possui sufixo UTC 'Z' ou offset (+/-HH:mm), significa que foi salva como UTC absoluto.
  // Nesse caso, new Date(str) converte para a data e hora LOCAL real em que o usuário a registrou.
  if (str.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(str)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return d;
    }
  }

  // Formato ISO local (YYYY-MM-DDTHH:mm:ss ou YYYY-MM-DD)
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    const hour = isoMatch[4] ? parseInt(isoMatch[4], 10) : 12;
    const minute = isoMatch[5] ? parseInt(isoMatch[5], 10) : 0;
    const second = isoMatch[6] ? parseInt(isoMatch[6], 10) : 0;
    return new Date(year, month, day, hour, minute, second);
  }

  // Formato Brasileiro DD/MM/YYYY
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const month = parseInt(brMatch[2], 10) - 1;
    const year = parseInt(brMatch[3], 10);
    const hour = brMatch[4] ? parseInt(brMatch[4], 10) : 12;
    const minute = brMatch[5] ? parseInt(brMatch[5], 10) : 0;
    return new Date(year, month, day, hour, minute, 0);
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
};

/**
 * Garante que o valor total de um lançamento seja sempre um número válido,
 * prevenindo NaN por dados vindos como string ou vazios
 */
export const getLaunchValue = (l: ServiceLaunch): number => {
  if (typeof l.valorTotal === 'number' && !isNaN(l.valorTotal)) {
    return l.valorTotal;
  }
  if (typeof l.valorTotal === 'string') {
    const cleanStr = String(l.valorTotal).replace('R$', '').replace(/\s/g, '').replace(',', '.');
    const parsed = parseFloat(cleanStr);
    if (!isNaN(parsed)) return parsed;
  }
  if (Array.isArray(l.servicos) && l.servicos.length > 0) {
    return l.servicos.reduce((acc, s) => {
      const sub = Number(s.subtotal) || (Number(s.preco) || 0) * (Number(s.quantidade) || 1);
      return acc + (isNaN(sub) ? 0 : sub);
    }, 0);
  }
  return 0;
};

/**
 * Verifica se duas datas correspondem ao mesmo dia civil (ano, mês e dia)
 */
export const isSameDay = (d1: Date, d2: Date = new Date()): boolean => {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
};

/**
 * Retorna o intervalo da semana (Segunda-feira 00:00 até Domingo 23:59)
 */
export const getWeekRange = (baseDate: Date = new Date()) => {
  const day = baseDate.getDay(); // 0 = Domingo, 1 = Segunda...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + diffToMonday, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  return { start, end };
};

/**
 * Verifica se a data pertence à mesma semana civil
 */
export const isSameWeek = (d: Date, baseDate: Date = new Date()): boolean => {
  const { start, end } = getWeekRange(baseDate);
  const time = d.getTime();
  return time >= start.getTime() && time <= end.getTime();
};

/**
 * Verifica se a data pertence ao mesmo mês civil
 */
export const isSameMonth = (d1: Date, d2: Date = new Date()): boolean => {
  return d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth();
};

export interface LaunchMetrics {
  totalHoje: number;
  qtdHoje: number;
  pctDia: number;
  totalSemana: number;
  qtdSemana: number;
  pctSemana: number;
  totalMes: number;
  qtdMes: number;
  pctMes: number;
  totalGeral: number;
  qtdGeral: number;
  ticketMedioHoje: number;
  ticketMedioSemana: number;
  ticketMedioMes: number;
  taxaAssinatura: number;
  last7Days: Array<{
    dateStr: string;
    dayLabel: string;
    shortDate: string;
    total: number;
    count: number;
    isToday: boolean;
  }>;
  topServices: Array<{
    id: string;
    nome: string;
    quantidade: number;
    total: number;
  }>;
  topClients: Array<{
    nome: string;
    quantidade: number;
    total: number;
  }>;
  todayLaunches: ServiceLaunch[];
  weekLaunches: ServiceLaunch[];
  effectiveGoals: EffectiveGoalsSnapshot;
}

/**
 * Motor centralizado e à prova de falhas para cálculo de metas e métricas do Dashboard
 */
export const calculateLaunchMetrics = (
  launches: ServiceLaunch[],
  goals: GoalsConfig,
  referenceDate: Date = new Date()
): LaunchMetrics => {
  const now = referenceDate;
  const { start: weekStart, end: weekEnd } = getWeekRange(now);

  let totalHoje = 0;
  let qtdHoje = 0;
  let totalSemana = 0;
  let qtdSemana = 0;
  let totalMes = 0;
  let qtdMes = 0;
  let totalGeral = 0;
  let qtdGeral = 0;
  let assinados = 0;

  const todayLaunches: ServiceLaunch[] = [];
  const weekLaunches: ServiceLaunch[] = [];

  // Mapeamento dos últimos 7 dias (do 6º dia atrás até hoje)
  const daysMap = new Map<string, { date: Date; total: number; count: number; isToday: boolean }>();
  for (let i = 6; i >= 0; i--) {
    const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12, 0, 0);
    const key = `${dayDate.getFullYear()}-${String(dayDate.getMonth() + 1).padStart(2, '0')}-${String(dayDate.getDate()).padStart(2, '0')}`;
    daysMap.set(key, {
      date: dayDate,
      total: 0,
      count: 0,
      isToday: i === 0,
    });
  }

  // Agrupamentos de serviços e clientes
  const serviceStats = new Map<string, { id: string; nome: string; quantidade: number; total: number }>();
  const clientStats = new Map<string, { nome: string; quantidade: number; total: number }>();

  launches.forEach((l) => {
    const val = getLaunchValue(l);
    totalGeral += val;
    qtdGeral += 1;

    if (l.assinatura && l.assinatura.trim().length > 10) {
      assinados += 1;
    }

    const lDate = parseLaunchDate(l.dataHora);
    if (!lDate) return;

    // Acumula estatísticas por cliente
    const cName = l.clienteNome || 'Cliente Geral';
    const cCurr = clientStats.get(cName) || { nome: cName, quantidade: 0, total: 0 };
    cCurr.quantidade += 1;
    cCurr.total += val;
    clientStats.set(cName, cCurr);

    // Acumula estatísticas por serviço
    if (Array.isArray(l.servicos)) {
      l.servicos.forEach((s) => {
        const sId = s.serviceId || s.nome;
        const sCurr = serviceStats.get(sId) || {
          id: sId,
          nome: s.nome,
          quantidade: 0,
          total: 0,
        };
        const sSub = Number(s.subtotal) || (Number(s.preco) || 0) * (Number(s.quantidade) || 1);
        sCurr.quantidade += Number(s.quantidade) || 1;
        sCurr.total += isNaN(sSub) ? 0 : sSub;
        serviceStats.set(sId, sCurr);
      });
    }

    // HOJE
    if (isSameDay(lDate, now)) {
      totalHoje += val;
      qtdHoje += 1;
      todayLaunches.push(l);
    }

    // ESTA SEMANA (Segunda a Domingo)
    const lTime = lDate.getTime();
    if (lTime >= weekStart.getTime() && lTime <= weekEnd.getTime()) {
      totalSemana += val;
      qtdSemana += 1;
      weekLaunches.push(l);
    }

    // ESTE MÊS
    if (isSameMonth(lDate, now)) {
      totalMes += val;
      qtdMes += 1;
    }

    // Últimos 7 dias
    const dayKey = `${lDate.getFullYear()}-${String(lDate.getMonth() + 1).padStart(2, '0')}-${String(lDate.getDate()).padStart(2, '0')}`;
    if (daysMap.has(dayKey)) {
      const entry = daysMap.get(dayKey)!;
      entry.total += val;
      entry.count += 1;
    }
  });

  const effectiveGoals = getEffectiveGoalsForDate(goals, now);

  const getPct = (actual: number, target: number) => {
    if (!target || target <= 0) return actual > 0 ? 100 : 0;
    return Math.min(100, Math.round((actual / target) * 100));
  };

  const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const last7Days = Array.from(daysMap.entries()).map(([key, item]) => {
    const dayOfWeek = item.date.getDay();
    const dayLabel = dayNames[dayOfWeek];
    const shortDate = `${String(item.date.getDate()).padStart(2, '0')}/${String(item.date.getMonth() + 1).padStart(2, '0')}`;
    return {
      dateStr: key,
      dayLabel,
      shortDate,
      total: item.total,
      count: item.count,
      isToday: item.isToday,
    };
  });

  const topServices = Array.from(serviceStats.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  const topClients = Array.from(clientStats.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  return {
    totalHoje,
    qtdHoje,
    pctDia: getPct(totalHoje, effectiveGoals.metaDiaria),
    totalSemana,
    qtdSemana,
    pctSemana: getPct(totalSemana, effectiveGoals.metaSemanal),
    totalMes,
    qtdMes,
    pctMes: getPct(totalMes, effectiveGoals.metaMensal),
    totalGeral,
    qtdGeral,
    ticketMedioHoje: qtdHoje > 0 ? totalHoje / qtdHoje : 0,
    ticketMedioSemana: qtdSemana > 0 ? totalSemana / qtdSemana : 0,
    ticketMedioMes: qtdMes > 0 ? totalMes / qtdMes : 0,
    taxaAssinatura: qtdGeral > 0 ? Math.round((assinados / qtdGeral) * 100) : 100,
    last7Days,
    topServices,
    topClients,
    todayLaunches,
    weekLaunches,
    effectiveGoals,
  };
};


