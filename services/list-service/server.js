const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const axios = require('axios');

const JsonDatabase = require('../../shared/JsonDatabase');
const serviceRegistry = require('../../shared/serviceRegistry');
const rabbitmq = require('../../shared/rabbitmqLab');

class ListService {
    constructor() {
        this.app = express();
        this.port = process.env.PORT || 3002;
        this.serviceName = 'list-service';
        this.serviceUrl = `http://127.0.0.1:${this.port}`;
        
        this.setupDatabase();
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
    }

    setupDatabase() {
        const dbPath = path.join(__dirname, 'database');
        this.listsDb = new JsonDatabase(dbPath, 'lists');
        console.log('List Service: Banco NoSQL inicializado');
    }

    setupMiddleware() {
        this.app.use(helmet());
        this.app.use(cors());
        this.app.use(morgan('combined'));
        this.app.use(express.json());
        this.app.use(express.urlencoded({ extended: true }));

        this.app.use((req, res, next) => {
            res.setHeader('X-Service', this.serviceName);
            res.setHeader('X-Service-Version', '1.0.0');
            res.setHeader('X-Database', 'JSON-NoSQL');
            next();
        });
    }

    setupRoutes() {
        this.app.get('/health', async (req, res) => {
            try {
                const listCount = await this.listsDb.count();
                res.json({
                    status: 'healthy',
                    service: this.serviceName,
                    timestamp: new Date().toISOString(),
                    database: { type: 'JSON-NoSQL', connected: true, listCount },
                    uptime: process.uptime()
                });
            } catch (error) {
                res.status(503).json({ status: 'unhealthy', service: this.serviceName, error: error.message });
            }
        });

        this.app.get('/', (req, res) => {
            res.json({
                service: 'List Service',
                version: '1.0.0',
                description: 'Microsserviço de gerenciamento de listas de compras',
                database: 'JSON-NoSQL',
                endpoints: [
                    'GET /lists - Listar listas do usuário (autenticado)',
                    'GET /lists/:id - Buscar lista específica (autenticado)',
                    'POST /lists - Criar nova lista (autenticado)',
                    'PUT /lists/:id - Atualizar lista (autenticado)',
                    'DELETE /lists/:id - Deletar lista (autenticado)',
                    'POST /lists/:id/items - Adicionar item (autenticado)',
                    'PUT /lists/:id/items/:itemId - Atualizar item (autenticado)',
                    'DELETE /lists/:id/items/:itemId - Remover item (autenticado)'
                ]
            });
        });

        // Todas as rotas requerem autenticação
        this.app.use(this.authMiddleware.bind(this));

        this.app.get('/lists', this.getLists.bind(this));
        this.app.get('/lists/:id', this.getList.bind(this));
        this.app.post('/lists', this.createList.bind(this));
        this.app.put('/lists/:id', this.updateList.bind(this));
        this.app.delete('/lists/:id', this.deleteList.bind(this));
        
        this.app.post('/lists/:id/items', this.addItem.bind(this));
        this.app.put('/lists/:id/items/:itemId', this.updateItem.bind(this));
        this.app.delete('/lists/:id/items/:itemId', this.removeItem.bind(this));
        
        // Endpoint de checkout com mensageria
        this.app.post('/lists/:id/checkout', this.checkoutList.bind(this));
    }

    setupErrorHandling() {
        this.app.use('*', (req, res) => {
            res.status(404).json({ success: false, message: 'Endpoint não encontrado', service: this.serviceName });
        });

        this.app.use((error, req, res, next) => {
            console.error('List Service Error:', error);
            res.status(500).json({ success: false, message: 'Erro interno do servidor', service: this.serviceName });
        });
    }

    async authMiddleware(req, res, next) {
        const authHeader = req.header('Authorization');
        
        if (!authHeader?.startsWith('Bearer ')) {
            return res.status(401).json({ success: false, message: 'Token obrigatório' });
        }

        try {
            const userService = serviceRegistry.discover('user-service');
            const token = authHeader.replace('Bearer ', '');
            
            const response = await axios.post(`${userService.url}/auth/validate`, 
                { token },
                { timeout: 5000, family: 4 }
            );

            req.user = response.data.data.user;
            next();
        } catch (error) {
            console.error('Erro na validação do token:', error.message);
            res.status(401).json({ success: false, message: 'Token inválido ou expirado' });
        }
    }

