const rabbitmq = require('../shared/rabbitmqLab');

class AnalyticsWorker {
    constructor() {
        this.serviceName = 'analytics-worker';
        this.queueName = 'analytics_queue';
        this.routingKey = 'list.checkout.#';
        this.statistics = {
            totalCheckouts: 0,
            totalRevenue: 0,
            totalItems: 0,
            averageBasket: 0
        };
    }

    async start() {
        console.log('=====================================');
        console.log('📊 Analytics Worker iniciado');
        console.log('Queue:', this.queueName);
        console.log('Routing Key:', this.routingKey);
        console.log('=====================================');

        try {
            // Conectar ao RabbitMQ
            await rabbitmq.connect();

            // Começar a consumir mensagens
            await rabbitmq.consume(
                this.queueName,
                this.routingKey,
                this.handleCheckoutEvent.bind(this)
            );

            console.log('✅ Worker pronto para processar analytics');
        } catch (error) {
            console.error('❌ Erro ao iniciar worker:', error.message);
            process.exit(1);
        }
    }

    async handleCheckoutEvent(event, msg) {
        try {
            console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            console.log('📊 PROCESSANDO ANALYTICS');
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

            const { data } = event;

            // Atualizar estatísticas
            this.statistics.totalCheckouts++;
            this.statistics.totalRevenue += data.totalEstimado;
            this.statistics.totalItems += data.totalItens;
            this.statistics.averageBasket = this.statistics.totalRevenue / this.statistics.totalCheckouts;

            console.log(`\n📈 Dashboard atualizado com compra da lista "${data.listName}"`);
            console.log(`   Lista ID: ${data.listId}`);
            console.log(`   Loja: ${data.store}`);
            console.log(`   Valor desta compra: R$ ${data.totalEstimado.toFixed(2)}`);
            console.log(`   Itens desta compra: ${data.totalItens}`);

            // Análise de categorias
            const categorias = {};
            data.items.forEach(item => {
                if (!categorias[item.name]) {
                    categorias[item.name] = {
                        quantity: 0,
                        total: 0
                    };
                }
                categorias[item.name].quantity += item.quantity;
                categorias[item.name].total += item.subtotal;
            });

            console.log(`\n📦 Top 5 produtos desta compra:`);
            const topProducts = Object.entries(categorias)
                .sort((a, b) => b[1].total - a[1].total)
                .slice(0, 5);
            
            topProducts.forEach(([name, stats], index) => {
                console.log(`   ${index + 1}. ${name} - R$ ${stats.total.toFixed(2)} (${stats.quantity} unidades)`);
            });

            // Simular processamento
            await this.delay(800);

            // Mostrar estatísticas globais
            console.log(`\n📊 ESTATÍSTICAS GLOBAIS (Acumuladas)`);
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            console.log(`   Total de checkouts: ${this.statistics.totalCheckouts}`);
            console.log(`   Receita total: R$ ${this.statistics.totalRevenue.toFixed(2)}`);
            console.log(`   Total de itens vendidos: ${this.statistics.totalItems}`);
            console.log(`   Ticket médio: R$ ${this.statistics.averageBasket.toFixed(2)}`);
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        } catch (error) {
            console.error('❌ Erro ao processar analytics:', error.message);
            throw error;
        }
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Iniciar worker
if (require.main === module) {
    const worker = new AnalyticsWorker();
    worker.start();

    // Graceful shutdown
    process.on('SIGTERM', async () => {
        console.log('\n🛑 Encerrando Analytics Worker...');
        await rabbitmq.close();
        process.exit(0);
    });

    process.on('SIGINT', async () => {
        console.log('\n🛑 Encerrando Analytics Worker...');
        await rabbitmq.close();
        process.exit(0);
    });
}

module.exports = AnalyticsWorker;
