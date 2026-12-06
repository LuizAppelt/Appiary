export const especificacaoOpenApi = {
  openapi: '3.0.3',
  info: {
    title: 'API REST - Sistema SGDI (Gestão de Demandas de TI)',
    version: '1.0.0',
    description: `API REST oficial para disponibilização, consulta e manipulação de demandas e dados do Sistema SGDI por outras aplicações.
    
### Características Principais:
- **Segurança**: Autenticação via Chave de API (\`X-API-Key\` ou \`Authorization: Bearer <chave>\`) nas rotas legadas e Firebase ID Token (\`Authorization: Bearer <idToken>\`) nas rotas autenticadas por usuário.
- **Persistência**: Cloud Firestore via \`firebase-admin\` (com fallback em memória para testes offline).
- **Padrão REST**: Verbos HTTP semânticos (GET, POST, PUT, DELETE) e códigos de status padronizados (200, 201, 400, 401, 404, 500).
- **Formato**: Todas as rotas respondem invariavelmente em JSON (\`application/json\`).
- **Prefixo Unificado**: Todas as rotas iniciam obrigatoriamente com \`/api/\`.`,
    contact: {
      name: 'Suporte Técnico SGDI',
      email: 'suporte@sgdi.local',
    },
  },
  servers: [
    {
      url: 'http://localhost:3001',
      description: 'Servidor Local da API SGDI',
    },
  ],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
        description: 'Chave de autenticação da API. Também pode ser enviada via `Authorization: Bearer <chave>`',
      },
      FirebaseBearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Firebase ID Token obtido via Firebase Auth (`user.getIdToken()`) e validado via `firebase-admin`.',
      },
    },
    schemas: {
      Demanda: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 42 },
          id_usuario: { type: 'string', nullable: true, example: 'a7dff8fc-60f0-4a86-82b9-1c6092f25415' },
          titulo: { type: 'string', example: 'Migração do Cluster Kubernetes para v1.30' },
          descricao: { type: 'string', example: 'Execução da janela de manutenção programada no cluster EKS...' },
          coluna: { type: 'string', enum: ['todo', 'in-progress', 'done'], example: 'in-progress' },
          prioridade: { type: 'string', enum: ['low', 'medium', 'high'], example: 'high' },
          data_vencimento: { type: 'string', format: 'date', nullable: true, example: '2026-11-20' },
          posicao: { type: 'integer', example: 0 },
          ids_responsaveis: {
            type: 'array',
            items: { type: 'string' },
            example: ['31', '32'],
          },
          criado_em: { type: 'string', format: 'date-time', example: '2026-10-01T12:00:00.000Z' },
        },
      },
      CriarDemandaDTO: {
        type: 'object',
        required: ['titulo'],
        properties: {
          titulo: { type: 'string', example: 'Nova funcionalidade de relatórios em PDF' },
          descricao: { type: 'string', example: 'Exportação com paginação e suporte a tabelas' },
          coluna: { type: 'string', enum: ['todo', 'in-progress', 'done'], default: 'todo' },
          prioridade: { type: 'string', enum: ['low', 'medium', 'high'], default: 'medium' },
          data_vencimento: { type: 'string', format: 'date', nullable: true, example: '2026-12-01' },
          id_usuario: { type: 'string', nullable: true, example: '31' },
          ids_responsaveis: {
            type: 'array',
            items: { type: 'string' },
            example: ['31'],
          },
        },
      },
      AtualizarDemandaDTO: {
        type: 'object',
        properties: {
          titulo: { type: 'string', example: 'Título atualizado' },
          descricao: { type: 'string', example: 'Nova descrição detalhada' },
          coluna: { type: 'string', enum: ['todo', 'in-progress', 'done'] },
          prioridade: { type: 'string', enum: ['low', 'medium', 'high'] },
          data_vencimento: { type: 'string', format: 'date', nullable: true },
          ids_responsaveis: { type: 'array', items: { type: 'string' } },
        },
      },
      Usuario: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 31 },
          id_usuario: { type: 'string', nullable: true },
          nome_completo: { type: 'string', example: 'Luiz Appelt Weller' },
          iniciais: { type: 'string', example: 'LA' },
          email: { type: 'string', example: 'luiz.appelt@empresa.com' },
          funcao: { type: 'string', example: 'Membro' },
          status: { type: 'string', example: 'active' },
          criado_em: { type: 'string', format: 'date-time' },
        },
      },
      Comentario: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          id_cartao: { type: 'integer', example: 42 },
          id_autor: { type: 'integer', example: 31 },
          autor_nome: { type: 'string', example: 'Luiz Appelt' },
          conteudo: { type: 'string', example: 'Deploy concluído no ambiente de staging.' },
          criado_em: { type: 'string', format: 'date-time' },
        },
      },
      RespostaErro401: {
        type: 'object',
        properties: {
          sucesso: { type: 'boolean', example: false },
          erro: { type: 'string', example: 'Não autorizado' },
          codigo_erro: { type: 'string', example: 'NAO_AUTORIZADO' },
          mensagem: { type: 'string', example: 'Chave de autenticação ausente ou inválida.' },
          codigo_status: { type: 'integer', example: 401 },
        },
      },
      RespostaErroIa: {
        type: 'object',
        properties: {
          sucesso: { type: 'boolean', example: false },
          erro: { type: 'string', example: 'Payload inválido' },
          codigo_erro: {
            type: 'string',
            enum: [
              'PAYLOAD_INVALIDO',
              'NAO_AUTORIZADO',
              'IA_RESPOSTA_BLOQUEADA',
              'IA_SCHEMA_INVALIDO',
              'LIMITE_REQUISICOES_EXCEDIDO',
              'GEMINI_QUOTA_EXCEDIDA',
              'GEMINI_INDISPONIVEL',
              'GEMINI_TIMEOUT',
            ],
          },
          mensagem: { type: 'string' },
          codigo_status: { type: 'integer', example: 400 },
        },
      },
      RespostaErro404: {
        type: 'object',
        properties: {
          sucesso: { type: 'boolean', example: false },
          erro: { type: 'string', example: 'Demanda não encontrada' },
          mensagem: { type: 'string', example: 'Nenhuma demanda encontrada com o ID 999.' },
          codigo_status: { type: 'integer', example: 404 },
        },
      },
    },
  },
  paths: {
    '/api/status': {
      get: {
        summary: 'Verificar status da API SGDI (Healthcheck)',
        description: 'Endpoint público para diagnóstico e monitoramento da integridade da API.',
        responses: {
          '200': {
            description: 'API SGDI operacional',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    servico: { type: 'string', example: 'API REST - Sistema SGDI' },
                    status: { type: 'string', example: 'operacional' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/demandas': {
      get: {
        summary: 'Listar demandas do SGDI',
        description: 'Retorna a lista de demandas/cartões cadastradas no SGDI com suporte a filtros e paginação.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['todo', 'in-progress', 'done'] }, description: 'Filtrar por coluna/status' },
          { name: 'prioridade', in: 'query', schema: { type: 'string', enum: ['low', 'medium', 'high'] }, description: 'Filtrar por urgência/prioridade' },
          { name: 'busca', in: 'query', schema: { type: 'string' }, description: 'Termo para busca em título e descrição' },
          { name: 'limite', in: 'query', schema: { type: 'integer', default: 50 }, description: 'Quantidade por página' },
          { name: 'pagina', in: 'query', schema: { type: 'integer', default: 1 }, description: 'Número da página' },
        ],
        responses: {
          '200': {
            description: 'Lista de demandas retornada com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    dados: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Demanda' },
                    },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Chave de API ausente ou inválida',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/RespostaErro401' } } },
          },
        },
      },
      post: {
        summary: 'Criar uma nova demanda no SGDI',
        description: 'Cria uma nova demanda/cartão no Kanban do SGDI.',
        security: [{ ApiKeyAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CriarDemandaDTO' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Demanda criada com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    mensagem: { type: 'string', example: 'Demanda criada com sucesso no SGDI.' },
                    dados: { $ref: '#/components/schemas/Demanda' },
                    codigo_status: { type: 'integer', example: 201 },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Dados inválidos ou campos obrigatórios ausentes',
          },
          '401': {
            description: 'Não autorizado (chave ausente ou incorreta)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/RespostaErro401' } } },
          },
        },
      },
    },
    '/api/demandas/{id}': {
      get: {
        summary: 'Obter detalhes de uma demanda',
        description: 'Retorna uma demanda específica pelo seu ID sequencial.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'ID da demanda' },
        ],
        responses: {
          '200': {
            description: 'Demanda encontrada',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    dados: { $ref: '#/components/schemas/Demanda' },
                  },
                },
              },
            },
          },
          '401': { description: 'Não autorizado', content: { 'application/json': { schema: { $ref: '#/components/schemas/RespostaErro401' } } } },
          '404': { description: 'Demanda não encontrada', content: { 'application/json': { schema: { $ref: '#/components/schemas/RespostaErro404' } } } },
        },
      },
      put: {
        summary: 'Atualizar uma demanda existente',
        description: 'Atualiza campos como status, título, prioridade, prazos ou responsáveis da demanda.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'ID da demanda' },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AtualizarDemandaDTO' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Demanda atualizada com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    mensagem: { type: 'string' },
                    dados: { $ref: '#/components/schemas/Demanda' },
                    codigo_status: { type: 'integer', example: 200 },
                  },
                },
              },
            },
          },
          '400': { description: 'Dados inválidos' },
          '401': { description: 'Não autorizado' },
          '404': { description: 'Demanda não encontrada' },
        },
      },
      patch: {
        summary: 'Atualizar parcialmente uma demanda',
        description: 'Permite atualizar um ou mais campos de uma demanda existente (ex: mover status/coluna).',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'ID da demanda' },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AtualizarDemandaDTO' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Demanda atualizada com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    mensagem: { type: 'string' },
                    dados: { $ref: '#/components/schemas/Demanda' },
                    codigo_status: { type: 'integer', example: 200 },
                  },
                },
              },
            },
          },
          '400': { description: 'Dados inválidos' },
          '401': { description: 'Não autorizado' },
          '404': { description: 'Demanda não encontrada' },
        },
      },
      delete: {
        summary: 'Excluir uma demanda do SGDI',
        description: 'Remove definitivamente uma demanda do sistema.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'ID da demanda' },
        ],
        responses: {
          '200': {
            description: 'Demanda excluída com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    mensagem: { type: 'string', example: 'Demanda #42 excluída com sucesso.' },
                    codigo_status: { type: 'integer', example: 200 },
                  },
                },
              },
            },
          },
          '401': { description: 'Não autorizado' },
          '404': { description: 'Demanda não encontrada' },
        },
      },
    },
    '/api/demandas/{id}/comentarios': {
      get: {
        summary: 'Listar comentários de uma demanda',
        description: 'Retorna as anotações e comentários adicionados a uma demanda.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': {
            description: 'Comentários da demanda',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    dados: { type: 'array', items: { $ref: '#/components/schemas/Comentario' } },
                  },
                },
              },
            },
          },
          '401': { description: 'Não autorizado' },
          '404': { description: 'Demanda não encontrada' },
        },
      },
      post: {
        summary: 'Adicionar comentário em uma demanda',
        description: 'Insere um novo comentário vinculado à demanda especificada.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id_autor', 'conteudo'],
                properties: {
                  id_autor: { type: 'integer', example: 31 },
                  conteudo: { type: 'string', example: 'Deploy em produção homologado.' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Comentário inserido com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    mensagem: { type: 'string' },
                    dados: { $ref: '#/components/schemas/Comentario' },
                    codigo_status: { type: 'integer', example: 201 },
                  },
                },
              },
            },
          },
          '400': { description: 'Campos obrigatórios ausentes' },
          '401': { description: 'Não autorizado' },
          '404': { description: 'Demanda não encontrada' },
        },
      },
    },
    '/api/usuarios': {
      get: {
        summary: 'Listar usuários e membros do SGDI',
        description: 'Lista os membros cadastrados disponíveis para atuar como solicitantes ou responsáveis.',
        security: [{ ApiKeyAuth: [] }],
        responses: {
          '200': {
            description: 'Lista de usuários',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    dados: { type: 'array', items: { $ref: '#/components/schemas/Usuario' } },
                  },
                },
              },
            },
          },
          '401': { description: 'Não autorizado' },
        },
      },
      post: {
        summary: 'Cadastrar novo usuário no SGDI',
        description: 'Cria um novo usuário/membro no sistema SGDI.',
        security: [{ ApiKeyAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nome_completo', 'email'],
                properties: {
                  nome_completo: { type: 'string', example: 'Maria Oliveira' },
                  email: { type: 'string', example: 'maria.oliveira@empresa.com' },
                  funcao: { type: 'string', example: 'Membro' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Usuário cadastrado com sucesso',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    dados: { $ref: '#/components/schemas/Usuario' },
                    codigo_status: { type: 'integer', example: 201 },
                  },
                },
              },
            },
          },
          '400': { description: 'Nome ou e-mail inválido' },
          '401': { description: 'Não autorizado' },
        },
      },
    },
    '/api/usuarios/{id}': {
      get: {
        summary: 'Obter dados de um usuário pelo ID',
        description: 'Retorna informações do membro/usuário cadastrado.',
        security: [{ ApiKeyAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': {
            description: 'Usuário encontrado',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sucesso: { type: 'boolean', example: true },
                    dados: { $ref: '#/components/schemas/Usuario' },
                  },
                },
              },
            },
          },
          '401': { description: 'Não autorizado' },
          '404': { description: 'Usuário não encontrado' },
        },
      },
    },
    '/api/ia/planejar-projeto': {
      post: {
        tags: ['Inteligência Artificial'],
        summary: 'Gerar planejamento automático de projeto com IA (Gemini)',
        description:
          'Recebe o contexto do projeto e gera fases, tarefas Kanban, estimativas de horas e checklists em JSON estruturado com pós-processamento determinístico de datas e horas.',
        security: [{ FirebaseBearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['projeto'],
                properties: {
                  projeto: {
                    type: 'object',
                    required: ['titulo', 'descricao'],
                    properties: {
                      id: { type: 'string', example: 'proj-01' },
                      titulo: { type: 'string', example: 'Portal B2B de Pedidos' },
                      descricao: { type: 'string', maxLength: 8000 },
                      tipo_cobranca: { type: 'string', enum: ['fixo', 'hora', 'recorrente'] },
                      valor_total: { type: 'number', nullable: true, example: 8500 },
                      valor_hora_meta: { type: 'number', nullable: true, example: 150 },
                      data_inicio: { type: 'string', format: 'date', nullable: true, example: '2026-05-01' },
                      data_entrega: { type: 'string', format: 'date', nullable: true, example: '2026-05-30' },
                      horas_disponiveis_dia: { type: 'number', example: 6 },
                    },
                  },
                  cliente: {
                    type: 'object',
                    properties: {
                      nome: { type: 'string', example: 'Marina Souza' },
                      empresa: { type: 'string', nullable: true, example: 'Acme Ltda' },
                    },
                  },
                  contrato_resumo: { type: 'string' },
                  instrucao_extra: { type: 'string' },
                  colunas_disponiveis: {
                    type: 'array',
                    items: { type: 'string' },
                    example: ['todo', 'in-progress', 'done'],
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Planejamento gerado e validado com sucesso' },
          '400': { description: 'Payload inválido (PAYLOAD_INVALIDO)' },
          '401': { description: 'Não autorizado (NAO_AUTORIZADO)' },
          '422': { description: 'Resposta bloqueada ou fora do schema (IA_RESPOSTA_BLOQUEADA / IA_SCHEMA_INVALIDO)' },
          '429': { description: 'Rate limit ou quota excedida (LIMITE_REQUISICOES_EXCEDIDO / GEMINI_QUOTA_EXCEDIDA)' },
          '502': { description: 'Gemini indisponível (GEMINI_INDISPONIVEL)' },
          '504': { description: 'Timeout na chamada Gemini (GEMINI_TIMEOUT)' },
        },
      },
    },
    '/api/ia/contrato/entrevista': {
      post: {
        tags: ['Inteligência Artificial'],
        summary: 'Conduzir entrevista guiada de 9 blocos para contrato freelance',
        description:
          'Avança pelos 9 blocos essenciais do ordenamento brasileiro em linguagem simples, retornando opções rápidas (protetivo/equilibrado/flexível) e explicação leiga.',
        security: [{ FirebaseBearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  historico: { type: 'array', maxItems: 20, items: { type: 'object' } },
                  respostas_parciais: { type: 'object', additionalProperties: { type: 'string' } },
                  bloco_atual: { type: 'string' },
                  resposta_atual: { type: 'string' },
                  contexto_projeto: { type: 'object' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Próxima pergunta da entrevista retornada com sucesso' },
          '400': { description: 'Payload inválido (PAYLOAD_INVALIDO)' },
          '401': { description: 'Não autorizado (NAO_AUTORIZADO)' },
          '422': { description: 'Erro semântico da IA' },
          '429': { description: 'Rate limit ou quota excedida' },
          '502': { description: 'Gemini indisponível' },
          '504': { description: 'Timeout na chamada Gemini' },
        },
      },
    },
    '/api/ia/contrato/explicar-clausula': {
      post: {
        tags: ['Inteligência Artificial'],
        summary: 'Explicar cláusula contratual em linguagem simples',
        description:
          'Traduz uma cláusula contratual para linguagem acessível a freelancers leigos em direito e classifica o nível de proteção.',
        security: [{ FirebaseBearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['titulo_clausula', 'texto_clausula'],
                properties: {
                  titulo_clausula: { type: 'string', example: 'Propriedade Intelectual' },
                  texto_clausula: { type: 'string', maxLength: 30000 },
                  duvida_usuario: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Explicação gerada com sucesso' },
          '400': { description: 'Payload inválido (PAYLOAD_INVALIDO)' },
          '401': { description: 'Não autorizado (NAO_AUTORIZADO)' },
          '429': { description: 'Rate limit ou quota excedida' },
          '504': { description: 'Timeout na chamada Gemini' },
        },
      },
    },
    '/api/ia/contrato/gerar': {
      post: {
        tags: ['Inteligência Artificial'],
        summary: 'Gerar minuta contratual completa (JSON ou SSE)',
        description:
          'Gera minuta contratual estruturada em PT-BR preservando variáveis `{{...}}` e aviso legal determinístico. Aceita `?stream=true` para streaming SSE (`status`, `delta`, `concluido`, `erro`).',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [
          {
            name: 'stream',
            in: 'query',
            required: false,
            schema: { type: 'string', enum: ['true', 'false'] },
            description: 'Quando `true`, responde em Server-Sent Events (`text/event-stream; charset=utf-8`).',
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['respostas_entrevista'],
                properties: {
                  respostas_entrevista: { type: 'object', additionalProperties: { type: 'string' } },
                  tom: { type: 'string', enum: ['protetivo', 'equilibrado', 'flexivel'], default: 'equilibrado' },
                  incluir_variaveis_template: { type: 'boolean', default: true },
                  contexto_projeto: { type: 'object' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Contrato gerado com sucesso (JSON ou text/event-stream quando stream=true)',
          },
          '400': { description: 'Payload inválido (PAYLOAD_INVALIDO)' },
          '401': { description: 'Não autorizado (NAO_AUTORIZADO)' },
          '422': { description: 'Erro semântico da IA' },
          '429': { description: 'Rate limit ou quota excedida' },
          '504': { description: 'Timeout na chamada Gemini' },
        },
      },
    },
    '/api/ia/contrato/refinar': {
      post: {
        tags: ['Inteligência Artificial'],
        summary: 'Refinar cláusulas do contrato com Guardião do Freelancer',
        description:
          'Ajusta cláusula(s) por linguagem natural preservando as demais cláusulas intactas e emitindo `alerta_risco` quando o pedido expuser o freelancer a riscos.',
        security: [{ FirebaseBearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['clausulas_atuais', 'instrucao'],
                properties: {
                  clausulas_atuais: { type: 'array', items: { type: 'object' } },
                  clausula_alvo_id: { type: 'string', nullable: true },
                  instrucao: { type: 'string', example: 'Permitir revisões ilimitadas sem custo adicional' },
                  contrato_markdown: { type: 'string', maxLength: 30000 },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Refinamento concluído com resumo de alterações e eventual alerta_risco' },
          '400': { description: 'Payload inválido (PAYLOAD_INVALIDO)' },
          '401': { description: 'Não autorizado (NAO_AUTORIZADO)' },
          '422': { description: 'Erro semântico da IA' },
          '429': { description: 'Rate limit ou quota excedida' },
          '504': { description: 'Timeout na chamada Gemini' },
        },
      },
    },
    '/api/integracoes/status': {
      get: {
        tags: ['Integrações GitHub'],
        summary: 'Status consolidado das integrações (GitHub e Gmail)',
        description: 'Retorna apenas metadados seguros de conexão do usuário autenticado, sem expor tokens.',
        security: [{ FirebaseBearerAuth: [] }],
        responses: {
          '200': { description: 'Status consolidado das integrações' },
          '401': { description: 'Não autorizado (NAO_AUTORIZADO)' },
        },
      },
    },
    '/api/integracoes/github/conectar': {
      post: {
        tags: ['Integrações GitHub'],
        summary: 'Conectar conta GitHub via Fine-grained PAT',
        security: [{ FirebaseBearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token'],
                properties: {
                  token: { type: 'string' },
                  tipo: { type: 'string', enum: ['pat', 'oauth'], default: 'pat' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Conta GitHub validada e credencial cifrada com AES-256-GCM' },
          '401': { description: 'Token inválido ou não autorizado' },
        },
      },
    },
    '/api/integracoes/github/desconectar': {
      delete: {
        tags: ['Integrações GitHub'],
        summary: 'Desconectar conta GitHub e desativar syncs',
        security: [{ FirebaseBearerAuth: [] }],
        responses: {
          '200': { description: 'Conta GitHub desconectada' },
          '401': { description: 'Não autorizado' },
        },
      },
    },
    '/api/integracoes/github/repositorios': {
      get: {
        tags: ['Integrações GitHub'],
        summary: 'Listar repositórios acessíveis no GitHub',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [
          { name: 'busca', in: 'query', schema: { type: 'string' } },
          { name: 'pagina', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limite', in: 'query', schema: { type: 'integer', default: 30 } },
        ],
        responses: {
          '200': { description: 'Lista de repositórios' },
          '401': { description: 'Não autorizado ou GitHub não conectado' },
        },
      },
    },
    '/api/integracoes/github/projetos/{projetoId}/vincular': {
      put: {
        tags: ['Integrações GitHub'],
        summary: 'Vincular repositório GitHub a um projeto',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['owner', 'repo'],
                properties: {
                  owner: { type: 'string' },
                  repo: { type: 'string' },
                  branch_padrao: { type: 'string' },
                  criar_webhook: { type: 'boolean' },
                  sincronizar_status_reverso: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Repositório vinculado com sucesso' },
          '404': { description: 'Repositório não encontrado' },
        },
      },
      delete: {
        tags: ['Integrações GitHub'],
        summary: 'Desvincular repositório GitHub do projeto',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Repositório desvinculado mantendo cartões locais' },
        },
      },
    },
    '/api/integracoes/github/projetos/{projetoId}/progresso': {
      get: {
        tags: ['Integrações GitHub'],
        summary: 'Obter progresso técnico consolidado do projeto no GitHub',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Percentual concluído, contagens, milestones, commits e PRs' },
          '404': { description: 'Projeto sem repositório vinculado' },
        },
      },
    },
    '/api/integracoes/github/projetos/{projetoId}/sincronizar': {
      post: {
        tags: ['Integrações GitHub'],
        summary: 'Sincronizar Issues, PRs e Commits do GitHub para o SGDI',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  estrategia_conflito: { type: 'string', enum: ['remoto', 'local'] },
                  forcar: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Resultado da sincronização (criadas, atualizadas, movidas, conflitos, rate_limit)' },
          '429': { description: 'Rate limit GitHub próximo do esgotamento (< 50) com reset_em' },
        },
      },
    },
    '/api/integracoes/github/projetos/{projetoId}/cartoes/{cartaoId}/publicar-issue': {
      post: {
        tags: ['Integrações GitHub'],
        summary: 'Publicar cartão SGDI (com checklists em Markdown) como Issue no GitHub',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [
          { name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'cartaoId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '201': { description: 'Issue criada no GitHub' },
          '404': { description: 'Projeto não vinculado ou cartão não encontrado' },
          '429': { description: 'Rate limit GitHub atingido' },
        },
      },
    },
    '/api/integracoes/github/projetos/{projetoId}/publicar-lote': {
      post: {
        tags: ['Integrações GitHub'],
        summary: 'Publicar lote de cartões SGDI no GitHub com intervalo entre chamadas',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['cartao_ids'],
                properties: {
                  cartao_ids: { type: 'array', items: { oneOf: [{ type: 'string' }, { type: 'number' }] } },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Resumo de issues publicadas e falhas' },
          '429': { description: 'Rate limit GitHub atingido' },
        },
      },
    },
    '/api/integracoes/github/webhook/{projetoId}': {
      post: {
        tags: ['Integrações GitHub'],
        summary: 'Receber eventos Webhook do GitHub (HMAC-SHA256)',
        description: 'Valida assinatura X-Hub-Signature-256 com timingSafeEqual e garante idempotência via X-GitHub-Delivery.',
        parameters: [{ name: 'projetoId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Evento processado (ou duplicado ignorado com sucesso)' },
          '401': { description: 'Assinatura HMAC-SHA256 inválida ou ausente' },
        },
      },
    },
    '/api/integracoes/gmail/auth-url': {
      get: {
        tags: ['Integrações Gmail'],
        summary: 'Gerar URL de autorização Google OAuth 2.0 com state HMAC',
        security: [{ FirebaseBearerAuth: [] }],
        responses: {
          '200': { description: 'URL de autorização OAuth gerada com sucesso' },
          '401': { description: 'JWT Firebase inválido ou ausente' },
        },
      },
    },
    '/api/integracoes/gmail/callback': {
      get: {
        tags: ['Integrações Gmail'],
        summary: 'Callback Google OAuth 2.0 (validação state HMAC + troca de tokens + redirect 302)',
        parameters: [
          { name: 'code', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'state', in: 'query', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '302': { description: 'Redireciona para /settings?aba=integracoes&gmail=conectado' },
          '400': { description: 'State inválido/expirado ou código OAuth inválido' },
        },
      },
    },
    '/api/integracoes/gmail/desconectar': {
      delete: {
        tags: ['Integrações Gmail'],
        summary: 'Revogar token Google (best-effort) e remover credencial Gmail',
        security: [{ FirebaseBearerAuth: [] }],
        responses: {
          '200': { description: 'Gmail desconectado com sucesso' },
        },
      },
    },
    '/api/integracoes/gmail/threads': {
      get: {
        tags: ['Integrações Gmail'],
        summary: 'Listar threads do Gmail filtradas por cliente, busca ou não lidas',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [
          { name: 'cliente_id', in: 'query', schema: { type: 'string' } },
          { name: 'projeto_id', in: 'query', schema: { type: 'string' } },
          { name: 'email_cliente', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'apenas_nao_lidas', in: 'query', schema: { type: 'boolean' } },
          { name: 'limite', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'page_token', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Lista paginada de resumos de threads' },
          '401': { description: 'Gmail não conectado ou GMAIL_REAUTH_NECESSARIA' },
        },
      },
    },
    '/api/integracoes/gmail/threads/{threadId}': {
      get: {
        tags: ['Integrações Gmail'],
        summary: 'Obter thread completa com árvore MIME decodificada e HTML sanitizado',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'threadId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Mensagens da thread com headers e metadados de anexos' },
          '401': { description: 'Gmail não conectado ou GMAIL_REAUTH_NECESSARIA' },
        },
      },
    },
    '/api/integracoes/gmail/mensagens/{messageId}/anexos/{attachmentId}': {
      get: {
        tags: ['Integrações Gmail'],
        summary: 'Download binário autenticado de anexo de e-mail',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [
          { name: 'messageId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'attachmentId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'filename', in: 'query', schema: { type: 'string' } },
          { name: 'mime_type', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Stream binário com Content-Disposition: attachment e X-Content-Type-Options: nosniff' },
        },
      },
    },
    '/api/integracoes/gmail/enviar': {
      post: {
        tags: ['Integrações Gmail'],
        summary: 'Enviar novo e-mail (JSON ou multipart/form-data com anexos até 15MB e PDF automático de contrato)',
        security: [{ FirebaseBearerAuth: [] }],
        responses: {
          '201': { description: 'E-mail enviado, vínculo gravado em emails_projetos_vinculos e auditado' },
          '400': { description: 'Payload inválido' },
          '401': { description: 'GMAIL_REAUTH_NECESSARIA' },
        },
      },
    },
    '/api/integracoes/gmail/threads/{threadId}/responder': {
      post: {
        tags: ['Integrações Gmail'],
        summary: 'Responder na mesma thread preservando In-Reply-To, References e Subject: Re:',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'threadId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '201': { description: 'Resposta enviada na mesma thread' },
          '401': { description: 'GMAIL_REAUTH_NECESSARIA' },
        },
      },
    },
    '/api/integracoes/gmail/threads/{threadId}/leitura': {
      patch: {
        tags: ['Integrações Gmail'],
        summary: 'Marcar thread como lida ou não lida (label UNREAD)',
        security: [{ FirebaseBearerAuth: [] }],
        parameters: [{ name: 'threadId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['lida'],
                properties: {
                  lida: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Status de leitura atualizado' },
        },
      },
    },
  },
};
