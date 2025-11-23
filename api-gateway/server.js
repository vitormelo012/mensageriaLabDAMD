const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const axios = require('axios');

// Importar service registry
const serviceRegistry = require('../shared/serviceRegistry');

class APIGateway {
    constructor() {
        this.app = express();
        this.port = process.env.PORT || 3000;
        
        // Circuit breaker simples
        this.circuitBreakers = new Map();
        
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
        setTimeout(() => {
            this.startHealthChecks();
        }, 3000); // Aguardar 3 segundos antes de iniciar health checks
    }

    setupMiddleware() {
        this.app.use(helmet());
        this.app.use(cors());
        this.app.use(morgan('combined'));
        this.app.use(express.json());
        this.app.use(express.urlencoded({ extended: true }));

        // Gateway headers
        this.app.use((req, res, next) => {
            res.setHeader('X-Gateway', 'api-gateway');
            res.setHeader('X-Gateway-Version', '1.0.0');
            res.setHeader('X-Request-Id', Date.now().toString());
            next();
        });

        // Request logging
        this.app.use((req, res, next) => {
            console.log(`${req.method} ${req.originalUrl} - ${req.ip}`);
            next();
        });
    }

    setupRoutes() {
        // Gateway health check
        this.app.get('/health', (req, res) => {
            const services = serviceRegistry.listServices();
            const stats = serviceRegistry.getStats();
            
            res.json({
                status: 'healthy',
                gateway: 'api-gateway',
                timestamp: new Date().toISOString(),
                services: stats,
                uptime: process.uptime()
            });
        });

        // Gateway info
        this.app.get('/', (req, res) => {
            res.json({
                service: 'API Gateway',
                version: '1.0.0',
                description: 'Gateway para sistema de lista de compras com 3 microsserviços',
                endpoints: [
                    'GET /health - Status do gateway',
                    'GET /registry - Serviços registrados',
                    'GET /api/dashboard - Dashboard agregado (autenticado)',
                    'ALL /api/users/* - User Service (porta 3001)',
                    'ALL /api/lists/* - List Service (porta 3002)',
                    'ALL /api/items/* - Item Service (porta 3003)'
                ]
            });
        });

        // Service registry endpoint
        this.app.get('/registry', (req, res) => {
            const services = serviceRegistry.listServices();
            const stats = serviceRegistry.getStats();
            
            res.json({
                success: true,
                services,
                stats
            });
        });

        // Debug endpoint para troubleshooting
        this.app.get('/debug/services', (req, res) => {
            serviceRegistry.debugListServices();
            const services = serviceRegistry.listServices();
            res.json({
                success: true,
                services
            });
        });

        // User Service routes
        this.app.use('/api/users', (req, res, next) => {
            console.log(`🔗 Roteando para user-service: ${req.method} ${req.originalUrl}`);
            this.proxyRequest('user-service', req, res, next);
        });

        // List Service routes
        this.app.use('/api/lists', (req, res, next) => {
            console.log(`🔗 Roteando para list-service: ${req.method} ${req.originalUrl}`);
            this.proxyRequest('list-service', req, res, next);
        });

        // Item Service routes  
        this.app.use('/api/items', (req, res, next) => {
            console.log(`🔗 Roteando para item-service: ${req.method} ${req.originalUrl}`);
            this.proxyRequest('item-service', req, res, next);
        });

        // Endpoints agregados
        this.app.get('/api/dashboard', this.getDashboard.bind(this));
        this.app.get('/api/search', this.globalSearch.bind(this));
    }

    setupErrorHandling() {
        // 404 handler
        this.app.use('*', (req, res) => {
            res.status(404).json({
                success: false,
                message: 'Endpoint não encontrado',
                gateway: 'api-gateway',
                availableRoutes: [
                    '/health',
                    '/registry',
                    '/api/users/*',
                    '/api/lists/*',
                    '/api/items/*',
                    '/api/dashboard',
                    '/api/search'
                ]
            });
        });

        // Error handler
        this.app.use((error, req, res, next) => {
            console.error('Gateway Error:', error);
            res.status(500).json({
                success: false,
                message: 'Erro interno do gateway',
                gateway: 'api-gateway'
            });
        });
    }

