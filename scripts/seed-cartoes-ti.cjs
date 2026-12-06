/**
 * Script de Seed Manual: Demandas de Equipe de TI para o Sistema SGDI (Cloud Firestore / Firebase Admin)
 *
 * Popula cartões no Cloud Firestore representando uma equipe de TI completa:
 * - Infraestrutura Cloud & Kubernetes
 * - Segurança da Informação & SOC
 * - Engenharia de Software & APIs
 * - Banco de Dados & DBA
 * - DevOps & Automação CI/CD
 *
 * Requisitos de execução:
 * - Configure `api_sgdi/.env` (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY),
 *   OU `GOOGLE_APPLICATION_CREDENTIALS`, OU `FIRESTORE_EMULATOR_HOST=127.0.0.1:8081`.
 * - Opcional: `SEED_USER_ID=<uid>` para vincular todas as demandas a um usuário Firebase Auth específico.
 */

const { inicializarFirestoreAdmin, limparColecao } = require('./_firebase-admin.cjs');

function formatarDataIso(diasAtrasOuFrente) {
  const d = new Date();
  d.setDate(d.getDate() + diasAtrasOuFrente);
  return d.toISOString().split('T')[0];
}

function dataIsoTimestamp(diasAtras) {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  return d.toISOString();
}

const USUARIOS_PADRAO = [
  {
    uid: 'demo-uid-enio',
    nome_completo: 'ENIO NETO',
    iniciais: 'EN',
    email: 'enio.neto@empresa.com',
    funcao: 'Administrador',
  },
  {
    uid: 'demo-uid-augusto',
    nome_completo: 'Augusto Wolfart Altmayer',
    iniciais: 'AU',
    email: 'augusto.altmayer@empresa.com',
    funcao: 'Membro',
  },
  {
    uid: 'demo-uid-luiz',
    nome_completo: 'LUIZ APPELT WELLER',
    iniciais: 'LA',
    email: 'luiz.appelt@empresa.com',
    funcao: 'Membro',
  },
  {
    uid: 'demo-uid-ricardo',
    nome_completo: 'Ricardo Drews',
    iniciais: 'RD',
    email: 'ricardo.drews@empresa.com',
    funcao: 'Membro',
  },
];

