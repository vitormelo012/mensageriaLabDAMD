const rabbitmq = require('../shared/rabbitmqLab');

class NotificationWorker {
    constructor() {
        this.serviceName = 'notification-worker';
        this.queueName = 'notifications_queue';
        this.routingKey = 'list.checkout.#';
    }

    async start() {
        console.log('=====================================');
        console.log('📧 Notification Worker iniciado');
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

            console.log('✅ Worker pronto para processar notificações');
        } catch (error) {
            console.error('❌ Erro ao iniciar worker:', error.message);
            process.exit(1);
        }
    }

    async handleCheckoutEvent(event, msg) {
        try {
            console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            console.log('📧 PROCESSANDO NOTIFICAÇÃO');
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

            const { data } = event;

            // Simular envio de email/notificação
            console.log(`\n📨 Enviando comprovante da lista "${data.listName}" (ID: ${data.listId})`);
            console.log(`   Para: ${data.userEmail}`);
            console.log(`   Loja: ${data.store}`);
            console.log(`   Total de itens: ${data.totalItens}`);
            console.log(`   Itens comprados: ${data.itensComprados}`);
            console.log(`   Total estimado: R$ ${data.totalEstimado.toFixed(2)}`);
            
            console.log(`\n📋 Detalhamento:`);
            data.items.forEach((item, index) => {
                const status = item.checked ? '✅' : '⬜';
                console.log(`   ${index + 1}. ${status} ${item.quantity} ${item.unit} ${item.name} - R$ ${item.subtotal.toFixed(2)}`);
            });

            // Simular delay de processamento
            await this.delay(1000);

            console.log(`\n✅ Email enviado com sucesso!`);
            console.log(`   Timestamp: ${new Date().toISOString()}`);
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        } catch (error) {
            console.error('❌ Erro ao processar notificação:', error.message);
            throw error;
        }
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Iniciar worker
if (require.main === module) {
    const worker = new NotificationWorker();
    worker.start();

    // Graceful shutdown
    process.on('SIGTERM', async () => {
        console.log('\n🛑 Encerrando Notification Worker...');
        await rabbitmq.close();
        process.exit(0);
    });

    process.on('SIGINT', async () => {
        console.log('\n🛑 Encerrando Notification Worker...');
        await rabbitmq.close();
        process.exit(0);
    });
}

module.exports = NotificationWorker;
