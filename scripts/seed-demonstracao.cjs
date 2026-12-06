/**
 * Script de Seed de Demonstração: Cartões, Checklists, Itens e Comentários (Cloud Firestore / Firebase Admin)
 *
 * Requisitos de execução:
 * - Configure `api_sgdi/.env` (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY),
 *   OU `GOOGLE_APPLICATION_CREDENTIALS`, OU `FIRESTORE_EMULATOR_HOST=127.0.0.1:8081`.
 * - Opcional: `SEED_USER_ID=<uid>` para vincular todos os documentos a um usuário Firebase Auth específico.
 */

const { inicializarFirestoreAdmin, limparColecao } = require('./_firebase-admin.cjs');

async function seed() {
  console.log('🚀 [Seed Demo] Conectando ao Cloud Firestore via Firebase Admin...');
  const db = inicializarFirestoreAdmin();

  const seedUserOverride = (process.env.SEED_USER_ID || '').trim();
  const usuariosSnap = await db.collection('usuarios').get();
  const usuarios = usuariosSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

  const uidPadrao =
    seedUserOverride ||
    usuarios[0]?.id_usuario ||
    usuarios[0]?.id ||
    'demo-uid-enio';

  const USER_ENIO = seedUserOverride || usuarios.find((u) => u.nome_completo?.toLowerCase().includes('enio'))?.id_usuario || uidPadrao;
  const USER_AUGUSTO = seedUserOverride || usuarios.find((u) => u.nome_completo?.toLowerCase().includes('augusto'))?.id_usuario || uidPadrao;
  const USER_LUIZ = seedUserOverride || usuarios.find((u) => u.nome_completo?.toLowerCase().includes('luiz'))?.id_usuario || uidPadrao;
  const USER_RICARDO = seedUserOverride || usuarios.find((u) => u.nome_completo?.toLowerCase().includes('ricardo'))?.id_usuario || uidPadrao;

  console.log('🧹 Iniciando limpeza dos cartões e dados anteriores...');
  await limparColecao(db, 'comentarios');
  await limparColecao(db, 'itens_checklist');
  await limparColecao(db, 'checklists');
  await limparColecao(db, 'cartoes');
  console.log('✅ Dados anteriores limpos com sucesso.');

  const agora = new Date().toISOString();

  // 1. Inserir os novos cartões de TI (Software & Infra)
  const cartoesParaInserir = [
    {
      titulo: 'Migração do Cluster Kubernetes para Versão 1.30 (EKS/Infra)',
      descricao:
        'Executar a atualização dos control planes e worker nodes do cluster de produção para a versão v1.30. Necessário aplicar rolling update sem indisponibilidade nas APIs de microserviços e validar os ingress controllers.',
      coluna: 'in-progress',
      prioridade: 'high',
      id_usuario: USER_ENIO,
      ids_responsaveis: [USER_ENIO, USER_AUGUSTO],
      data_vencimento: '2026-10-02',
      posicao: 0,
    },
    {
      titulo: 'Implementação de Autenticação OAuth2 / MFA no Portal Corporativo (Software)',
      descricao:
        'Substituir o fluxo legado de sessão por autenticação federada com OpenID Connect (OIDC) e suporte a TOTP (Google Authenticator) para mitigar riscos de credenciais vazadas e conformidade com LGPD.',
      coluna: 'in-progress',
      prioridade: 'high',
      id_usuario: USER_AUGUSTO,
      ids_responsaveis: [USER_ENIO, USER_LUIZ],
      data_vencimento: '2026-09-30',
      posicao: 1,
    },
    {
      titulo: 'Correção de Vulnerabilidade Crítica no Proxy NGINX e Renovação SSL (Infra)',
      descricao:
        "Aplicação de patch contra CVE de buffer overflow nos balanceadores de carga e renovação antecipada do certificado Wildcard (*.empresa.com.br) via Let's Encrypt / Certbot com cipher suites TLS 1.3.",
      coluna: 'done',
      prioridade: 'high',
      id_usuario: USER_RICARDO,
      ids_responsaveis: [USER_ENIO],
      data_vencimento: '2026-09-28',
      posicao: 0,
    },
    {
      titulo: 'Pipeline CI/CD no GitHub Actions com SonarQube e Deploy Automatizado (Software/DevOps)',
      descricao:
        'Criação da esteira automatizada de build, execução de testes unitários com Vitest, análise estática de qualidade no SonarCloud e deploy automático para staging com notificações em canal do Slack.',
      coluna: 'done',
      prioridade: 'medium',
      id_usuario: USER_ENIO,
      ids_responsaveis: [USER_ENIO, USER_RICARDO],
      data_vencimento: '2026-09-27',
      posicao: 1,
    },
    {
      titulo: 'Configuração de Política de Backup Imutável e Disaster Recovery (Infra)',
      descricao:
        'Implementar storage tier com retenção com Bucket Lock (WORM - Write Once, Read Many) no Cloud Storage para proteger contra ransomware e exclusões acidentais, com replicação geo-redundante.',
      coluna: 'todo',
      prioridade: 'high',
      id_usuario: USER_LUIZ,
      ids_responsaveis: [USER_ENIO, USER_AUGUSTO],
      data_vencimento: '2026-10-05',
      posicao: 0,
    },
    {
      titulo: 'Refatoração e Otimização de Consultas no Módulo de Relatórios (Software)',
      descricao:
        'Identificar consultas lentas em coleções volumosas e criar índices compostos para reduzir o tempo de resposta da API de 3.2s para menos de 200ms.',
      coluna: 'todo',
      prioridade: 'medium',
      id_usuario: USER_ENIO,
      ids_responsaveis: [USER_ENIO, USER_LUIZ],
      data_vencimento: '2026-10-07',
      posicao: 1,
    },
    {
      titulo: 'Provisionamento de VPN WireGuard e Segmentação de Rede para Home Office (Infra)',
      descricao:
        'Configurar servidor WireGuard de alta performance com autenticação via chaves públicas e isolamento de VLAN para os desenvolvedores remotos acessarem os ambientes internos com segurança.',
      coluna: 'todo',
      prioridade: 'low',
      id_usuario: USER_RICARDO,
      ids_responsaveis: [USER_RICARDO],
      data_vencimento: '2026-10-10',
      posicao: 2,
    },
  ];

  const cardMap = {};
  const batchCartoes = db.batch();

  for (const cartao of cartoesParaInserir) {
    const docRef = db.collection('cartoes').doc();
    batchCartoes.set(docRef, {
      ...cartao,
      origem: 'manual',
      criado_em: agora,
      atualizado_em: agora,
    });
    cardMap[cartao.titulo] = { id: docRef.id, id_usuario: cartao.id_usuario };
  }

  await batchCartoes.commit();
  console.log(`✅ Inseridos ${cartoesParaInserir.length} cartões com sucesso!`);
  Object.entries(cardMap).forEach(([titulo, info]) => {
    console.log(`   - Cartão #${info.id}: ${titulo}`);
  });

  // 2. Inserir Checklists e Itens para demonstrar a barra de progresso
  const checklistsData = [
    {
      tituloCartao: 'Migração do Cluster Kubernetes para Versão 1.30 (EKS/Infra)',
      titulo: 'Plano de Mudança (GMUD) e Pré-Requisitos',
      itens: [
        { titulo: 'Backup dos etcd snapshots e export dos manifestos YAML', esta_concluido: true },
        { titulo: 'Validação de compatibilidade das APIs deprecated do K8s v1.30', esta_concluido: true },
        { titulo: 'Atualização da AMI nos grupos de auto-scaling (Node Groups)', esta_concluido: false },
        { titulo: 'Teste de carga e validação dos ingress controllers NGINX', esta_concluido: false },
      ],
    },
    {
      tituloCartao: 'Implementação de Autenticação OAuth2 / MFA no Portal Corporativo (Software)',
      titulo: 'Critérios de Aceite e Segurança',
      itens: [
        { titulo: 'Configurar Client ID e Secret no Identity Provider (IdP)', esta_concluido: true },
        { titulo: 'Implementar middleware de validação do token JWT com assinatura RS256', esta_concluido: true },
        { titulo: 'Criação da tela de leitura de QR Code para pareamento do MFA (TOTP)', esta_concluido: true },
        { titulo: 'Implementar fluxo de revogação de tokens e refresh automático', esta_concluido: false },
      ],
    },
    {
      tituloCartao: 'Correção de Vulnerabilidade Crítica no Proxy NGINX e Renovação SSL (Infra)',
      titulo: 'Homologação e Rollout de Segurança',
      itens: [
        { titulo: 'Atualização dos pacotes nginx e openssl para a versão estável mais recente', esta_concluido: true },
        { titulo: 'Renovação e instalação das chaves criptográficas no keystore', esta_concluido: true },
        { titulo: 'Validação de cipher suites TLS 1.3 no SSL Labs (Score A+)', esta_concluido: true },
        { titulo: 'Teste de healthcheck dos microserviços e reativação do tráfego', esta_concluido: true },
      ],
    },
    {
      tituloCartao: 'Pipeline CI/CD no GitHub Actions com SonarQube e Deploy Automatizado (Software/DevOps)',
      titulo: 'Estágios da Pipeline de CI/CD',
      itens: [
        { titulo: 'Linting e checagem de tipos estáticos TypeScript', esta_concluido: true },
        { titulo: 'Execução da suíte de testes unitários com cobertura mínima de 80%', esta_concluido: true },
        { titulo: 'Construção da imagem Docker multi-stage otimizada', esta_concluido: true },
        { titulo: 'Notificação automática no canal de deploys do Slack', esta_concluido: true },
      ],
    },
    {
      tituloCartao: 'Configuração de Política de Backup Imutável e Disaster Recovery (Infra)',
      titulo: 'Plano de Execução DR & Resiliência',
      itens: [
        { titulo: 'Habilitar Object Retention e Object Lock (WORM) no bucket de backup', esta_concluido: false },
        { titulo: 'Configurar replicação geográfica secundária (Cross-Region)', esta_concluido: false },
        { titulo: 'Simular cenário de restauração em ambiente isolado (Sandbox)', esta_concluido: false },
      ],
    },
    {
      tituloCartao: 'Refatoração e Otimização de Consultas no Módulo de Relatórios (Software)',
      titulo: 'Tarefas de Performance e Índices',
      itens: [
        { titulo: 'Mapear consultas com maior latência nos relatórios', esta_concluido: false },
        { titulo: 'Criar índices compostos no Cloud Firestore', esta_concluido: false },
        { titulo: 'Implementar paginação baseada em cursor no endpoint', esta_concluido: false },
      ],
    },
    {
      tituloCartao: 'Provisionamento de VPN WireGuard e Segmentação de Rede para Home Office (Infra)',
      titulo: 'Etapas de Conectividade e Redes',
      itens: [
        { titulo: 'Instalação e tuning do WireGuard no gateway Linux', esta_concluido: false },
        { titulo: 'Geração e distribuição segura dos arquivos .conf de clientes', esta_concluido: false },
        { titulo: 'Validação de regras no firewall iptables para isolamento de VLAN', esta_concluido: false },
      ],
    },
  ];

  const batchChecklists = db.batch();
  for (const chk of checklistsData) {
    const cardInfo = cardMap[chk.tituloCartao];
    if (!cardInfo) continue;

    const chkRef = db.collection('checklists').doc();
    batchChecklists.set(chkRef, {
      id_usuario: cardInfo.id_usuario,
      id_cartao: cardInfo.id,
      titulo: chk.titulo,
      prioridade: 'medium',
      posicao: 0,
      criado_em: agora,
    });

    chk.itens.forEach((it, idx) => {
      const itemRef = db.collection('itens_checklist').doc();
      batchChecklists.set(itemRef, {
        id_usuario: cardInfo.id_usuario,
        id_cartao: cardInfo.id,
        id_checklist: chkRef.id,
        titulo: it.titulo,
        esta_concluido: it.esta_concluido,
        posicao: idx,
        criado_em: agora,
      });
    });
  }
  await batchChecklists.commit();
  console.log('✅ Checklists e itens inseridos com sucesso!');

  // 3. Inserir Comentários técnicos
  const comentariosData = [
    {
      tituloCartao: 'Migração do Cluster Kubernetes para Versão 1.30 (EKS/Infra)',
      id_autor: USER_ENIO,
      autor_nome: 'ENIO NETO',
      conteudo:
        'Snapshot do etcd realizado com sucesso no bucket de contingência. Iniciando drenagem dos nós de staging primeiro para validação prévia das pods.',
    },
    {
      tituloCartao: 'Migração do Cluster Kubernetes para Versão 1.30 (EKS/Infra)',
      id_autor: USER_ENIO,
      autor_nome: 'ENIO NETO',
      conteudo:
        '@Augusto Wolfart Altmayer Por favor, acompanhe o throughput e a taxa de 5xx no Grafana durante o rolling update.',
    },
    {
      tituloCartao: 'Implementação de Autenticação OAuth2 / MFA no Portal Corporativo (Software)',
      id_autor: USER_ENIO,
      autor_nome: 'ENIO NETO',
      conteudo:
        'Testes com o TOTP no Google Authenticator validados em ambiente local com sucesso. A chave secreta está sendo criptografada com AES-256-GCM.',
    },
    {
      tituloCartao: 'Correção de Vulnerabilidade Crítica no Proxy NGINX e Renovação SSL (Infra)',
      id_autor: USER_ENIO,
      autor_nome: 'ENIO NETO',
      conteudo:
        'Atualização concluída com zero downtime nos balanceadores. O teste no SSL Labs confirmou nota A+ com suporte exclusivo a TLS 1.2 e TLS 1.3.',
    },
    {
      tituloCartao: 'Pipeline CI/CD no GitHub Actions com SonarQube e Deploy Automatizado (Software/DevOps)',
      id_autor: USER_ENIO,
      autor_nome: 'ENIO NETO',
      conteudo:
        'Pipeline em produção no repositório. O tempo médio de build caiu de 8 minutos para 1 minuto e 40 segundos com a estratégia de cache das dependências.',
    },
    {
      tituloCartao: 'Configuração de Política de Backup Imutável e Disaster Recovery (Infra)',
      id_autor: USER_ENIO,
      autor_nome: 'ENIO NETO',
      conteudo:
        'Alinhei com o setor de compliance a regra de retenção de 90 dias com Bucket Lock (WORM). Nenhuma exclusão poderá ser realizada antes do vencimento do período.',
    },
  ];

  const batchComentarios = db.batch();
  for (const com of comentariosData) {
    const cardInfo = cardMap[com.tituloCartao];
    if (!cardInfo) continue;

    const comRef = db.collection('comentarios').doc();
    batchComentarios.set(comRef, {
      id_usuario: cardInfo.id_usuario,
      id_cartao: cardInfo.id,
      id_autor: com.id_autor,
      autor_nome: com.autor_nome,
      conteudo: com.conteudo,
      criado_em: agora,
    });
  }
  await batchComentarios.commit();

  console.log('✅ Comentários inseridos com sucesso!');
  console.log('\n🎉 Seed de demonstração finalizado com êxito!');
}

seed().catch((err) => {
  console.error('❌ Erro ao executar seed de demonstração:', err);
  process.exitCode = 1;
});
