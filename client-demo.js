const axios = require('axios');

class ShoppingListClient {
    constructor(gatewayUrl = 'http://127.0.0.1:3000') {
        this.gatewayUrl = gatewayUrl;
        this.authToken = null;
        this.user = null;
        
        // Configurar axios
        this.api = axios.create({
            baseURL: gatewayUrl,
            timeout: 10000,
            family: 4  // Forçar IPv4
        });

        // Interceptor para adicionar token automaticamente
        this.api.interceptors.request.use(config => {
            if (this.authToken) {
                config.headers.Authorization = `Bearer ${this.authToken}`;
            }
            return config;
        });

        // Interceptor para log de erros
        this.api.interceptors.response.use(
            response => response,
            error => {
                if (error.response) {
                    console.log(`❌ Erro ${error.response.status}: ${error.response.data?.message || error.message}`);
                } else {
                    console.log(`❌ Erro de rede: ${error.message}`);
                }
                throw error;
            }
        );
    }

    // ========== USER SERVICE ==========
    
    // Registrar usuário
    async register(userData) {
        try {
            console.log('\n🧑 Registrando usuário...');
            const response = await this.api.post('/api/users/auth/register', userData);
            
            if (response.data.success) {
                this.authToken = response.data.data.token;
                this.user = response.data.data.user;
                console.log('✅ Usuário registrado:', this.user.username);
                console.log(`   Loja preferida: ${this.user.preferences.defaultStore}`);
                console.log(`   Moeda: ${this.user.preferences.currency}`);
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro no registro:', message);
            throw error;
        }
    }

    // Fazer login
    async login(credentials) {
        try {
            console.log('\n🔐 Fazendo login...');
            const response = await this.api.post('/api/users/auth/login', credentials);
            
            if (response.data.success) {
                this.authToken = response.data.data.token;
                this.user = response.data.data.user;
                console.log('✅ Login realizado:', this.user.username);
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro no login:', message);
            throw error;
        }
    }

    // ========== ITEM SERVICE ==========
    
    // Buscar itens do catálogo
    async getItems(filters = {}) {
        try {
            console.log('\n🛒 Buscando itens no catálogo...');
            const response = await this.api.get('/api/items', { params: filters });
            
            if (response.data.success) {
                const items = response.data.data;
                console.log(`✅ ${items.length} itens encontrados`);
                items.slice(0, 5).forEach(item => {
                    console.log(`   - ${item.name} (${item.category}) - R$ ${item.averagePrice.toFixed(2)}/${item.unit}`);
                });
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao buscar itens:', message);
            return { data: [] };
        }
    }

    // Buscar categorias de itens
    async getCategories() {
        try {
            console.log('\n🏷️  Buscando categorias...');
            const response = await this.api.get('/api/items/categories');
            
            if (response.data.success) {
                const categories = response.data.data;
                console.log(`✅ ${categories.length} categorias encontradas`);
                categories.forEach(c => {
                    console.log(`   - ${c.category} (${c.count} itens)`);
                });
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao buscar categorias:', message);
            return { data: [] };
        }
    }

    // Buscar itens por nome
    async searchItems(query) {
        try {
            console.log(`\n🔍 Buscando itens: "${query}"`);
            const response = await this.api.get('/api/items/search', { params: { q: query } });
            
            if (response.data.success) {
                const items = response.data.data;
                console.log(`✅ ${items.length} itens encontrados`);
                items.forEach(item => {
                    console.log(`   - ${item.name} (${item.brand || 'Sem marca'}) - R$ ${item.averagePrice.toFixed(2)}`);
                });
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro na busca:', message);
            return { data: [] };
        }
    }

    // ========== LIST SERVICE ==========
    
    // Criar lista de compras
    async createList(listData) {
        try {
            console.log('\n📝 Criando lista de compras...');
            const response = await this.api.post('/api/lists', listData);
            
            if (response.data.success) {
                const list = response.data.data;
                console.log('✅ Lista criada:', list.name);
                console.log(`   Loja: ${list.store}`);
                console.log(`   Status: ${list.status}`);
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao criar lista:', message);
            throw error;
        }
    }

    // Buscar listas do usuário
    async getLists() {
        try {
            console.log('\n📋 Buscando minhas listas...');
            const response = await this.api.get('/api/lists');
            
            if (response.data.success) {
                const lists = response.data.data;
                console.log(`✅ ${lists.length} listas encontradas`);
                lists.forEach(list => {
                    console.log(`   - ${list.name} [${list.status}] - ${list.items.length} itens`);
                });
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao buscar listas:', message);
            return { data: [] };
        }
    }

    // Adicionar item à lista
    async addItemToList(listId, itemData) {
        try {
            console.log(`\n➕ Adicionando item à lista...`);
            const response = await this.api.post(`/api/lists/${listId}/items`, itemData);
            
            if (response.data.success) {
                const item = response.data.data;
                console.log(`✅ Item adicionado: ${item.name}`);
                console.log(`   Quantidade: ${item.quantity} ${item.unit}`);
                console.log(`   Preço estimado: R$ ${item.estimatedPrice.toFixed(2)}`);
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao adicionar item:', message);
            throw error;
        }
    }

    // Marcar item como comprado
    async checkItem(listId, itemId) {
        try {
            console.log(`\n✔️  Marcando item como comprado...`);
            const response = await this.api.put(`/api/lists/${listId}/items/${itemId}`, { checked: true });
            
            if (response.data.success) {
                console.log('✅ Item marcado como comprado');
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao marcar item:', message);
            throw error;
        }
    }

    // Ver detalhes da lista
    async getListDetails(listId) {
        try {
            console.log(`\n📄 Buscando detalhes da lista...`);
            const response = await this.api.get(`/api/lists/${listId}`);
            
            if (response.data.success) {
                const list = response.data.data;
                console.log(`✅ Lista: ${list.name}`);
                console.log(`   Loja: ${list.store}`);
                console.log(`   Status: ${list.status}`);
                console.log(`   Itens (${list.items.length}):`);
                
                let totalEstimado = 0;
                list.items.forEach(item => {
                    const checked = item.checked ? '✅' : '⬜';
                    const subtotal = item.quantity * item.estimatedPrice;
                    totalEstimado += subtotal;
                    console.log(`      ${checked} ${item.quantity} ${item.unit} ${item.name} - R$ ${subtotal.toFixed(2)}`);
                });
                
                console.log(`   Total estimado: R$ ${totalEstimado.toFixed(2)}`);
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao buscar detalhes:', message);
            throw error;
        }
    }

    // Finalizar checkout da lista (mensageria assíncrona)
    async checkoutList(listId) {
        try {
            console.log(`\n🛒 Finalizando checkout da lista...`);
            const response = await this.api.post(`/api/lists/${listId}/checkout`);
            
            if (response.data.success) {
                const data = response.data.data;
                console.log('✅ Checkout aceito para processamento!');
                console.log(`   Status HTTP: ${response.status} (Accepted)`);
                console.log(`   Lista ID: ${data.listId}`);
                console.log(`   Status: ${data.status}`);
                console.log(`   Total estimado: R$ ${data.totalEstimado.toFixed(2)}`);
                console.log(`   Total de itens: ${data.totalItens}`);
                console.log(`   Itens comprados: ${data.itensComprados}`);
                console.log('\n💡 Mensagem publicada no RabbitMQ!');
                console.log('   📧 Notification Worker: processando email...');
                console.log('   📊 Analytics Worker: calculando estatísticas...');
                console.log('   ⚡ Processamento assíncrono em andamento...');
                return response.data;
            }
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            console.log('❌ Erro ao fazer checkout:', message);
            throw error;
        }
    }

    // ========== HEALTH CHECK ==========

    // Verificar saúde dos serviços
    async checkHealth() {
        try {
            console.log('\n🏥 Verificando saúde dos serviços...');
            
            // Gateway health
            const healthResponse = await this.api.get('/health');
            console.log('✅ Gateway: OK');
            console.log(`   Uptime: ${Math.floor(healthResponse.data.uptime)}s`);
            
            // Registry info
            const registryResponse = await this.api.get('/registry');
            const services = registryResponse.data.services;
            
            console.log('\n📋 Serviços registrados:');
            Object.entries(services).forEach(([name, info]) => {
                const status = info.healthy ? '✅' : '❌';
                console.log(`   ${status} ${name}: ${info.url}`);
            });
            
            const gatewayHealth = healthResponse.data;
            const registryInfo = registryResponse.data;
            
            return { gatewayHealth, registryInfo };
        } catch (error) {
            console.log('❌ Erro ao verificar saúde:', error.message);
            throw error;
        }
    }

    // ========== DEMONSTRAÇÃO COMPLETA ==========

    async runDemo() {
        console.log('╔════════════════════════════════════════╗');
        console.log('║  Sistema de Lista de Compras          ║');
        console.log('║  Arquitetura de Microsserviços        ║');
        console.log('╚════════════════════════════════════════╝');

        try {
            // 1. Verificar saúde dos serviços
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 1: Verificação de Saúde       │');
            console.log('└─────────────────────────────────────┘');
            await this.checkHealth();
            await this.delay(2000);

            // 2. Registrar novo usuário
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 2: Registro de Usuário        │');
            console.log('└─────────────────────────────────────┘');
            const newUser = {
                email: `maria${Date.now()}@email.com`,
                username: `maria${Date.now()}`,
                password: 'senha123',
                firstName: 'Maria',
                lastName: 'Silva',
                preferences: {
                    defaultStore: 'Supermercado Extra',
                    currency: 'BRL'
                }
            };
            await this.register(newUser);
            await this.delay(1500);

            // 3. Buscar categorias de itens
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 3: Explorar Categorias        │');
            console.log('└─────────────────────────────────────┘');
            await this.getCategories();
            await this.delay(1500);

            // 4. Buscar itens do catálogo
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 4: Listar Itens Disponíveis   │');
            console.log('└─────────────────────────────────────┘');
            const itemsResponse = await this.getItems({ limit: 10 });
            const catalogItems = itemsResponse?.data || [];
            if (catalogItems.length === 0) {
                console.log('⚠️  Nenhum item encontrado no catálogo. Verifique se o Item Service está rodando.');
            }
            await this.delay(1500);

            // 5. Buscar itens específicos
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 5: Buscar Itens por Nome      │');
            console.log('└─────────────────────────────────────┘');
            await this.searchItems('arroz');
            await this.delay(1500);

            // 6. Criar lista de compras
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 6: Criar Lista de Compras     │');
            console.log('└─────────────────────────────────────┘');
            const newList = {
                name: 'Compras da Semana',
                store: this.user.preferences.defaultStore
            };
            const listResponse = await this.createList(newList);
            const listId = listResponse?.data?.id;
            if (!listId) {
                console.log('⚠️  Erro ao criar lista. Encerrando demonstração.');
                return;
            }
            await this.delay(1500);

            // 7. Adicionar itens à lista
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 7: Adicionar Itens à Lista    │');
            console.log('└─────────────────────────────────────┘');
            
            if (catalogItems.length === 0) {
                console.log('⚠️  Sem itens no catálogo para adicionar. Pulando esta etapa.');
            } else {
                // Adicionar 5 itens diferentes
                const itemsToAdd = [
                    { itemId: catalogItems[0]?.id, quantity: 2 },  // Arroz
                    { itemId: catalogItems[1]?.id, quantity: 1 },  // Feijão
                    { itemId: catalogItems[2]?.id, quantity: 3 },  // Macarrão
                    { itemId: catalogItems[8]?.id, quantity: 2 },  // Sabonete
                    { itemId: catalogItems[15]?.id, quantity: 6 }  // Coca-Cola
                ];

                for (const item of itemsToAdd) {
                    if (item.itemId) {
                        await this.addItemToList(listId, item);
                        await this.delay(800);
                    }
                }
            }

            // 8. Ver lista completa
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 8: Visualizar Lista Completa  │');
            console.log('└─────────────────────────────────────┘');
            const listDetails = await this.getListDetails(listId);
            await this.delay(1500);

            // 9. Marcar alguns itens como comprados
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 9: Marcar Itens como Comprados│');
            console.log('└─────────────────────────────────────┘');
            const listItems = listDetails?.data?.items || [];
            if (listItems.length > 0) {
                await this.checkItem(listId, listItems[0].id);
                await this.delay(800);
            } else {
                console.log('⚠️  Nenhum item na lista para marcar.');
            }
            if (listItems.length > 1) {
                await this.checkItem(listId, listItems[1].id);
                await this.delay(800);
            }

            // 10. Ver lista atualizada
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 10: Lista Atualizada          │');
            console.log('└─────────────────────────────────────┘');
            await this.getListDetails(listId);
            await this.delay(1500);

            // 11. Listar todas as listas do usuário
            console.log('\n┌─────────────────────────────────────┐');
            console.log('│ ETAPA 11: Minhas Listas             │');
            console.log('└─────────────────────────────────────┘');
            await this.getLists();
            await this.delay(1500);

            // 12. Checkout com Mensageria (se --messaging for passado)
            const useMessaging = process.argv.includes('--messaging');
            if (useMessaging) {
                console.log('\n┌─────────────────────────────────────┐');
                console.log('│ ETAPA 12: Checkout com RabbitMQ     │');
                console.log('└─────────────────────────────────────┘');
                console.log('🐇 Ativando fluxo de mensageria assíncrona...');
                await this.delay(1000);
                
                await this.checkoutList(listId);
                
                console.log('\n⏳ Aguardando workers processarem (5 segundos)...');
                await this.delay(5000);
                
                console.log('\n💡 Verifique os terminais dos workers:');
                console.log('   📧 Notification Worker - Email enviado');
                console.log('   📊 Analytics Worker - Dashboard atualizado');
                console.log('\n💡 Acesse RabbitMQ Management:');
                console.log('   http://localhost:15672 (guest/guest)');
                console.log('   Exchange: shopping_events');
                console.log('   Filas: notifications_queue, analytics_queue');
            }

            // Resumo final
            console.log('\n╔════════════════════════════════════════╗');
            console.log('║  ✅ DEMONSTRAÇÃO CONCLUÍDA COM SUCESSO ║');
            console.log('╚════════════════════════════════════════╝');
            console.log('\n📋 Recursos demonstrados:');
            console.log('   ✅ Microsserviços independentes (User, List, Item)');
            console.log('   ✅ API Gateway com roteamento inteligente');
            console.log('   ✅ Autenticação JWT entre serviços');
            console.log('   ✅ Service Discovery e Registry');
            console.log('   ✅ NoSQL (JSON) - Database per Service');
            console.log('   ✅ Comunicação inter-serviços (List ↔ Item)');
            console.log('   ✅ Catálogo de 23 produtos brasileiros');
            console.log('   ✅ Gestão completa de listas de compras');
            console.log('   ✅ Cálculo de preços e totais');
            console.log('   ✅ Marcação de itens comprados');
            
            if (useMessaging) {
                console.log('   ✅ Mensageria assíncrona com RabbitMQ');
                console.log('   ✅ Event-driven architecture');
                console.log('   ✅ Notification Worker (email/SMS)');
                console.log('   ✅ Analytics Worker (estatísticas)');
            }
            
            console.log('\n💡 Acesse o sistema via API Gateway:');
            console.log('   http://127.0.0.1:3000');

        } catch (error) {
            console.error('\n❌ Erro na demonstração:', error.message);
            console.log('\n🔧 Troubleshooting:');
            console.log('   1. Verifique se todos os serviços estão rodando:');
            console.log('      npm start');
            console.log('   2. Ou inicie individualmente:');
            console.log('      npm run start:user    (porta 3001)');
            console.log('      npm run start:list    (porta 3002)');
            console.log('      npm run start:item    (porta 3003)');
            console.log('      npm run start:gateway (porta 3000)');
            console.log('   3. Verificar saúde dos serviços:');
            console.log('      http://127.0.0.1:3001/health');
            console.log('      http://127.0.0.1:3002/health');
            console.log('      http://127.0.0.1:3003/health');
            console.log('      http://127.0.0.1:3000/health');
        }
    }

    // Helper para delay
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Executar demonstração
async function main() {
    // Verificar se os argumentos foram passados
    const args = process.argv.slice(2);
    
    if (args.includes('--help') || args.includes('-h')) {
        console.log('╔════════════════════════════════════════╗');
        console.log('║  Cliente Demo - Lista de Compras      ║');
        console.log('╚════════════════════════════════════════╝');
        console.log('\nUso: node client-demo.js [opções]');
        console.log('');
        console.log('Opções:');
        console.log('  --health     Verificar saúde dos serviços');
        console.log('  --items      Listar itens do catálogo');
        console.log('  --search     Buscar itens (use: --search=termo)');
        console.log('  --lists      Listar suas listas (requer login)');
        console.log('  --help, -h   Mostrar esta ajuda');
        console.log('');
        console.log('Sem argumentos: Executar demonstração completa');
        console.log('');
        console.log('Exemplos:');
        console.log('  node client-demo.js              # Demo completo');
        console.log('  node client-demo.js --health     # Apenas health check');
        console.log('  node client-demo.js --items      # Listar catálogo');
        console.log('  node client-demo.js --search=arroz  # Buscar arroz');
        return;
    }

    const client = new ShoppingListClient();
    
    try {
        if (args.includes('--health')) {
            await client.checkHealth();
        } else if (args.includes('--items')) {
            await client.getItems();
            await client.getCategories();
        } else if (args.some(arg => arg.startsWith('--search'))) {
            const searchArg = args.find(arg => arg.startsWith('--search'));
            const searchTerm = searchArg.includes('=') ? searchArg.split('=')[1] : 'arroz';
            await client.searchItems(searchTerm);
        } else if (args.includes('--lists')) {
            console.log('⚠️  Para listar suas listas, você precisa fazer login primeiro.');
            console.log('Execute a demonstração completa: node client-demo.js');
        } else {
            // Demonstração completa
            await client.runDemo();
        }
    } catch (error) {
        console.error('\n❌ Erro na execução:', error.message);
        process.exit(1);
    }
}

// Executar se chamado diretamente
if (require.main === module) {
    main().catch(error => {
        console.error('❌ Erro crítico:', error.message);
        process.exit(1);
    });
}

module.exports = ShoppingListClient;
