// Catálogos e valores padrão do app.
export const APP_VERSION = '1.0.0';

export const SERVICE_TYPES = [
  { id: 'preventiva', label: 'Manutenção preventiva', short: 'Preventiva', icon: 'calendar' },
  { id: 'corretiva', label: 'Manutenção corretiva', short: 'Corretiva', icon: 'wrench' },
  { id: 'higienizacao', label: 'Higienização / limpeza', short: 'Higienização', icon: 'droplet' },
  { id: 'instalacao', label: 'Instalação', short: 'Instalação', icon: 'ac' },
  { id: 'desinstalacao', label: 'Desinstalação', short: 'Desinstalação', icon: 'package' },
  { id: 'visita', label: 'Visita técnica / orçamento', short: 'Visita técnica', icon: 'search' },
  { id: 'outro', label: 'Outro serviço', short: 'Outro', icon: 'file' },
];
const typeOf = id => SERVICE_TYPES.find(t => t.id === id) || SERVICE_TYPES[SERVICE_TYPES.length - 1];
export const typeLabel = id => typeOf(id).label;
export const typeShort = id => typeOf(id).short;
export const typeIcon = id => typeOf(id).icon;

// Tipos de serviço que reiniciam a contagem da próxima manutenção do equipamento.
export const RESETS_SCHEDULE = ['preventiva', 'higienizacao', 'instalacao'];

export const STATUSES = [
  { id: 'aberta', label: 'Aberta' },
  { id: 'andamento', label: 'Em andamento' },
  { id: 'aguardando', label: 'Aguardando peças' },
  { id: 'concluida', label: 'Concluída' },
  { id: 'cancelada', label: 'Cancelada' },
];
export const statusLabel = id => (STATUSES.find(s => s.id === id) || STATUSES[0]).label;
export const OPEN_STATUSES = ['aberta', 'andamento', 'aguardando'];

export const CHECK_STATES = [
  { id: 'ok', label: 'OK', long: 'Conforme' },
  { id: 'nc', label: 'NC', long: 'Não conforme' },
  { id: 'na', label: 'N/A', long: 'Não se aplica' },
];

export const DEFAULT_TEMPLATES = {
  preventiva: [
    'Limpeza dos filtros de ar',
    'Limpeza da serpentina da evaporadora',
    'Limpeza da bandeja e desobstrução do dreno',
    'Aplicação de bactericida / higienização',
    'Verificação da turbina e do motor do ventilador',
    'Verificação de ruídos e vibrações anormais',
    'Teste do controle remoto e do termostato',
    'Limpeza da serpentina da condensadora',
    'Verificação do ventilador da condensadora',
    'Verificação de vazamentos de fluido refrigerante',
    'Verificação do isolamento térmico da tubulação',
    'Reaperto das conexões elétricas',
    'Verificação de capacitor e contatora',
    'Verificação do aterramento',
    'Medição de tensão e corrente',
    'Medição das temperaturas de retorno e insuflamento',
    'Verificação das pressões de trabalho',
    'Teste de funcionamento geral',
  ],
  corretiva: [
    'Diagnóstico do defeito relatado',
    'Verificação da alimentação elétrica',
    'Verificação de componentes elétricos (capacitor, placa, sensores)',
    'Verificação de vazamentos',
    'Substituição ou reparo de componentes',
    'Teste de funcionamento após o reparo',
  ],
  higienizacao: [
    'Desmontagem das carenagens e filtros',
    'Limpeza dos filtros de ar',
    'Lavagem da serpentina da evaporadora',
    'Limpeza da turbina (ventilador)',
    'Limpeza da bandeja e desobstrução do dreno',
    'Aplicação de bactericida',
    'Limpeza da serpentina da condensadora',
    'Remontagem e teste de funcionamento',
  ],
  instalacao: [
    'Fixação e nivelamento da evaporadora',
    'Fixação da condensadora (suporte ou base)',
    'Passagem e isolamento da tubulação',
    'Instalação do dreno com caimento adequado',
    'Teste de estanqueidade com nitrogênio',
    'Vácuo no sistema',
    'Abertura das válvulas e carga complementar de fluido',
    'Ligação elétrica com disjuntor dedicado',
    'Verificação do aterramento',
    'Teste de funcionamento',
    'Orientações de uso ao cliente',
  ],
  desinstalacao: [
    'Recolhimento do fluido refrigerante na condensadora',
    'Desligamento e desconexão elétrica',
    'Remoção da tubulação',
    'Retirada da evaporadora e da condensadora',
    'Vedação das conexões',
    'Acabamento e limpeza do local',
  ],
  visita: [
    'Avaliação do local e do equipamento',
    'Levantamento das necessidades do cliente',
    'Registro fotográfico',
  ],
  outro: [],
};