    async getLists(req, res) {
        try {
            const lists = await this.listsDb.find({ userId: req.user.id }, { sort: { createdAt: -1 } });

            const listsWithTotals = lists.map(list => ({
                ...list,
                totalItems: list.items ? list.items.length : 0,
                checkedItems: list.items ? list.items.filter(i => i.checked).length : 0,
                totalEstimated: list.items ? list.items.reduce((sum, i) => sum + (i.estimatedPrice * i.quantity), 0) : 0
            }));

            res.json({ success: true, data: listsWithTotals, count: listsWithTotals.length });
        } catch (error) {
            console.error('Erro ao buscar listas:', error);
            res.status(500).json({ success: false, message: 'Erro ao buscar listas' });
        }
    }

    async getList(req, res) {
        try {
            const { id } = req.params;
            const list = await this.listsDb.findById(id);

            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão para acessar esta lista' });
            }

            const listWithTotals = {
                ...list,
                totalItems: list.items ? list.items.length : 0,
                checkedItems: list.items ? list.items.filter(i => i.checked).length : 0,
                totalEstimated: list.items ? list.items.reduce((sum, i) => sum + (i.estimatedPrice * i.quantity), 0) : 0
            };

            res.json({ success: true, data: listWithTotals });
        } catch (error) {
            console.error('Erro ao buscar lista:', error);
            res.status(500).json({ success: false, message: 'Erro ao buscar lista' });
        }
    }

    async createList(req, res) {
        try {
            const { name, store } = req.body;

            if (!name) {
                return res.status(400).json({ success: false, message: 'Nome da lista é obrigatório' });
            }

            const newList = await this.listsDb.create({
                userId: req.user.id,
                name,
                store: store || req.user.preferences?.defaultStore || '',
                items: [],
                status: 'active',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            });

            res.status(201).json({ success: true, message: 'Lista criada com sucesso', data: newList });
        } catch (error) {
            console.error('Erro ao criar lista:', error);
            res.status(500).json({ success: false, message: 'Erro ao criar lista' });
        }
    }

    async updateList(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            const list = await this.listsDb.findById(id);
            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão para atualizar esta lista' });
            }

            delete updates.id;
            delete updates.userId;
            delete updates.items;
            delete updates.createdAt;

            const updatedList = await this.listsDb.update(id, updates);
            res.json({ success: true, message: 'Lista atualizada com sucesso', data: updatedList });
        } catch (error) {
            console.error('Erro ao atualizar lista:', error);
            res.status(500).json({ success: false, message: 'Erro ao atualizar lista' });
        }
    }

    async deleteList(req, res) {
        try {
            const { id } = req.params;
            const list = await this.listsDb.findById(id);

            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão para deletar esta lista' });
            }

            await this.listsDb.delete(id);
            res.json({ success: true, message: 'Lista deletada com sucesso' });
        } catch (error) {
            console.error('Erro ao deletar lista:', error);
            res.status(500).json({ success: false, message: 'Erro ao deletar lista' });
        }
    }

    async addItem(req, res) {
        try {
            const { id } = req.params;
            const { itemId, quantity, estimatedPrice } = req.body;

            if (!itemId || !quantity) {
                return res.status(400).json({ success: false, message: 'itemId e quantity são obrigatórios' });
            }

            const list = await this.listsDb.findById(id);
            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão' });
            }

            // Buscar detalhes do item
            try {
                const itemService = serviceRegistry.discover('item-service');
                const itemResponse = await axios.get(`${itemService.url}/items/${itemId}`, { timeout: 5000, family: 4 });
                
                const itemDetails = itemResponse.data.data;
                const newItem = {
                    id: uuidv4(),
                    itemId,
                    name: itemDetails.name,
                    category: itemDetails.category,
                    unit: itemDetails.unit,
                    quantity: parseFloat(quantity),
                    estimatedPrice: parseFloat(estimatedPrice) || itemDetails.averagePrice,
                    checked: false,
                    addedAt: new Date().toISOString()
                };

                list.items = list.items || [];
                list.items.push(newItem);

                await this.listsDb.update(id, { items: list.items });
                res.status(201).json({ success: true, message: 'Item adicionado com sucesso', data: newItem });
            } catch (error) {
                return res.status(400).json({ success: false, message: 'Item não encontrado no catálogo' });
            }
        } catch (error) {
            console.error('Erro ao adicionar item:', error);
            res.status(500).json({ success: false, message: 'Erro ao adicionar item' });
        }
    }

    async updateItem(req, res) {
        try {
            const { id, itemId } = req.params;
            const updates = req.body;

            const list = await this.listsDb.findById(id);
            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão' });
            }

            const itemIndex = list.items.findIndex(i => i.id === itemId);
            if (itemIndex === -1) {
                return res.status(404).json({ success: false, message: 'Item não encontrado na lista' });
            }

            list.items[itemIndex] = {
                ...list.items[itemIndex],
                ...updates,
                id: list.items[itemIndex].id,
                itemId: list.items[itemIndex].itemId,
                addedAt: list.items[itemIndex].addedAt
            };

            const updatedList = await this.listsDb.update(id, { items: list.items });
            res.json({ success: true, message: 'Item atualizado com sucesso', data: updatedList });
        } catch (error) {
            console.error('Erro ao atualizar item:', error);
            res.status(500).json({ success: false, message: 'Erro ao atualizar item' });
        }
    }

    async removeItem(req, res) {
        try {
            const { id, itemId } = req.params;

            const list = await this.listsDb.findById(id);
            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão' });
            }

            list.items = list.items.filter(i => i.id !== itemId);
            const updatedList = await this.listsDb.update(id, { items: list.items });
            
            res.json({ success: true, message: 'Item removido com sucesso', data: updatedList });
        } catch (error) {
            console.error('Erro ao remover item:', error);
            res.status(500).json({ success: false, message: 'Erro ao remover item' });
        }
    }

    // Checkout da lista (mensageria assíncrona)
    async checkoutList(req, res) {
        try {
            const { id } = req.params;

            const list = await this.listsDb.findById(id);
            if (!list) {
                return res.status(404).json({ success: false, message: 'Lista não encontrada' });
            }

            if (list.userId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Sem permissão' });
            }

            if (list.status === 'completed') {
                return res.status(400).json({ success: false, message: 'Lista já foi finalizada' });
            }

            // Calcular total
            const totalEstimado = list.items.reduce((sum, item) => {
                return sum + (item.quantity * item.estimatedPrice);
            }, 0);

            const totalItens = list.items.length;
            const itensComprados = list.items.filter(i => i.checked).length;

            // Atualizar status da lista
            await this.listsDb.update(id, { 
                status: 'completed',
                completedAt: new Date().toISOString()
            });

            // Publicar evento no RabbitMQ
            const event = {
                eventType: 'list.checkout.completed',
                timestamp: new Date().toISOString(),
                data: {
                    listId: list.id,
                    userId: list.userId,
                    userEmail: req.user.email,
                    listName: list.name,
                    store: list.store,
                    totalItens,
                    itensComprados,
                    totalEstimado,
                    items: list.items.map(item => ({
                        name: item.name,
                        quantity: item.quantity,
                        unit: item.unit,
                        price: item.estimatedPrice,
                        checked: item.checked,
                        subtotal: item.quantity * item.estimatedPrice
                    }))
                }
            };

            // Publicar no exchange com routing key
            await rabbitmq.publish('list.checkout.completed', event);

            // Responder imediatamente (202 Accepted)
            res.status(202).json({
                success: true,
                message: 'Checkout em processamento. Você receberá uma notificação em breve.',
                data: {
                    listId: list.id,
                    status: 'processing',
                    totalEstimado,
                    totalItens,
                    itensComprados
                }
            });

        } catch (error) {
            console.error('Erro no checkout:', error);
            res.status(500).json({ success: false, message: 'Erro ao processar checkout' });
        }
    }

    registerWithRegistry() {
        serviceRegistry.register(this.serviceName, {
            url: this.serviceUrl,
            version: '1.0.0',
            type: 'list-service',
            endpoints: ['/health', '/lists']
        });
    }

    startHealthReporting() {
        setInterval(() => {
            serviceRegistry.updateHealth(this.serviceName, true);
        }, 30000);
    }

    start() {
        this.app.listen(this.port, () => {
            console.log('=====================================');
            console.log('List Service iniciado');
            console.log(`Porta: ${this.port}`);
            console.log(`URL: ${this.serviceUrl}`);
            console.log(`Database: JSON-NoSQL`);
            console.log('=====================================');
            
            this.registerWithRegistry();
            this.startHealthReporting();
        });
    }
}

if (require.main === module) {
    const listService = new ListService();
    listService.start();

    process.on('SIGTERM', () => {
        serviceRegistry.unregister('list-service');
        process.exit(0);
    });
    process.on('SIGINT', () => {
        serviceRegistry.unregister('list-service');
        process.exit(0);
    });
}

module.exports = ListService;
