#!/usr/bin/env node

// reset-services.js - Script para limpar e testar o sistema
const fs = require('fs');
const path = require('path');
const axios = require('axios');

async function resetAndTest() {
    console.log('='.repeat(60));
    console.log('RESET E TESTE DO SISTEMA DE LISTA DE COMPRAS');
    console.log('='.repeat(60));

    // 1. Limpar registry file
    console.log('\n1. Limpando Service Registry...');
    const registryFile = path.join(__dirname, 'shared', 'services-registry.json');
    
    if (fs.existsSync(registryFile)) {
        fs.unlinkSync(registryFile);
        console.log('✅ Registry file removido:', registryFile);
    } else {
        console.log('ℹ️  Registry file não encontrado');
    }

    // 2. Criar novo registry vazio
    fs.writeFileSync(registryFile, '{}');
    console.log('✅ Novo registry file criado');

    // 3. Aguardar serviços iniciarem
    console.log('\n2. Aguardando serviços iniciarem...');
    console.log('Por favor, inicie os serviços em ordem:');
    console.log('   Terminal 1: cd services/user-service && npm start');
    console.log('   Terminal 2: cd services/list-service && npm start');
    console.log('   Terminal 3: cd services/item-service && npm start');
    console.log('   Terminal 4: cd api-gateway && npm start');
    console.log('\nOu use: npm start (inicia tudo de uma vez)');
    console.log('\nPressione Enter quando todos estiverem rodando...');
    
    // Aguardar input do usuário
    await new Promise(resolve => {
        process.stdin.once('data', () => resolve());
    });

    // 4. Verificar serviços
    console.log('\n3. Verificando serviços...');
    
    const services = [
        { name: 'User Service', url: 'http://127.0.0.1:3001/health' },
        { name: 'List Service', url: 'http://127.0.0.1:3002/health' },
        { name: 'Item Service', url: 'http://127.0.0.1:3003/health' },
        { name: 'API Gateway', url: 'http://127.0.0.1:3000/health' }
    ];

    let allHealthy = true;
    for (const service of services) {
        try {
            const response = await axios.get(service.url, { 
                timeout: 5000,
                family: 4
            });
            console.log(`✅ ${service.name}: OK (${response.status})`);
        } catch (error) {
            console.log(`❌ ${service.name}: ERRO - ${error.message}`);
            allHealthy = false;
        }
    }

    if (!allHealthy) {
        console.log('\n❌ Nem todos os serviços estão saudáveis. Verifique os logs.');
        return;
    }

    // 5. Aguardar registro
    console.log('\n4. Aguardando registro dos serviços...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // 6. Verificar registry
    console.log('\n5. Verificando Service Registry...');
    try {
        const registryResponse = await axios.get('http://127.0.0.1:3000/registry', { 
            timeout: 5000, 
            family: 4 
        });
        
        const registeredServices = registryResponse.data.services;
        console.log(`📊 Serviços registrados: ${Object.keys(registeredServices).length}`);
        
        Object.entries(registeredServices).forEach(([name, info]) => {
            const status = info.healthy ? '✅ HEALTHY' : '❌ UNHEALTHY';
            console.log(`   ${name}: ${status} - ${info.url} (PID: ${info.pid})`);
        });
        
        // Verificar serviços esperados
        const expectedServices = ['user-service', 'list-service', 'item-service'];
        const missing = expectedServices.filter(s => !registeredServices[s]);
        
        if (missing.length > 0) {
            console.log(`\n❌ Serviços não registrados: ${missing.join(', ')}`);
            return;
        }
        
        console.log('✅ Todos os serviços esperados estão registrados');
        
    } catch (error) {
        console.log(`❌ Erro ao verificar registry: ${error.message}`);
        return;
    }

    // 7. Testar comunicação
    console.log('\n6. Testando comunicação...');
    
    // Teste direto
    try {
        const directResponse = await axios.get('http://127.0.0.1:3003/items', { 
            timeout: 5000, 
            family: 4 
        });
        console.log(`✅ Acesso direto ao Item Service: OK (${directResponse.status})`);
    } catch (error) {
        console.log(`❌ Acesso direto falhou: ${error.message}`);
        return;
    }

    // Teste via gateway
    try {
        const gatewayResponse = await axios.get('http://127.0.0.1:3000/api/items', { 
            timeout: 5000, 
            family: 4 
        });
        console.log(`✅ Acesso via Gateway: OK (${gatewayResponse.status})`);
        console.log(`🛒 Itens retornados: ${gatewayResponse.data.data?.length || 0}`);
    } catch (error) {
        console.log(`❌ Acesso via Gateway falhou: ${error.response?.status || 'NO_RESPONSE'}`);
        console.log(`   Erro: ${error.response?.data?.message || error.message}`);
        return;
    }

    console.log('\n' + '='.repeat(60));
    console.log('🎉 TODOS OS TESTES PASSARAM!');
    console.log('✅ Sistema de microsserviços funcionando corretamente');
    console.log('='.repeat(60));
}

// Função para verificar status do registry
function showRegistryStatus() {
    const registryFile = path.join(__dirname, 'shared', 'services-registry.json');
    
    console.log('\n📋 Status do Registry File:');
    console.log('Arquivo:', registryFile);
    
    if (fs.existsSync(registryFile)) {
        try {
            const content = JSON.parse(fs.readFileSync(registryFile, 'utf8'));
            console.log('\n📄 Conteúdo:');
            console.log(JSON.stringify(content, null, 2));
            
            const serviceCount = Object.keys(content).length;
            console.log(`\n📊 Total de serviços registrados: ${serviceCount}`);
        } catch (error) {
            console.log('❌ Erro ao ler arquivo:', error.message);
        }
    } else {
        console.log('❌ Arquivo não existe');
    }
}

// Função para limpar registry
function clearRegistry() {
    const registryFile = path.join(__dirname, 'shared', 'services-registry.json');
    
    console.log('\n🧹 Limpando Service Registry...');
    
    if (fs.existsSync(registryFile)) {
        fs.unlinkSync(registryFile);
        console.log('✅ Registry file removido');
    }
    
    fs.writeFileSync(registryFile, '{}');
    console.log('✅ Novo registry file criado vazio');
    console.log('\n💡 Reinicie todos os serviços para registrá-los novamente');
}

// Função para limpar bancos de dados
function clearDatabases() {
    console.log('\n🗑️  Limpando bancos de dados...');
    
    const dbPaths = [
        path.join(__dirname, 'services', 'user-service', 'database'),
        path.join(__dirname, 'services', 'list-service', 'database'),
        path.join(__dirname, 'services', 'item-service', 'database')
    ];
    
    let cleaned = 0;
    
    dbPaths.forEach(dbPath => {
        if (fs.existsSync(dbPath)) {
            const files = fs.readdirSync(dbPath);
            files.forEach(file => {
                if (file.endsWith('.json')) {
                    fs.unlinkSync(path.join(dbPath, file));
                    cleaned++;
                    console.log(`   ✅ Removido: ${file}`);
                }
            });
        }
    });
    
    console.log(`\n✅ ${cleaned} arquivos de banco de dados removidos`);
    console.log('💡 Os bancos serão recriados automaticamente ao iniciar os serviços');
}

// Função para mostrar ajuda
function showHelp() {
    console.log('\n📖 Uso: node reset-services.js [comando]');
    console.log('\nComandos disponíveis:');
    console.log('  (sem comando)  Executar teste completo do sistema');
    console.log('  status         Mostrar status do registry');
    console.log('  clear          Limpar registry');
    console.log('  cleardb        Limpar bancos de dados');
    console.log('  help           Mostrar esta ajuda');
    console.log('\nExemplos:');
    console.log('  node reset-services.js');
    console.log('  node reset-services.js status');
    console.log('  node reset-services.js clear');
    console.log('  node reset-services.js cleardb');
}

// Executar baseado no argumento
if (require.main === module) {
    const command = process.argv[2];
    
    if (command === 'status') {
        showRegistryStatus();
    } else if (command === 'clear') {
        clearRegistry();
    } else if (command === 'cleardb') {
        clearDatabases();
    } else if (command === 'help' || command === '--help' || command === '-h') {
        showHelp();
    } else if (command) {
        console.log(`❌ Comando desconhecido: ${command}`);
        showHelp();
    } else {
        resetAndTest().catch(error => {
            console.error('\n❌ Erro durante a execução:', error.message);
            process.exit(1);
        });
    }
}

module.exports = { resetAndTest, showRegistryStatus, clearRegistry, clearDatabases };
