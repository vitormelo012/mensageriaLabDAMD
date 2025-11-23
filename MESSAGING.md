# 🐇 Mensageria com RabbitMQ

## 📋 Visão Geral

O sistema implementa comunicação assíncrona usando **RabbitMQ** para processar eventos críticos sem bloquear as requisições HTTP.

### Arquitetura

```
┌─────────────┐      HTTP POST      ┌──────────────┐
│             │─────────────────────▶│              │
│   Client    │    /lists/:id/      │ List Service │
│             │     checkout         │  (Producer)  │
└─────────────┘                      └──────┬───────┘
                                            │
                    202 Accepted            │ Publica evento
                    (resposta imediata)     │
                                            ▼
                                    ┌────────────────┐
                                    │   RabbitMQ     │
                                    │   Exchange:    │
                                    │shopping_events │
                                    └────────┬───────┘
                                            │
                        ┌───────────────────┴─────────────────┐
                        │                                     │
                        ▼                                     ▼
            ┌────────────────────┐              ┌────────────────────┐
            │ Notification       │              │ Analytics          │
            │ Worker             │              │ Worker             │
            │ (Consumer A)       │              │ (Consumer B)       │
            └────────────────────┘              └────────────────────┘
                    │                                     │
                    ▼                                     ▼
            Envia email/SMS                  Atualiza dashboard
            com comprovante                  e estatísticas
```

## 🚀 Instalação do RabbitMQ

### Windows

```powershell
# Opção 1: Docker (Recomendado)
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3-management

# Opção 2: Chocolatey
choco install rabbitmq

# Opção 3: Download manual
# https://www.rabbitmq.com/download.html
```

### Linux/Mac

```bash
# Docker
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3-management

# Homebrew (Mac)
brew install rabbitmq

# Ubuntu/Debian
sudo apt-get install rabbitmq-server
```

### Verificar Instalação

```bash
# Acessar Management UI
http://localhost:15672

# Credenciais padrão:
# Username: guest
# Password: guest
```

## 📦 Conceitos RabbitMQ Implementados

### Exchange
- **Nome**: `shopping_events`
- **Tipo**: `topic`
- **Durabilidade**: `true`

### Routing Keys
- `list.checkout.completed` - Evento de checkout finalizado

### Filas (Queues)
- `notifications_queue` - Notificações e emails
- `analytics_queue` - Processamento de analytics

### Pattern Matching
- `list.checkout.#` - Captura todas as mensagens de checkout

## 🎯 Fluxo de Checkout

### 1. Cliente faz checkout

```bash
POST /api/lists/123/checkout
Authorization: Bearer <token>
```

### 2. List Service processa

```javascript
{
  "success": true,
  "message": "Checkout em processamento. Você receberá uma notificação em breve.",
  "data": {
    "listId": "123",
    "status": "processing",
    "totalEstimado": 156.80,
    "totalItens": 8,
    "itensComprados": 7
  }
}
```

**Status HTTP**: `202 Accepted` (resposta imediata)

### 3. Evento publicado no RabbitMQ

```json
{
  "eventType": "list.checkout.completed",
  "timestamp": "2025-11-23T15:30:00.000Z",
  "data": {
    "listId": "123",
    "userId": "user-456",
    "userEmail": "maria@email.com",
    "listName": "Compras da Semana",
    "store": "Supermercado Extra",
    "totalItens": 8,
    "itensComprados": 7,
    "totalEstimado": 156.80,
    "items": [...]
  }
}
```

### 4. Consumers processam em paralelo

**Notification Worker:**
```
📨 Enviando comprovante da lista "Compras da Semana" (ID: 123)
   Para: maria@email.com
   Loja: Supermercado Extra
   Total estimado: R$ 156.80
✅ Email enviado com sucesso!
```

**Analytics Worker:**
```
📊 Dashboard atualizado com compra da lista "Compras da Semana"
   Valor desta compra: R$ 156.80
   Ticket médio: R$ 142.50
```

## 🏃 Executando o Sistema

### Iniciar serviços HTTP (sem workers)

```powershell
npm start
```

Inicia:
- User Service (3001)
- List Service (3002)
- Item Service (3003)
- API Gateway (3000)

### Iniciar com workers de mensageria

```powershell
npm run start:full
```

Inicia todos os serviços HTTP + workers:
- Notification Worker
- Analytics Worker

### Iniciar workers individualmente

```powershell
# Terminal 1 - Notification Worker
npm run start:notification

# Terminal 2 - Analytics Worker
npm run start:analytics
```

## 🎬 Demonstração

### 1. Preparar ambiente

```powershell
# Terminal 1: Iniciar RabbitMQ
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3-management

# Terminal 2: Iniciar serviços
npm start

# Terminal 3: Iniciar workers
npm run start:workers

# Aguardar 10 segundos para tudo inicializar
```