async function obterOuCriarUsuarios(db) {
  const snap = await db.collection('usuarios').get();
  if (!snap.empty) {
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  console.log('ℹ️  Nenhum membro encontrado em `usuarios`. Criando perfis de demonstração...');
  const agora = new Date().toISOString();
  const batch = db.batch();
  const criados = [];

  for (const u of USUARIOS_PADRAO) {
    const docRef = db.collection('usuarios').doc(u.uid);
    const payload = {
      id_usuario: u.uid,
      nome_completo: u.nome_completo,
      iniciais: u.iniciais,
      email: u.email,
      funcao: u.funcao,
      status: 'active',
      tema: 'dark',
      url_avatar: null,
      convidado_em: null,
      criado_em: agora,
      atualizado_em: agora,
    };
    batch.set(docRef, payload);
    criados.push({ id: u.uid, ...payload });
  }

  await batch.commit();
  return criados;
}

async function rodarSeed() {
  console.log('🚀 [Seed TI] Inicializando conexão com Cloud Firestore (Firebase Admin)...');
  const db = inicializarFirestoreAdmin();

  // 1. Obter membros reais cadastrados na coleção 'usuarios' (ou criar padrão em ambiente vazio)
  const usuarios = await obterOuCriarUsuarios(db);

  console.log(`📋 Membros disponíveis no sistema (${usuarios.length}):`);
  usuarios.forEach((u) => console.log(`   - #${u.id} ${u.nome_completo} (${u.email})`));

  const seedUserOverride = (process.env.SEED_USER_ID || '').trim();
  const uEnio = String(usuarios.find((u) => u.nome_completo?.toLowerCase().includes('enio'))?.id || usuarios[0].id);
  const uAugusto = String(usuarios.find((u) => u.nome_completo?.toLowerCase().includes('augusto'))?.id || usuarios[1 % usuarios.length].id);
  const uLuiz = String(usuarios.find((u) => u.nome_completo?.toLowerCase().includes('luiz'))?.id || usuarios[2 % usuarios.length].id);
  const uRicardo = String(usuarios.find((u) => u.nome_completo?.toLowerCase().includes('ricardo'))?.id || usuarios[3 % usuarios.length].id);

  const authEnio = seedUserOverride || usuarios.find((u) => String(u.id) === uEnio)?.id_usuario || uEnio;
  const authAugusto = seedUserOverride || usuarios.find((u) => String(u.id) === uAugusto)?.id_usuario || uAugusto;

  // 2. Limpeza prévia de coleções para seed consistente
  console.log('\n🧹 Limpando cartões e dados anteriores no Firestore...');
  await limparColecao(db, 'comentarios');
  await limparColecao(db, 'itens_checklist');
  await limparColecao(db, 'checklists');
  await limparColecao(db, 'cartoes');
  console.log('✅ Base pronta para inserção.');

  // 3. Catálogo de Demandas de TI Realistas e Distintas (Contrato Canônico #9)
  const demandasTI = [
    // ── CONCLUÍDAS ──
    {
      titulo: 'Migração do Cluster Kubernetes para v1.30 e Upgrade dos Worker Nodes (Infra/Cloud)',
      descricao:
        'Execução da janela de manutenção programada no cluster EKS de produção: atualização control plane, rolling update dos node groups sem downtime nas APIs e revalidação dos ingress controllers NGINX.',
      coluna: 'done',
      prioridade: 'high',
      id_usuario: authEnio,
      ids_responsaveis: [uEnio, uAugusto],
      data_vencimento: formatarDataIso(-4),
      criado_em: dataIsoTimestamp(12),
      posicao: 0,
      complexidade: 'high',
    },
    {
      titulo: 'Implementação do Gateway de Pagamento PIX e Webhooks com Assinatura mTLS (Software)',
      descricao:
        'Desenvolvimento da integração bancária com protocolo Open Finance e certificação mTLS. Implementação de fila no RabbitMQ com política de retry para eventos com falha de conexão.',
      coluna: 'done',
      prioridade: 'medium',
      id_usuario: authAugusto,
      ids_responsaveis: [uLuiz],
      data_vencimento: formatarDataIso(-2),
      criado_em: dataIsoTimestamp(7),
      posicao: 1,
      complexidade: 'medium',
    },
    {
      titulo: 'Patch de Segurança do OpenSSL e Renovação do Certificado Wildcard (Segurança/Infra)',
      descricao:
        'Mitigação de vulnerabilidade crítica no módulo de criptografia dos servidores web e emissão de novo certificado TLS 1.3 Wildcard com cipher suites aprovadas pelo time de Cyber Security.',
      coluna: 'done',
      prioridade: 'high',
      id_usuario: authEnio,
      ids_responsaveis: [uRicardo],
      data_vencimento: formatarDataIso(-6),
      criado_em: dataIsoTimestamp(8),
      posicao: 2,
      complexidade: 'high',
    },
    {
      titulo: 'Ajuste de Conexões do Pool HikariCP no Microsserviço de Faturamento (Software/DBA)',
      descricao:
        'Identificação de leak de conexões inativas no pool do backend Java Spring Boot. Ajuste de timeout para 30s e reconfiguração do tamanho máximo do pool no banco de dados.',
      coluna: 'done',
      prioridade: 'low',
      id_usuario: authAugusto,
      ids_responsaveis: [uAugusto],
      data_vencimento: null,
      criado_em: dataIsoTimestamp(3),
      posicao: 3,
      complexidade: 'low',
    },

    // ── DEMANDAS CRÍTICAS (<= 3 dias) ──
    {
      titulo: 'Troca de Chaves Criptográficas da API de Produção do Banco Central (Segurança)',
      descricao:
        'Substituição obrigatória das credenciais de produção no cofre HashiCorp Vault e sincronização com os secrets das aplicações antes da expiração do certificado parceiro.',
      coluna: 'in-progress',
      prioridade: 'high',
      id_usuario: authAugusto,
      ids_responsaveis: [uEnio],
      data_vencimento: formatarDataIso(0),
      criado_em: dataIsoTimestamp(4),
      posicao: 0,
      complexidade: 'high',
    },
    {
      titulo: 'Envio do Relatório Mensal de Conformidade LGPD e Auditoria de Acessos (Compliance)',
      descricao:
        'Extração dos logs de auditoria do SIEM (Wazuh/Splunk), consolidação dos relatórios de privilégios de acesso e validação técnica junto ao DPO da companhia.',
      coluna: 'todo',
      prioridade: 'high',
      id_usuario: authEnio,
      ids_responsaveis: [uAugusto],
      data_vencimento: formatarDataIso(1),
      criado_em: dataIsoTimestamp(2),
      posicao: 0,
      complexidade: 'high',
    },
    {
      titulo: 'Remediação de Falha de Buffer Overflow no WAF Cloudflare (Infra/Redes)',
      descricao:
        'Ajuste das regras do Web Application Firewall e ativação de rate limiting nos endpoints públicos de login para mitigar tentativa de credencial stuffing.',
      coluna: 'in-progress',
      prioridade: 'medium',
      id_usuario: authEnio,
      data_vencimento: formatarDataIso(2),
      criado_em: dataIsoTimestamp(3),
      ids_responsaveis: [uLuiz, uRicardo],
      posicao: 1,
      complexidade: 'medium',
    },
    {
      titulo: 'Homologação do Teste de Restauração de Disaster Recovery em Staging (Infra/DBA)',
      descricao:
        'Simulação completa de falha no data center primário e restore dos snapshots criptografados no Cloud Storage com validação de RTO e RPO.',
      coluna: 'todo',
      prioridade: 'medium',
      id_usuario: authAugusto,
      data_vencimento: formatarDataIso(3),
      criado_em: dataIsoTimestamp(1),
      ids_responsaveis: [],
      posicao: 1,
      complexidade: 'medium',
    },

    // ── DEMANDAS ATRASADAS ──
    {
      titulo: 'Entrega do Módulo de Exportação Assíncrona de Extratos em PDF/XLSX (Software)',
      descricao:
        'Processamento em background via worker BullMQ com envio de notificação por e-mail e push notification quando o arquivo compactado estiver pronto para download.',
      coluna: 'in-progress',
      prioridade: 'high',
      id_usuario: authAugusto,
      ids_responsaveis: [uLuiz],
      data_vencimento: formatarDataIso(-3),
      criado_em: dataIsoTimestamp(9),
      posicao: 2,
      complexidade: 'high',
    },
    {
      titulo: 'Implementação de Política de Retenção de Logs no ElasticSearch / OpenSearch (DevOps)',
      descricao:
        'Configuração de Index Lifecycle Management (ILM) para expurgar automaticamente índices de logs com mais de 90 dias e desafogar o armazenamento dos discos NVMe.',
      coluna: 'todo',
      prioridade: 'medium',
      id_usuario: authEnio,
      ids_responsaveis: [uRicardo],
      data_vencimento: formatarDataIso(-2),
      criado_em: dataIsoTimestamp(6),
      posicao: 2,
      complexidade: 'medium',
    },
    {
      titulo: 'Revisão dos Grupos de Segurança e Portas SSH Expostas na AWS VPC (Segurança)',
      descricao:
        'Identificar security groups com abertura para 0.0.0.0/0 nas portas administrativas e migrar o acesso para AWS Systems Manager Session Manager (SSM) sem IP público.',
      coluna: 'todo',
      prioridade: 'high',
      id_usuario: authEnio,
      data_vencimento: formatarDataIso(-1),
      criado_em: dataIsoTimestamp(5),
      ids_responsaveis: [],
      posicao: 3,
      complexidade: 'high',
    },

    // ── DEMANDAS ABERTAS COM PRAZOS REGULARES ──
    {
      titulo: 'Refatoração da Arquitetura de Cache com Redis Cluster e Invalidação por Tags (Software)',
      descricao:
        'Substituição do cache local em memória por Redis distribuído para suporte a múltiplas réplicas do backend, reduzindo leituras repetidas em 75%.',
      coluna: 'in-progress',
      prioridade: 'medium',
      id_usuario: authEnio,
      ids_responsaveis: [uEnio],
      data_vencimento: formatarDataIso(12),
      criado_em: dataIsoTimestamp(3),
      posicao: 3,
      complexidade: 'medium',
    },
    {
      titulo: 'Criação de Dashboards de Observabilidade no Grafana com Métricas de Negócio (DevOps)',
      descricao:
        'Configuração de painéis em tempo real monitorando taxa de conversão, erros 5xx de HTTP, latência p99 e taxa de consumo de memória dos microsserviços via Prometheus.',
      coluna: 'todo',
      prioridade: 'low',
      id_usuario: authAugusto,
      ids_responsaveis: [uAugusto],
      data_vencimento: formatarDataIso(20),
      criado_em: dataIsoTimestamp(2),
      posicao: 4,
      complexidade: 'low',
    },
    {
      titulo: 'Treinamento de Phishing Simulado e Conscientização em Segurança da Informação (SOC)',
      descricao:
        'Envio de campanha controlada de conscientização para os colaboradores e tabulação dos dados de cliques em links suspeitos para plano de capacitação anual.',
      coluna: 'todo',
      prioridade: 'low',
      id_usuario: authEnio,
      data_vencimento: formatarDataIso(28),
      criado_em: dataIsoTimestamp(1),
      ids_responsaveis: [uRicardo],
      posicao: 5,
      complexidade: 'low',
    },

    // ── DEMANDA CANCELADA ──
    {
      titulo: '[Cancelada] Migração para Provedor de Mensageria Legado via RabbitMQ On-Premise',
      descricao:
        'Demanda cancelada após deliberação do comitê de arquitetura que optou pela continuidade no serviço gerenciado em nuvem (Amazon SQS/SNS).',
      coluna: 'done',
      prioridade: 'low',
      id_usuario: authAugusto,
      data_vencimento: null,
      criado_em: dataIsoTimestamp(18),
      ids_responsaveis: [],
      posicao: 4,
      complexidade: 'low',
    },
  ];

  console.log(`\n📦 Inserindo ${demandasTI.length} cartões de TI no Cloud Firestore...`);

  const batch = db.batch();
  const agora = new Date().toISOString();

  for (const d of demandasTI) {
    const docRef = db.collection('cartoes').doc();
    batch.set(docRef, {
      id_usuario: d.id_usuario || authEnio,
      titulo: d.titulo,
      descricao: d.descricao,
      coluna: d.coluna,
      prioridade: d.prioridade,
      data_vencimento: d.data_vencimento,
      posicao: d.posicao,
      ids_responsaveis: Array.isArray(d.ids_responsaveis) ? d.ids_responsaveis : [],
      complexidade: d.complexidade || 'medium',
      origem: 'manual',
      criado_em: d.criado_em,
      atualizado_em: agora,
    });
  }

  await batch.commit();

  console.log(`✅ Sucesso! ${demandasTI.length} cartões criados no Firestore.`);
  console.log('\n🎉 [Seed TI Finalizada com Sucesso]');
  console.log('--------------------------------------------------');
  console.log('• Concluídas: 4 demandas');
  console.log('• Críticas com prazo curto (<= 3d): 4 demandas');
  console.log('• Atrasadas: 3 demandas');
  console.log('• Sem responsável fora do SLA: 2 demandas');
  console.log('• Cancelada: 1 demanda');
  console.log('--------------------------------------------------\n');
}

rodarSeed().catch((err) => {
  console.error('❌ Erro inesperado na seed:', err);
  process.exitCode = 1;
});
