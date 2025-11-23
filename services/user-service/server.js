const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

// Importar banco NoSQL e service registry
const JsonDatabase = require('../../shared/JsonDatabase');
const serviceRegistry = require('../../shared/serviceRegistry');

class UserService {
    constructor() {
        this.app = express();
        this.port = process.env.PORT || 3001;
        this.serviceName = 'user-service';
        this.serviceUrl = `http://127.0.0.1:${this.port}`;
        
        this.setupDatabase();
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
        this.seedInitialData();
    }

    setupDatabase() {
        const dbPath = path.join(__dirname, 'database');
        this.usersDb = new JsonDatabase(dbPath, 'users');
        console.log('User Service: Banco NoSQL inicializado');
    }

    async seedInitialData() {
        // Aguardar inicialização e criar usuário admin se não existir
        setTimeout(async () => {
            try {
                const existingUsers = await this.usersDb.find();
                
                if (existingUsers.length === 0) {
                    const hashedPassword = await bcrypt.hash('admin123', 12);
                    await this.usersDb.create({
                        email: 'admin@pucminas.br',
                        username: 'admin',
                        password: hashedPassword,
                        firstName: 'Admin',
                        lastName: 'Sistema',
                        role: 'admin',
                        status: 'active',
                        preferences: {
                            defaultStore: 'Supermercado Central',
                            currency: 'BRL'
                        }
                    });
                    console.log('✅ Usuário admin criado: admin@pucminas.br / admin123');
                }
            } catch (error) {
                console.error('Erro ao criar dados iniciais:', error);
            }
        }, 1000);
    }

    setupMiddleware() {
        this.app.use(helmet());
        this.app.use(cors());
        this.app.use(morgan('combined'));
        this.app.use(express.json());
        this.app.use(express.urlencoded({ extended: true }));

        // Service info headers
        this.app.use((req, res, next) => {
            res.setHeader('X-Service', this.serviceName);
            res.setHeader('X-Service-Version', '1.0.0');
            res.setHeader('X-Database', 'JSON-NoSQL');
            next();
        });
    }

    setupRoutes() {
        // Health check
        this.app.get('/health', async (req, res) => {
            try {
                const userCount = await this.usersDb.count();
                res.json({
                    status: 'healthy',
                    service: this.serviceName,
                    timestamp: new Date().toISOString(),
                    database: {
                        type: 'JSON-NoSQL',
                        connected: true,
                        userCount
                    },
                    uptime: process.uptime()
                });
            } catch (error) {
                res.status(503).json({
                    status: 'unhealthy',
                    service: this.serviceName,
                    error: error.message
                });
            }
        });

        // Service info
        this.app.get('/', (req, res) => {
            res.json({
                service: 'User Service',
                version: '1.0.0',
                description: 'Microsserviço de gerenciamento de usuários para sistema de lista de compras',
                database: 'JSON-NoSQL',
                endpoints: [
                    'POST /auth/register - Registrar novo usuário',
                    'POST /auth/login - Fazer login',
                    'POST /auth/validate - Validar token',
                    'GET /users/:id - Buscar usuário (autenticado)',
                    'PUT /users/:id - Atualizar usuário (autenticado)',
                    'GET /search - Buscar usuários (autenticado)'
                ]
            });
        });

        // Auth routes
        this.app.post('/auth/register', this.register.bind(this));
        this.app.post('/auth/login', this.login.bind(this));
        this.app.post('/auth/validate', this.validateToken.bind(this));

        // User routes (protected)
        this.app.get('/users', this.authMiddleware.bind(this), this.getUsers.bind(this));
        this.app.get('/users/:id', this.authMiddleware.bind(this), this.getUser.bind(this));
        this.app.put('/users/:id', this.authMiddleware.bind(this), this.updateUser.bind(this));
        
        // Search route
        this.app.get('/search', this.authMiddleware.bind(this), this.searchUsers.bind(this));
    }

    setupErrorHandling() {
        this.app.use('*', (req, res) => {
            res.status(404).json({
                success: false,
                message: 'Endpoint não encontrado',
                service: this.serviceName
            });
        });

        this.app.use((error, req, res, next) => {
            console.error('User Service Error:', error);
            res.status(500).json({
                success: false,
                message: 'Erro interno do servidor',
                service: this.serviceName
            });
        });
    }