### 2. Abrir RabbitMQ Management

```
http://localhost:15672
Login: guest / guest
```

Verificar que não há exchanges/queues criados.

### 3. Executar demo com mensageria

```powershell
# Terminal 4
node client-demo.js --messaging
```

Ou testar manualmente:

```bash
# 1. Registrar usuário
POST http://localhost:3000/api/users/auth/register
{
  "email": "teste@email.com",
  "username": "teste123",
  "password": "senha123",
  "firstName": "João",
  "lastName": "Silva",
  "preferences": {
    "defaultStore": "Supermercado Extra",
    "currency": "BRL"
  }
}

# 2. Criar lista
POST http://localhost:3000/api/lists
Authorization: Bearer <token>
{
  "name": "Compras da Semana",
  "store": "Supermercado Extra"
}

# 3. Adicionar itens
POST http://localhost:3000/api/lists/<listId>/items
{
  "itemId": "<itemId>",
  "quantity": 2
}

# 4. Fazer checkout (TRIGGER DE MENSAGERIA!)
POST http://localhost:3000/api/lists/<listId>/checkout
```

### 4. Observar resultados

**No terminal dos workers:**
- Mensagens aparecendo instantaneamente
- Notificações sendo enviadas
- Analytics sendo calculados

**No RabbitMQ Management:**
- Exchange `shopping_events` criado
- Filas `notifications_queue` e `analytics_queue` criadas
- Gráfico de mensagens subindo/descendo
- Total de mensagens processadas (ACK)

## 📊 Monitoramento

### RabbitMQ Management UI

1. **Overview**: Métricas gerais do broker
2. **Connections**: Ver conexões ativas dos workers
3. **Channels**: Canais de publicação/consumo
4. **Exchanges**: Ver `shopping_events`
5. **Queues**: Ver filas e mensagens pendentes

### Logs dos Workers

```powershell
# Ver logs em tempo real
npm run start:notification  # Terminal 1
npm run start:analytics     # Terminal 2
```

## 🔧 Configuração

### Variáveis de Ambiente

```env
# .env
RABBITMQ_URL=amqp://localhost
```

Para produção:
```env
RABBITMQ_URL=amqp://user:password@rabbitmq-server:5672
```

### Timeout e Retry

Os workers usam ACK manual:
- **Sucesso**: `channel.ack(msg)` - Mensagem removida da fila
- **Erro**: `channel.nack(msg, false, true)` - Mensagem volta para a fila

## 🎓 Pontos de Avaliação (15 pontos)

### ✅ Implementado

1. **Producer (List Service)**
   - Endpoint `/lists/:id/checkout`
   - Publica no exchange `shopping_events`
   - Routing key `list.checkout.completed`
   - Responde `202 Accepted` imediatamente

2. **Consumer A (Notification Worker)**
   - Escuta fila `notifications_queue`
   - Pattern `list.checkout.#`
   - Simula envio de email
   - Loga comprovante completo

3. **Consumer B (Analytics Worker)**
   - Escuta fila `analytics_queue`
   - Pattern `list.checkout.#`
   - Calcula estatísticas
   - Dashboard em tempo real

4. **Demonstração**
   - RabbitMQ Management zerado inicial
   - Disparo via API Gateway
   - Resposta HTTP rápida
   - Workers processam instantaneamente
   - Gráficos no Management UI

## 📚 Recursos Adicionais

- [RabbitMQ Tutorials](https://www.rabbitmq.com/getstarted.html)
- [amqplib Documentation](https://www.npmjs.com/package/amqplib)
- [Exchange Types](https://www.rabbitmq.com/tutorials/amqp-concepts.html)
- [Topic Exchange Pattern](https://www.rabbitmq.com/tutorials/tutorial-five-javascript.html)

## 🐛 Troubleshooting

### RabbitMQ não conecta

```powershell
# Verificar se está rodando
docker ps | grep rabbitmq

# Ver logs
docker logs rabbitmq

# Reiniciar
docker restart rabbitmq
```

### Workers não recebem mensagens

1. Verificar no Management UI se exchange e queues existem
2. Ver se há bindings corretos
3. Confirmar que routing key bate: `list.checkout.completed`

### Mensagens ficam pendentes

- Workers devem estar rodando
- Verificar logs de erro nos workers
- Checar ACK/NACK no código

## 🎉 Benefícios da Arquitetura Assíncrona

1. **Performance**: API responde em <100ms
2. **Escalabilidade**: Adicionar workers sem alterar código
3. **Resiliência**: Mensagens não se perdem
4. **Desacoplamento**: Serviços independentes
5. **Retry**: Reprocessamento automático em caso de erro