export const EQUIP_KINDS = [
  'Split hi-wall', 'Split piso-teto', 'Split cassete', 'Split duto (built-in)', 'Multi-split',
  'Janela (ACJ)', 'Portátil', 'VRF / VRV', 'Self-contained', 'Fan-coil', 'Chiller', 'Outro',
];
export const BRANDS = [
  'Agratto', 'Carrier', 'Consul', 'Daikin', 'Electrolux', 'Elgin', 'Fujitsu', 'Gree', 'Hisense',
  'Hitachi', 'Komeco', 'LG', 'Midea', 'Philco', 'Samsung', 'Springer Midea', 'TCL', 'Trane', 'York',
];
export const BTUS = ['7.000', '9.000', '12.000', '18.000', '22.000', '24.000', '30.000', '36.000', '48.000', '57.000', '60.000'];
export const GASES = ['R-410A', 'R-32', 'R-22', 'R-134a', 'R-407C', 'R-290', 'Outro'];
export const TECHS = ['Inverter', 'Convencional (on/off)'];
export const VOLTAGES = ['127 V', '220 V', '220 V trifásico', '380 V'];
export const PERIODS = [
  { m: 0, label: 'Sem lembrete' },
  { m: 1, label: 'Mensal' },
  { m: 2, label: 'Bimestral' },
  { m: 3, label: 'Trimestral' },
  { m: 6, label: 'Semestral' },
  { m: 12, label: 'Anual' },
];
export const periodLabel = m => (PERIODS.find(p => p.m === Number(m)) || PERIODS[0]).label;

export const MEASURES = [
  { k: 'ret', label: 'Temp. de retorno', unit: '°C' },
  { k: 'ins', label: 'Temp. de insuflamento', unit: '°C' },
  { k: 'ext', label: 'Temp. externa', unit: '°C' },
  { k: 'suc', label: 'Pressão de sucção', unit: 'psi' },
  { k: 'des', label: 'Pressão de descarga', unit: 'psi' },
  { k: 'cur', label: 'Corrente', unit: 'A' },
  { k: 'vol', label: 'Tensão', unit: 'V' },
];

export const PAYMENTS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência', 'A combinar', 'Contrato / mensalidade'];

export const PHOTO_TAGS = [
  { id: 'antes', label: 'Antes' },
  { id: 'depois', label: 'Depois' },
  { id: 'geral', label: 'Geral' },
];
export const tagLabel = id => (PHOTO_TAGS.find(t => t.id === id) || PHOTO_TAGS[2]).label;

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

export function equipTitle(e) {
  if (!e) return 'Equipamento';
  const btu = e.btu ? `${e.btu}${/btu/i.test(e.btu) ? '' : ' BTU/h'}` : '';
  return [e.kind || 'Equipamento', btu].filter(Boolean).join(' · ');
}
export function equipSub(e) {
  if (!e) return '';
  return [e.location, [e.brand, e.model].filter(Boolean).join(' '), e.gas].filter(Boolean).join(' · ');
}

export const REPORT_COLORS =['#0A5E8C', '#1F4E79', '#0F7B6C', '#B85A27', '#8E2C48', '#3A3F44'];

export function defaultSettings() {
  return {
    company: { name: '', doc: '', phone: '', email: '', address: '', logo: '' },
    tech: { name: '', reg: '', sign: '' },
    nextNumber: 1,
    warrantyDays: 90,
    color: '#0A5E8C',
    terms: 'A garantia cobre o serviço executado pelo prazo indicado nesta OS, contado da data do atendimento. Não cobre mau uso, falta de manutenção periódica, oscilações da rede elétrica ou peças não fornecidas pela empresa.',
    templates: JSON.parse(JSON.stringify(DEFAULT_TEMPLATES)),
    lastBackup: '',
    demoCompany: false,
  };
}
