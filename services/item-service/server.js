const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const axios = require('axios');

const JsonDatabase = require('../../shared/JsonDatabase');
const serviceRegistry = require('../../shared/serviceRegistry');

class ItemService {
    constructor() {
        this.app = express();
        this.port = process.env.PORT || 3003;
        this.serviceName = 'item-service';
        this.serviceUrl = `http://127.0.0.1:${this.port}`;
        
        this.setupDatabase();
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
        this.seedInitialData();
    }

    setupDatabase() {
        const dbPath = path.join(__dirname, 'database');
        this.itemsDb = new JsonDatabase(dbPath, 'items');
        console.log('Item Service: Banco NoSQL inicializado');
    }

    async seedInitialData() {
        setTimeout(async () => {
            try {
                const existingItems = await this.itemsDb.find();
                
                if (existingItems.length === 0) {
                    const items = [
                        // Alimentos
                        { name: 'Arroz Branco', category: 'Alimentos', brand: 'Tio João', unit: 'kg', averagePrice: 25.90, barcode: '7891234001', description: 'Arroz branco tipo 1', active: true },
                        { name: 'Feijão Preto', category: 'Alimentos', brand: 'Camil', unit: 'kg', averagePrice: 8.50, barcode: '7891234002', description: 'Feijão preto tipo 1', active: true },
                        { name: 'Macarrão Espaguete', category: 'Alimentos', brand: 'Barilla', unit: 'un', averagePrice: 6.90, barcode: '7891234003', description: 'Macarrão espaguete 500g', active: true },
                        { name: 'Óleo de Soja', category: 'Alimentos', brand: 'Liza', unit: 'litro', averagePrice: 7.99, barcode: '7891234004', description: 'Óleo de soja 900ml', active: true },
                        { name: 'Açúcar Cristal', category: 'Alimentos', brand: 'União', unit: 'kg', averagePrice: 4.50, barcode: '7891234005', description: 'Açúcar cristal', active: true },
                        { name: 'Sal Refinado', category: 'Alimentos', brand: 'Cisne', unit: 'kg', averagePrice: 2.20, barcode: '7891234006', description: 'Sal refinado iodado', active: true },
                        { name: 'Café em Pó', category: 'Alimentos', brand: 'Pilão', unit: 'un', averagePrice: 12.90, barcode: '7891234007', description: 'Café torrado e moído 500g', active: true },
                        
                        // Limpeza
                        { name: 'Detergente', category: 'Limpeza', brand: 'Ypê', unit: 'un', averagePrice: 2.50, barcode: '7891234008', description: 'Detergente líquido 500ml', active: true },
                        { name: 'Sabão em Pó', category: 'Limpeza', brand: 'OMO', unit: 'un', averagePrice: 18.90, barcode: '7891234009', description: 'Sabão em pó 1kg', active: true },
                        { name: 'Água Sanitária', category: 'Limpeza', brand: 'Qboa', unit: 'litro', averagePrice: 3.50, barcode: '7891234010', description: 'Água sanitária 1L', active: true },
                        { name: 'Desinfetante', category: 'Limpeza', brand: 'Pinho Sol', unit: 'litro', averagePrice: 8.90, barcode: '7891234011', description: 'Desinfetante 1L', active: true },
                        { name: 'Esponja de Aço', category: 'Limpeza', brand: 'Bombril', unit: 'un', averagePrice: 4.20, barcode: '7891234012', description: 'Esponja de aço pacote c/ 8', active: true },
                        
                        // Higiene
                        { name: 'Papel Higiênico', category: 'Higiene', brand: 'Neve', unit: 'un', averagePrice: 16.90, barcode: '7891234013', description: 'Papel higiênico 12 rolos', active: true },
                        { name: 'Sabonete', category: 'Higiene', brand: 'Dove', unit: 'un', averagePrice: 3.50, barcode: '7891234014', description: 'Sabonete em barra 90g', active: true },
                        { name: 'Pasta de Dente', category: 'Higiene', brand: 'Colgate', unit: 'un', averagePrice: 5.90, barcode: '7891234015', description: 'Creme dental 90g', active: true },
                        { name: 'Shampoo', category: 'Higiene', brand: 'Seda', unit: 'un', averagePrice: 12.90, barcode: '7891234016', description: 'Shampoo 325ml', active: true },
                        { name: 'Desodorante', category: 'Higiene', brand: 'Rexona', unit: 'un', averagePrice: 9.90, barcode: '7891234017', description: 'Desodorante aerosol', active: true },
                        
                        // Bebidas
                        { name: 'Refrigerante Cola', category: 'Bebidas', brand: 'Coca-Cola', unit: 'litro', averagePrice: 8.50, barcode: '7891234018', description: 'Refrigerante 2L', active: true },
                        { name: 'Suco de Laranja', category: 'Bebidas', brand: 'Del Valle', unit: 'litro', averagePrice: 6.90, barcode: '7891234019', description: 'Suco de laranja 1L', active: true },
                        { name: 'Água Mineral', category: 'Bebidas', brand: 'Crystal', unit: 'litro', averagePrice: 2.50, barcode: '7891234020', description: 'Água mineral sem gás 1,5L', active: true },
                        { name: 'Leite Integral', category: 'Bebidas', brand: 'Parmalat', unit: 'litro', averagePrice: 5.90, barcode: '7891234024', description: 'Leite integral UHT 1L', active: true },
                        
                        // Padaria
                        { name: 'Pão Francês', category: 'Padaria', brand: 'Padaria', unit: 'kg', averagePrice: 18.90, barcode: '7891234021', description: 'Pão francês fresco', active: true },
                        { name: 'Pão de Forma', category: 'Padaria', brand: 'Pullman', unit: 'un', averagePrice: 8.50, barcode: '7891234022', description: 'Pão de forma integral', active: true },
                        { name: 'Bolo Pronto', category: 'Padaria', brand: 'Ana Maria', unit: 'un', averagePrice: 12.90, barcode: '7891234023', description: 'Bolo de chocolate 400g', active: true }
                    ];

                    for (const item of items) {
                        await this.itemsDb.create(item);
                    }
                    
                    console.log(`✅ ${items.length} itens de supermercado criados`);
                }
            } catch (error) {
                console.error('Erro ao criar itens iniciais:', error);
            }
        }, 1000);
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
                const itemCount = await this.itemsDb.count();
                const activeCount = await this.itemsDb.count({ active: true });
                
                res.json({
                    status: 'healthy',
                    service: this.serviceName,
                    timestamp: new Date().toISOString(),
                    database: { type: 'JSON-NoSQL', connected: true, itemCount, activeCount },
                    uptime: process.uptime()
                });
            } catch (error) {
                res.status(503).json({ status: 'unhealthy', service: this.serviceName, error: error.message });
            }
        });

        this.app.get('/', (req, res) => {
            res.json({
                service: 'Item Service',
                version: '1.0.0',
                description: 'Microsserviço de catálogo de itens para lista de compras',
                database: 'JSON-NoSQL',
                endpoints: [
                    'GET /items - Listar itens com filtros',
                    'GET /items/:id - Buscar item específico',
                    'POST /items - Criar novo item (autenticado)',
                    'PUT /items/:id - Atualizar item (autenticado)',
                    'GET /categories - Listar categorias',
                    'GET /search?q=termo - Buscar itens'
                ]
            });
        });

        this.app.get('/items', this.getItems.bind(this));
        this.app.get('/items/:id', this.getItem.bind(this));
        this.app.post('/items', this.authMiddleware.bind(this), this.createItem.bind(this));
        this.app.put('/items/:id', this.authMiddleware.bind(this), this.updateItem.bind(this));
        this.app.get('/categories', this.getCategories.bind(this));
        this.app.get('/search', this.searchItems.bind(this));
    }

    setupErrorHandling() {
        this.app.use('*', (req, res) => {
            res.status(404).json({ success: false, message: 'Endpoint não encontrado', service: this.serviceName });
        });

        this.app.use((error, req, res, next) => {
            console.error('Item Service Error:', error);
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

    async getItems(req, res) {
        try {
            const { page = 1, limit = 20, category, name } = req.query;

            const filter = { active: true };
            if (category) filter.category = category;
            if (name) filter.name = { $regex: name };

            const skip = (page - 1) * limit;
            const items = await this.itemsDb.find(filter, {
                skip: parseInt(skip),
                limit: parseInt(limit),
                sort: { name: 1 }
            });

            const total = await this.itemsDb.count(filter);

            res.json({
                success: true,
                data: items,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    pages: Math.ceil(total / limit)
                }
            });
        } catch (error) {
            console.error('Erro ao buscar itens:', error);
            res.status(500).json({ success: false, message: 'Erro ao buscar itens' });
        }
    }

    async getItem(req, res) {
        try {
            const { id } = req.params;
            const item = await this.itemsDb.findById(id);

            if (!item || !item.active) {
                return res.status(404).json({ success: false, message: 'Item não encontrado' });
            }

            res.json({ success: true, data: item });
        } catch (error) {
            console.error('Erro ao buscar item:', error);
            res.status(500).json({ success: false, message: 'Erro ao buscar item' });
        }
    }

    async createItem(req, res) {
        try {
            const { name, category, brand, unit, averagePrice, barcode, description } = req.body;

            if (!name || !category || !unit) {
                return res.status(400).json({ success: false, message: 'Nome, categoria e unidade são obrigatórios' });
            }

            const newItem = await this.itemsDb.create({
                name,
                category,
                brand: brand || '',
                unit,
                averagePrice: parseFloat(averagePrice) || 0,
                barcode: barcode || '',
                description: description || '',
                active: true
            });

            res.status(201).json({ success: true, message: 'Item criado com sucesso', data: newItem });
        } catch (error) {
            console.error('Erro ao criar item:', error);
            res.status(500).json({ success: false, message: 'Erro ao criar item' });
        }
    }

    async updateItem(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            delete updates.id;
            delete updates.createdAt;

            const item = await this.itemsDb.findById(id);
            if (!item) {
                return res.status(404).json({ success: false, message: 'Item não encontrado' });
            }

            if (updates.averagePrice) updates.averagePrice = parseFloat(updates.averagePrice);

            const updatedItem = await this.itemsDb.update(id, updates);
            res.json({ success: true, message: 'Item atualizado com sucesso', data: updatedItem });
        } catch (error) {
            console.error('Erro ao atualizar item:', error);
            res.status(500).json({ success: false, message: 'Erro ao atualizar item' });
        }
    }

    async getCategories(req, res) {
        try {
            const items = await this.itemsDb.find({ active: true });
            
            const categoriesMap = new Map();
            items.forEach(item => {
                if (item.category) {
                    if (!categoriesMap.has(item.category)) {
                        categoriesMap.set(item.category, 0);
                    }
                    categoriesMap.set(item.category, categoriesMap.get(item.category) + 1);
                }
            });

            const categories = Array.from(categoriesMap.entries()).map(([name, count]) => ({ name, count }));
            res.json({ success: true, data: categories });
        } catch (error) {
            console.error('Erro ao buscar categorias:', error);
            res.status(500).json({ success: false, message: 'Erro ao buscar categorias' });
        }
    }

    async searchItems(req, res) {
        try {
            let { q, limit = 20 } = req.query;
            
            // Se q vier como array, pegar o primeiro elemento
            if (Array.isArray(q)) {
                q = q[0];
            }

            if (!q || typeof q !== 'string') {
                return res.status(400).json({ success: false, message: 'Query de busca obrigatória' });
            }

            let items = await this.itemsDb.search(q, ['name', 'description', 'category', 'brand']);
            items = items.filter(i => i.active).slice(0, parseInt(limit));

            res.json({ success: true, data: items, count: items.length });
        } catch (error) {
            console.error('Erro na busca de itens:', error);
            res.status(500).json({ success: false, message: 'Erro na busca de itens' });
        }
    }

    registerWithRegistry() {
        serviceRegistry.register(this.serviceName, {
            url: this.serviceUrl,
            version: '1.0.0',
            type: 'item-service',
            endpoints: ['/health', '/items', '/categories', '/search']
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
            console.log('Item Service iniciado');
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
    const itemService = new ItemService();
    itemService.start();

    process.on('SIGTERM', () => {
        serviceRegistry.unregister('item-service');
        process.exit(0);
    });
    process.on('SIGINT', () => {
        serviceRegistry.unregister('item-service');
        process.exit(0);
    });
}

module.exports = ItemService;