    // Auth middleware
    authMiddleware(req, res, next) {
        const authHeader = req.header('Authorization');
        
        if (!authHeader?.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: 'Token obrigatório'
            });
        }

        const token = authHeader.replace('Bearer ', '');
        
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'user-service-secret-key-puc-minas');
            req.user = decoded;
            next();
        } catch (error) {
            res.status(401).json({
                success: false,
                message: 'Token inválido'
            });
        }
    }

    // Register user
    async register(req, res) {
        try {
            const { email, username, password, firstName, lastName } = req.body;

            // Validações básicas
            if (!email || !username || !password || !firstName || !lastName) {
                return res.status(400).json({
                    success: false,
                    message: 'Todos os campos são obrigatórios'
                });
            }

            // Verificar se usuário já existe
            const existingEmail = await this.usersDb.findOne({ email: email.toLowerCase() });
            const existingUsername = await this.usersDb.findOne({ username: username.toLowerCase() });

            if (existingEmail) {
                return res.status(409).json({
                    success: false,
                    message: 'Email já cadastrado'
                });
            }

            if (existingUsername) {
                return res.status(409).json({
                    success: false,
                    message: 'Username já cadastrado'
                });
            }

            // Hash password
            const hashedPassword = await bcrypt.hash(password, 12);

            // Criar usuário com schema NoSQL flexível
            const newUser = await this.usersDb.create({
                id: uuidv4(),
                email: email.toLowerCase(),
                username: username.toLowerCase(),
                password: hashedPassword,
                firstName,
                lastName,
                role: 'user',
                status: 'active',
                preferences: {
                    defaultStore: '',
                    currency: 'BRL'
                },
                metadata: {
                    registrationIp: req.ip,
                    lastLogin: null
                }
            });

            const { password: _, ...userWithoutPassword } = newUser;

            const token = jwt.sign(
                { 
                    id: newUser.id, 
                    email: newUser.email, 
                    username: newUser.username,
                    role: newUser.role 
                },
                process.env.JWT_SECRET || 'user-service-secret-key-puc-minas',
                { expiresIn: '24h' }
            );

            res.status(201).json({
                success: true,
                message: 'Usuário registrado com sucesso',
                data: { user: userWithoutPassword, token }
            });
        } catch (error) {
            console.error('Erro no registro:', error);
            res.status(500).json({
                success: false,
                message: 'Erro interno do servidor'
            });
        }
    }

    // Login user
    async login(req, res) {
        try {
            const { identifier, password } = req.body;

            if (!identifier || !password) {
                return res.status(400).json({
                    success: false,
                    message: 'Email/username e senha são obrigatórios'
                });
            }

            const user = await this.usersDb.findOne({
                $or: [
                    { email: identifier.toLowerCase() },
                    { username: identifier.toLowerCase() }
                ]
            });

            if (!user || !await bcrypt.compare(password, user.password)) {
                return res.status(401).json({
                    success: false,
                    message: 'Credenciais inválidas'
                });
            }

            if (user.status !== 'active') {
                return res.status(403).json({
                    success: false,
                    message: 'Usuário inativo'
                });
            }

            // Atualizar último login
            await this.usersDb.update(user.id, {
                'metadata.lastLogin': new Date().toISOString()
            });

            const { password: _, ...userWithoutPassword } = user;

            const token = jwt.sign(
                { 
                    id: user.id, 
                    email: user.email, 
                    username: user.username,
                    role: user.role 
                },
                process.env.JWT_SECRET || 'user-service-secret-key-puc-minas',
                { expiresIn: '24h' }
            );

            res.json({
                success: true,
                message: 'Login realizado com sucesso',
                data: { user: userWithoutPassword, token }
            });
        } catch (error) {
            console.error('Erro no login:', error);
            res.status(500).json({
                success: false,
                message: 'Erro interno do servidor'
            });
        }
    }

    // Validate token
    async validateToken(req, res) {
        try {
            const { token } = req.body;

            if (!token) {
                return res.status(400).json({
                    success: false,
                    message: 'Token obrigatório'
                });
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'user-service-secret-key-puc-minas');
            const user = await this.usersDb.findById(decoded.id);

            if (!user || user.status !== 'active') {
                return res.status(401).json({
                    success: false,
                    message: 'Token inválido ou usuário inativo'
                });
            }

            const { password: _, ...userWithoutPassword } = user;

            res.json({
                success: true,
                message: 'Token válido',
                data: { user: userWithoutPassword }
            });
        } catch (error) {
            res.status(401).json({
                success: false,
                message: 'Token inválido ou expirado'
            });
        }
    }

    // Get users (com paginação)
    async getUsers(req, res) {
        try {
            const { page = 1, limit = 10, role, status } = req.query;
            
            const filter = {};
            if (role) filter.role = role;
            if (status) filter.status = status;

            const skip = (page - 1) * limit;
            const users = await this.usersDb.find(filter, { 
                skip: parseInt(skip), 
                limit: parseInt(limit),
                sort: { createdAt: -1 }
            });

            const total = await this.usersDb.count(filter);

            // Remover senhas
            const usersWithoutPasswords = users.map(({ password, ...user }) => user);

            res.json({
                success: true,
                data: usersWithoutPasswords,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    pages: Math.ceil(total / limit)
                }
            });
        } catch (error) {
            console.error('Erro ao buscar usuários:', error);
            res.status(500).json({
                success: false,
                message: 'Erro ao buscar usuários'
            });
        }
    }

    // Get user by ID
    async getUser(req, res) {
        try {
            const { id } = req.params;
            
            const user = await this.usersDb.findById(id);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: 'Usuário não encontrado'
                });
            }

            const { password: _, ...userWithoutPassword } = user;

            res.json({
                success: true,
                data: userWithoutPassword
            });
        } catch (error) {
            console.error('Erro ao buscar usuário:', error);
            res.status(500).json({
                success: false,
                message: 'Erro ao buscar usuário'
            });
        }
    }

    // Update user (demonstrando flexibilidade NoSQL)
    async updateUser(req, res) {
        try {
            const { id } = req.params;
            const updates = req.body;

            // Remover campos que não podem ser atualizados diretamente
            delete updates.id;
            delete updates.password;
            delete updates.email;
            delete updates.createdAt;

            const user = await this.usersDb.findById(id);

            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: 'Usuário não encontrado'
                });
            }

            // Verificar permissões (usuário só pode atualizar a si mesmo, admin pode atualizar qualquer um)
            if (req.user.id !== id && req.user.role !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Sem permissão para atualizar este usuário'
                });
            }

            const updatedUser = await this.usersDb.update(id, updates);
            const { password: _, ...userWithoutPassword } = updatedUser;

            res.json({
                success: true,
                message: 'Usuário atualizado com sucesso',
                data: userWithoutPassword
            });
        } catch (error) {
            console.error('Erro ao atualizar usuário:', error);
            res.status(500).json({
                success: false,
                message: 'Erro ao atualizar usuário'
            });
        }
    }

    // Search users (demonstrando busca NoSQL)
    async searchUsers(req, res) {
        try {
            const { q, limit = 10 } = req.query;

            if (!q) {
                return res.status(400).json({
                    success: false,
                    message: 'Query de busca obrigatória'
                });
            }

            const users = await this.usersDb.search(q, ['firstName', 'lastName', 'email', 'username']);
            
            // Limitar resultados e remover senhas
            const limitedUsers = users.slice(0, parseInt(limit)).map(({ password, ...user }) => user);

            res.json({
                success: true,
                data: limitedUsers,
                count: limitedUsers.length
            });
        } catch (error) {
            console.error('Erro na busca de usuários:', error);
            res.status(500).json({
                success: false,
                message: 'Erro na busca de usuários'
            });
        }
    }

    // Register with service registry
    registerWithRegistry() {
        serviceRegistry.register(this.serviceName, {
            url: this.serviceUrl,
            version: '1.0.0',
            type: 'user-service',
            endpoints: ['/health', '/auth/register', '/auth/login', '/users', '/search']
        });
    }

    // Start health check reporting
    startHealthReporting() {
        setInterval(() => {
            serviceRegistry.updateHealth(this.serviceName, true);
        }, 30000);
    }

    start() {
        this.app.listen(this.port, () => {
            console.log('=====================================');
            console.log('User Service iniciado');
            console.log(`Porta: ${this.port}`);
            console.log(`URL: ${this.serviceUrl}`);
            console.log(`Database: JSON-NoSQL`);
            console.log('=====================================');
            
            this.registerWithRegistry();
            this.startHealthReporting();
        });
    }
}

// Start service
if (require.main === module) {
    const userService = new UserService();
    userService.start();

    // Graceful shutdown
    process.on('SIGTERM', () => {
        serviceRegistry.unregister('user-service');
        process.exit(0);
    });
    process.on('SIGINT', () => {
        serviceRegistry.unregister('user-service');
        process.exit(0);
    });
}

module.exports = UserService;
