const amqp = require('amqplib');

class RabbitMQManager {
    constructor() {
        this.connection = null;
        this.channel = null;
        this.exchange = 'shopping_events';
        this.exchangeType = 'topic';
        this.rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://localhost';
    }

    async connect() {
        try {
            if (this.connection) {
                return this.connection;
            }

            console.log(`🐇 Conectando ao RabbitMQ: ${this.rabbitmqUrl}`);
            this.connection = await amqp.connect(this.rabbitmqUrl);
            
            this.connection.on('error', (err) => {
                console.error('❌ Erro na conexão RabbitMQ:', err.message);
            });

            this.connection.on('close', () => {
                console.log('🔌 Conexão RabbitMQ fechada');
                this.connection = null;
                this.channel = null;
            });

            console.log('✅ Conectado ao RabbitMQ');
            return this.connection;
        } catch (error) {
            console.error('❌ Falha ao conectar no RabbitMQ:', error.message);
            throw error;
        }
    }

    async createChannel() {
        try {
            if (!this.connection) {
                await this.connect();
            }

            if (this.channel) {
                return this.channel;
            }

            this.channel = await this.connection.createChannel();
            
            // Criar exchange do tipo topic
            await this.channel.assertExchange(this.exchange, this.exchangeType, {
                durable: true
            });

            console.log(`✅ Exchange '${this.exchange}' criado/verificado (tipo: ${this.exchangeType})`);
            return this.channel;
        } catch (error) {
            console.error('❌ Erro ao criar canal:', error.message);
            throw error;
        }
    }

    async publish(routingKey, message) {
        try {
            const channel = await this.createChannel();
            
            const messageBuffer = Buffer.from(JSON.stringify(message));
            
            const published = channel.publish(
                this.exchange,
                routingKey,
                messageBuffer,
                {
                    persistent: true,
                    contentType: 'application/json',
                    timestamp: Date.now()
                }
            );

            if (published) {
                console.log(`📤 Mensagem publicada: ${routingKey}`);
                console.log(`   Dados:`, message);
                return true;
            } else {
                console.warn('⚠️  Buffer cheio, mensagem não enviada');
                return false;
            }
        } catch (error) {
            console.error('❌ Erro ao publicar mensagem:', error.message);
            throw error;
        }
    }

    async consume(queueName, routingKey, callback) {
        try {
            const channel = await this.createChannel();

            // Criar fila
            await channel.assertQueue(queueName, {
                durable: true
            });

            // Vincular fila ao exchange com routing key
            await channel.bindQueue(queueName, this.exchange, routingKey);

            console.log(`✅ Fila '${queueName}' vinculada ao exchange '${this.exchange}' com routing key '${routingKey}'`);
            console.log(`👂 Aguardando mensagens...`);

            // Configurar prefetch para processar 1 mensagem por vez
            await channel.prefetch(1);

            // Consumir mensagens
            await channel.consume(queueName, async (msg) => {
                if (msg) {
                    try {
                        const content = JSON.parse(msg.content.toString());
                        console.log(`📥 Mensagem recebida na fila '${queueName}':`, content);

                        // Executar callback
                        await callback(content, msg);

                        // Confirmar processamento (ACK)
                        channel.ack(msg);
                        console.log(`✅ Mensagem processada e confirmada (ACK)`);
                    } catch (error) {
                        console.error('❌ Erro ao processar mensagem:', error.message);
                        
                        // Rejeitar e recolocar na fila (NACK)
                        channel.nack(msg, false, true);
                        console.log(`🔄 Mensagem rejeitada e retornada à fila (NACK)`);
                    }
                }
            }, {
                noAck: false // Requer confirmação manual
            });

        } catch (error) {
            console.error('❌ Erro ao configurar consumer:', error.message);
            throw error;
        }
    }

    async close() {
        try {
            if (this.channel) {
                await this.channel.close();
                this.channel = null;
            }

            if (this.connection) {
                await this.connection.close();
                this.connection = null;
            }

            console.log('🔌 RabbitMQ desconectado');
        } catch (error) {
            console.error('❌ Erro ao fechar conexão:', error.message);
        }
    }
}

// Singleton
const rabbitmq = new RabbitMQManager();

module.exports = rabbitmq;