    // Proxy request to service
    async proxyRequest(serviceName, req, res, next) {
        try {
            console.log(`🔄 Proxy request: ${req.method} ${req.originalUrl} -> ${serviceName}`);

            // Verificar circuit breaker
            if (this.isCircuitOpen(serviceName)) {
                console.log(`⚠️ Circuit breaker aberto para ${serviceName}`);
                return res.status(503).json({
                    success: false,
                    message: `Serviço ${serviceName} temporariamente indisponível (circuit breaker aberto)`,
                    service: serviceName
                });
            }

            // Descobrir serviço
            const service = serviceRegistry.discover(serviceName);
            console.log(`✅ Serviço descoberto: ${service.url}`);

            // Construir URL do target
            // Mapear rotas /api/* para rotas dos serviços
            let targetPath = req.originalUrl;
            
            if (serviceName === 'user-service') {
                // /api/users/* -> /* (user-service não tem prefixo /users)
                targetPath = targetPath.replace('/api/users', '');
            } else if (serviceName === 'list-service') {
                // /api/lists/* -> /lists/*
                targetPath = targetPath.replace('/api', '');
            } else if (serviceName === 'item-service') {
                // /api/items -> /items
                // /api/items/categories -> /categories
                // /api/items/search -> /search
                if (targetPath === '/api/items' || targetPath.startsWith('/api/items?')) {
                    targetPath = targetPath.replace('/api/items', '/items');
                } else if (targetPath.startsWith('/api/items/')) {
                    // Verificar se é um ID (UUID ou número) ou uma rota especial
                    const pathAfterItems = targetPath.replace('/api/items/', '');
                    const firstSegment = pathAfterItems.split('/')[0].split('?')[0];
                    
                    if (firstSegment === 'categories' || firstSegment === 'search') {
                        // É uma rota especial -> /categories ou /search
                        targetPath = targetPath.replace('/api/items', '');
                    } else {
                        // É um ID -> /items/:id
                        targetPath = targetPath.replace('/api', '');
                    }
                }
            }

            // Se path estiver vazio, usar raiz
            if (!targetPath || targetPath === '') {
                targetPath = '/';
            }

            const targetUrl = `${service.url}${targetPath}`;
            console.log(`🎯 Target URL: ${targetUrl}`);

            // Preparar headers
            const headers = {
                'Content-Type': 'application/json',
                'X-Forwarded-For': req.ip,
                'X-Gateway': 'api-gateway'
            };

            // Incluir Authorization se presente
            if (req.headers.authorization) {
                headers['Authorization'] = req.headers.authorization;
            }

            // Fazer requisição
            const config = {
                method: req.method,
                url: targetUrl,
                headers,
                timeout: 10000,
                family: 4,
                validateStatus: () => true // Aceitar qualquer status
            };

            // Incluir body se não for GET/HEAD
            if (req.method !== 'GET' && req.method !== 'HEAD') {
                config.data = req.body;
            }

            // Incluir query params
            if (Object.keys(req.query).length > 0) {
                config.params = req.query;
            }

            console.log(`📤 Enviando requisição: ${config.method} ${targetUrl}`);
            const response = await axios(config);
            console.log(`📥 Resposta recebida: ${response.status}`);

            // Resetar circuit breaker em caso de sucesso
            if (response.status < 500) {
                this.resetCircuitBreaker(serviceName);
            }

            // Adicionar headers customizados
            res.setHeader('X-Service', serviceName);
            res.setHeader('X-Service-Url', service.url);

            // Retornar resposta
            res.status(response.status).json(response.data);

        } catch (error) {
            // Registrar falha
            console.error(`❌ Erro no proxy para ${serviceName}:`, error.message);
            
            if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
                this.recordFailure(serviceName);
                serviceRegistry.updateHealth(serviceName, false);
                
                return res.status(503).json({
                    success: false,
                    message: `Serviço ${serviceName} indisponível`,
                    service: serviceName,
                    error: error.message
                });
            }

            if (error.response) {
                // Erro da resposta do serviço
                res.status(error.response.status).json(error.response.data);
            } else {
                // Erro de rede ou timeout
                res.status(503).json({
                    success: false,
                    message: 'Erro ao comunicar com o serviço',
                    service: serviceName,
                    error: error.message
                });
            }
        }
    }

    // Circuit Breaker 
    isCircuitOpen(serviceName) {
        const breaker = this.circuitBreakers.get(serviceName);
        if (!breaker) return false;

        const now = Date.now();
        
        // Verificar se o circuito deve ser meio-aberto
        if (breaker.isOpen && (now - breaker.lastFailure) > 30000) { // 30 segundos
            breaker.isOpen = false;
            breaker.failures = 0;
            console.log(`Circuit breaker meio-aberto para ${serviceName}`);
            return false;
        }

        return breaker.isOpen;
    }

    recordFailure(serviceName) {
        let breaker = this.circuitBreakers.get(serviceName) || {
            failures: 0,
            isOpen: false,
            lastSuccess: Date.now(),
            lastFailure: null
        };

        breaker.failures++;
        breaker.lastFailure = Date.now();

        // Abrir circuito após 3 falhas
        if (breaker.failures >= 3) {
            breaker.isOpen = true;
            breaker.openedAt = Date.now();
            console.log(`Circuit breaker opened for ${serviceName}`);
        }

        this.circuitBreakers.set(serviceName, breaker);
    }

    resetCircuitBreaker(serviceName) {
        const breaker = this.circuitBreakers.get(serviceName);
        if (breaker) {
            breaker.failures = 0;
            breaker.isOpen = false;
            breaker.lastSuccess = Date.now();
            console.log(`Circuit breaker reset for ${serviceName}`);
        }
    }

    // Dashboard agregado
    async getDashboard(req, res) {
        try {
            const authHeader = req.header('Authorization');

            if (!authHeader) {
                return res.status(401).json({
                    success: false,
                    message: 'Autenticação obrigatória'
                });
            }

            // Buscar dados em paralelo
            const [usersResponse, itemsResponse] = await Promise.allSettled([
                this.callService('user-service', '/users', 'GET', null, { limit: 5 }),
                this.callService('item-service', '/items', 'GET', null, { limit: 5 })
            ]);

            const dashboard = {
                timestamp: new Date().toISOString(),
                users: usersResponse.status === 'fulfilled' ? usersResponse.value : { error: 'Indisponível' },
                items: itemsResponse.status === 'fulfilled' ? itemsResponse.value : { error: 'Indisponível' },
                services: serviceRegistry.listServices()
            };

            res.json({
                success: true,
                data: dashboard
            });

        } catch (error) {
            console.error('Erro no dashboard:', error);
            res.status(500).json({
                success: false,
                message: 'Erro ao buscar dashboard'
            });
        }
    }

    // Busca global entre serviços
    async globalSearch(req, res) {
        try {
            const { q } = req.query;

            if (!q) {
                return res.status(400).json({
                    success: false,
                    message: 'Query de busca obrigatória'
                });
            }

            const authHeader = req.header('Authorization');

            // Buscar em paralelo
            const [usersResponse, itemsResponse] = await Promise.allSettled([
                authHeader ? this.callService('user-service', '/search', 'GET', authHeader, { q, limit: 5 }) : Promise.reject('No auth'),
                this.callService('item-service', '/search', 'GET', null, { q, limit: 10 })
            ]);

            const results = {
                query: q,
                timestamp: new Date().toISOString(),
                users: usersResponse.status === 'fulfilled' ? usersResponse.value.data : [],
                items: itemsResponse.status === 'fulfilled' ? itemsResponse.value.data : []
            };

            res.json({
                success: true,
                data: results
            });

        } catch (error) {
            console.error('Erro na busca global:', error);
            res.status(500).json({
                success: false,
                message: 'Erro na busca global'
            });
        }
    }

    // Helper para chamar serviços
    async callService(serviceName, path, method = 'GET', authHeader = null, params = {}) {
        const service = serviceRegistry.discover(serviceName);
        
        const config = {
            method,
            url: `${service.url}${path}`,
            timeout: 5000,
            family: 4
        };

        if (authHeader) {
            config.headers = { Authorization: authHeader };
        }

        if (method === 'GET' && Object.keys(params).length > 0) {
            config.params = params;
        }

        const response = await axios(config);
        return response.data;
    }

    // Health checks para serviços registrados
    startHealthChecks() {
        setInterval(async () => {
            await serviceRegistry.performHealthChecks();
        }, 30000); // A cada 30 segundos

        // Health check inicial
        setTimeout(async () => {
            await serviceRegistry.performHealthChecks();
        }, 5000);
    }

    start() {
        this.app.listen(this.port, () => {
            console.log('=====================================');
            console.log('API Gateway iniciado');
            console.log(`Porta: ${this.port}`);
            console.log(`URL: http://localhost:${this.port}`);
            console.log('');
            console.log('Endpoints:');
            console.log('  GET  /health - Status do gateway');
            console.log('  GET  /registry - Serviços registrados');
            console.log('  ALL  /api/users/* - User Service');
            console.log('  ALL  /api/lists/* - List Service');
            console.log('  ALL  /api/items/* - Item Service');
            console.log('  GET  /api/dashboard - Dashboard agregado');
            console.log('  GET  /api/search - Busca global');
            console.log('=====================================');
        });
    }
}

// Start gateway
if (require.main === module) {
    const gateway = new APIGateway();
    gateway.start();

    // Graceful shutdown
    process.on('SIGTERM', () => process.exit(0));
    process.on('SIGINT', () => process.exit(0));
}

module.exports = APIGateway;
