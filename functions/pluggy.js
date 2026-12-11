/* --- VERSÃO 1 ---- */
/* const { PluggyClient } = require("pluggy-sdk");

const IMPORT_CATEGORY_NAME = "Importado (Open Finance)";
const SYNC_LOOKBACK_DAYS = 3;
const FIRESTORE_BATCH_LIMIT = 400;

function toDateOnly(value) {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

async function ensureImportCategoria(db) {
    const snap = await db.collection("categorias")
        .where("nomeCategoria", "==", IMPORT_CATEGORY_NAME)
        .limit(1).get();

    if (!snap.empty) return { id: snap.docs[0].id, nomeCategoria: IMPORT_CATEGORY_NAME };

    const ref = await db.collection("categorias").add({ nomeCategoria: IMPORT_CATEGORY_NAME });
    return { id: ref.id, nomeCategoria: IMPORT_CATEGORY_NAME };
}

function buildTransactionPayload({ tx, account, categoria, ownerUID, label }) {
    const isCredit = tx.type === "CREDIT";
    const dataTx = toDateOnly(tx.date);
    const valor = Math.abs(tx.amount);

    const payload = {
        created: new Date(),
        categoria: categoria.nomeCategoria,
        categoriaID: categoria.id,
        tipo: isCredit ? "Receita" : "Despesa",
        descricao: tx.description || "Transação importada",
        valor,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        pluggyTransactionId: tx.id,
    };

    if (isCredit) {
        payload.status = "Recebido";
        payload.dataRecebimento = dataTx;
        payload.dataPrevisao = dataTx;
    } else {
        payload.status = "Paga";
        payload.dataPagamento = dataTx;
        payload.dataVencimento = dataTx;
    }
    return { isCredit, payload };
}

function buildAccountPayload({ account, ownerUID, label }) {
    return {
        descricao: account.name || account.bankData?.name || "Conta Bancária",
        valor: account.balance || 0,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        tipoConta: account.type || "UNKNOWN",
        moeda: account.currencyCode || "BRL",
        dataAtualizacao: new Date(),
    };
}

  // ALGORITMO DE CONCILIAÇÃO INTELIGENTE (AGORA CRUZA POR NOME OU VALOR)
async function findMatchingManualEntry(db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, txDesc) {
    const statusValidos = isCredit ? ["À Receber", "Atrasada"] : ["Em Aberto", "Atrasada"];
    
    const snapshot = await db.collection(collectionName).where("userID", "==", ownerUID).get();
    if (snapshot.empty) return null;

    const txDate = new Date(dataTx).getTime();
    
    // Normaliza o nome do banco: tudo minúsculo e sem acentos (Ex: "ITAÚ" vira "itau")
    const descBanco = (txDesc || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    let melhorMatch = null;
    let menorDiferenca = 15 * 24 * 60 * 60 * 1000; // Tolerância de 15 dias

    snapshot.forEach(doc => {
        if (idsJaConciliados.has(doc.id)) return;

        const data = doc.data();
        
        if (!statusValidos.includes(data.status)) return;

        // Normaliza o nome da sua despesa manual
        const descManual = (data.descricao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        
        // CONDIÇÃO 1: O valor bate exatamente?
        const valorBate = Number(data.valor) === Number(valorTx);
        
        // CONDIÇÃO 2: O seu nome manual está contido no texto do banco? 
        // (Exigimos pelo menos 3 letras na sua descrição para evitar que "a" dê match em tudo)
        const nomeBate = descManual.length >= 3 && descBanco.includes(descManual);

        // Se o VALOR bater OU o NOME bater, é um match!
        if (valorBate || nomeBate) {
            const dataManual = isCredit ? data.dataPrevisao : data.dataVencimento;
            if (!dataManual) return;
            
            const manualDate = new Date(dataManual).getTime();
            const diferenca = Math.abs(txDate - manualDate);
            
            if (diferenca <= menorDiferenca) {
                menorDiferenca = diferenca;
                melhorMatch = doc.id;
            }
        }
    });
    
    return melhorMatch;
}

async function commitInChunks(db, docsToWrite) {
    for (let i = 0; i < docsToWrite.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = docsToWrite.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = db.batch();
        for (const { ref, payload } of chunk) {
            batch.set(ref, payload, { merge: true });
        }
        await batch.commit();
    }
}

    async function syncCredentialSet({ db, ownerUID, label, clientId, clientSecret, itemIds }) {
    if (!itemIds || itemIds.length === 0) throw new Error(`Nenhum itemId configurado para "${label}"`);

    const client = new PluggyClient({ clientId, clientSecret });
    const categoria = await ensureImportCategoria(db);

    const dateFromObj = new Date();
    dateFromObj.setDate(dateFromObj.getDate() - SYNC_LOOKBACK_DAYS);
    const dateFrom = dateFromObj.toISOString().slice(0, 10);

    let accountsProcessed = 0;
    const docsToWrite = [];
    
    // MEMÓRIA: Guarda os IDs das contas manuais que já ganharam baixa nesta rodada
    const idsJaConciliados = new Set();

    for (const itemId of itemIds) {
        const accountsResponse = await client.fetchAccounts(itemId);
        const accounts = accountsResponse?.results ?? accountsResponse ?? [];

        for (const account of accounts) {
            
            if (account.type !== "BANK") continue; 
            
            accountsProcessed += 1;

            const accountRef = db.collection("contas_bancarias").doc(`pluggy_acc_${account.id}`);
            const accountPayload = buildAccountPayload({ account, ownerUID, label });
            docsToWrite.push({ ref: accountRef, payload: accountPayload });

            const transactions = await client.fetchAllTransactions(account.id, { dateFrom });
            const txList = transactions?.results ?? transactions ?? [];

            for (const tx of txList) {
                const isCredit = tx.type === "CREDIT";
                const collectionName = isCredit ? "receitas" : "despesas";
                const valorTx = Math.abs(tx.amount);
                const dataTx = toDateOnly(tx.date);

                const jaProcessada = await db.collection(collectionName).where("pluggyTransactionId", "==", tx.id).limit(1).get();
                if (!jaProcessada.empty) continue;

                // Passamos o Set idsJaConciliados E a descrição do banco (tx.description)
                const manualDocId = await findMatchingManualEntry(
                    db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, tx.description
                );

                if (manualDocId) {
                    idsJaConciliados.add(manualDocId); 
                    
                    const ref = db.collection(collectionName).doc(manualDocId);
                    const updatePayload = {
                        status: isCredit ? "Recebido" : "Paga",
                        pluggyTransactionId: tx.id,
                        origem: "manual_conciliado",
                        valor: valorTx // Atualiza o valor para o que realmente foi cobrado pelo banco!
                    };
                    if (isCredit) updatePayload.dataRecebimento = dataTx;
                    else updatePayload.dataPagamento = dataTx;
                    
                    docsToWrite.push({ ref, payload: updatePayload });
                } else {
                    const ref = db.collection(collectionName).doc(`pluggy_${tx.id}`);
                    const { payload } = buildTransactionPayload({ tx, account, categoria, ownerUID, label });
                    docsToWrite.push({ ref, payload });
                }
            }
        }
    }

    await commitInChunks(db, docsToWrite);
    const transactionsWritten = docsToWrite.length - accountsProcessed;

    return { label, accountsProcessed, transactionsWritten };
}

module.exports = { syncCredentialSet };
 */


/* --- VERSÃO 2 ---- */
/* const { PluggyClient } = require("pluggy-sdk");

const IMPORT_CATEGORY_NAME = "Importado (Open Finance)";
const SYNC_LOOKBACK_DAYS = 3;
const FIRESTORE_BATCH_LIMIT = 400;

function toDateOnly(value) {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

async function ensureImportCategoria(db) {
    const snap = await db.collection("categorias").where("nomeCategoria", "==", IMPORT_CATEGORY_NAME).limit(1).get();
    if (!snap.empty) return { id: snap.docs[0].id, nomeCategoria: IMPORT_CATEGORY_NAME };
    const ref = await db.collection("categorias").add({ nomeCategoria: IMPORT_CATEGORY_NAME });
    return { id: ref.id, nomeCategoria: IMPORT_CATEGORY_NAME };
}

// NOVA FUNÇÃO: Deteta se a transação é um gasto avulso pelo nome
function isGastoAvulso(descricao) {
    if (!descricao) return false;
    // Normaliza para minúsculas e remove acentos (ex: "Crédito" vira "credito")
    const desc = descricao.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    return desc.includes("compra debito") || 
           desc.includes("compra credito") || 
           desc.includes("pagamento de fatura") ||
           desc.includes("pix enviado");
}

// MODIFICADO: Agora recebe o "tipoDocumento" para saber se é Receita, Despesa ou Gasto Avulso
function buildTransactionPayload({ tx, account, categoria, ownerUID, label, tipoDocumento }) {
    const isCredit = tx.type === "CREDIT";
    const dataTx = toDateOnly(tx.date);
    const valor = Math.abs(tx.amount);

    const payload = {
        created: new Date(),
        categoria: categoria.nomeCategoria,
        categoriaID: categoria.id,
        tipo: tipoDocumento, // Pode ser "Receita", "Despesa" ou "Gasto Avulso"
        descricao: tx.description || "Transação importada",
        valor,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        pluggyTransactionId: tx.id,
    };

    if (isCredit) {
        payload.status = "Recebido";
        payload.dataRecebimento = dataTx;
        payload.dataPrevisao = dataTx;
    } else {
        payload.status = "Paga";
        payload.dataPagamento = dataTx;
        payload.dataVencimento = dataTx;
    }
    return { isCredit, payload };
}

function buildAccountPayload({ account, ownerUID, label }) {
    return {
        descricao: account.name || account.bankData?.name || "Conta Bancária",
        valor: account.balance || 0,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        tipoConta: account.type || "UNKNOWN",
        moeda: account.currencyCode || "BRL",
        dataAtualizacao: new Date(),
    };
}

async function findMatchingManualEntry(db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, txDesc) {
    const statusValidos = isCredit ? ["À Receber", "Atrasada"] : ["Em Aberto", "Atrasada"];
    const snapshot = await db.collection(collectionName).where("userID", "==", ownerUID).get();
    
    if (snapshot.empty) return null;

    const txDate = new Date(dataTx).getTime();
    const descBanco = (txDesc || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    let melhorMatch = null;
    let menorDiferenca = 15 * 24 * 60 * 60 * 1000; 

    snapshot.forEach(doc => {
        if (idsJaConciliados.has(doc.id)) return;
        const data = doc.data();
        if (!statusValidos.includes(data.status)) return;

        const descManual = (data.descricao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const valorBate = Number(data.valor) === Number(valorTx);
        const nomeBate = descManual.length >= 3 && descBanco.includes(descManual);

        if (valorBate || nomeBate) {
            const dataManual = isCredit ? data.dataPrevisao : data.dataVencimento;
            if (!dataManual) return;
            const manualDate = new Date(dataManual).getTime();
            const diferenca = Math.abs(txDate - manualDate);
            
            if (diferenca <= menorDiferenca) {
                menorDiferenca = diferenca;
                melhorMatch = doc.id;
            }
        }
    });
    return melhorMatch;
}

async function commitInChunks(db, docsToWrite) {
    for (let i = 0; i < docsToWrite.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = docsToWrite.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = db.batch();
        for (const { ref, payload } of chunk) {
            batch.set(ref, payload, { merge: true });
        }
        await batch.commit();
    }
}

async function syncCredentialSet({ db, ownerUID, label, clientId, clientSecret, itemIds }) {
    if (!itemIds || itemIds.length === 0) throw new Error(`Nenhum itemId configurado para "${label}"`);

    const client = new PluggyClient({ clientId, clientSecret });
    const categoria = await ensureImportCategoria(db);
    const dateFromObj = new Date();
    dateFromObj.setDate(dateFromObj.getDate() - SYNC_LOOKBACK_DAYS);
    const dateFrom = dateFromObj.toISOString().slice(0, 10);

    let accountsProcessed = 0;
    const docsToWrite = [];
    const idsJaConciliados = new Set();

    for (const itemId of itemIds) {
        const accountsResponse = await client.fetchAccounts(itemId);
        const accounts = accountsResponse?.results ?? accountsResponse ?? [];

        for (const account of accounts) {
            if (account.type !== "BANK") continue; 
            accountsProcessed += 1;

            const accountRef = db.collection("contas_bancarias").doc(`pluggy_acc_${account.id}`);
            const accountPayload = buildAccountPayload({ account, ownerUID, label });
            docsToWrite.push({ ref: accountRef, payload: accountPayload });

            const transactions = await client.fetchAllTransactions(account.id, { dateFrom });
            const txList = transactions?.results ?? transactions ?? [];

            for (const tx of txList) {
                const isCredit = tx.type === "CREDIT";
                
                // NOVIDADE: Roteamento inteligente de Coleção e Tipo
                let collectionName = isCredit ? "receitas" : "despesas";
                let tipoDocumento = isCredit ? "Receita" : "Despesa";

                if (!isCredit && isGastoAvulso(tx.description)) {
                    collectionName = "gastos_avulsos";
                    tipoDocumento = "Gasto Avulso";
                }

                const valorTx = Math.abs(tx.amount);
                const dataTx = toDateOnly(tx.date);

                const jaProcessada = await db.collection(collectionName).where("pluggyTransactionId", "==", tx.id).limit(1).get();
                if (!jaProcessada.empty) continue;

                const manualDocId = await findMatchingManualEntry(db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, tx.description);

                if (manualDocId) {
                    idsJaConciliados.add(manualDocId); 
                    const ref = db.collection(collectionName).doc(manualDocId);
                    const updatePayload = {
                        status: isCredit ? "Recebido" : "Paga",
                        pluggyTransactionId: tx.id,
                        origem: "manual_conciliado",
                        valor: valorTx 
                    };
                    if (isCredit) updatePayload.dataRecebimento = dataTx;
                    else updatePayload.dataPagamento = dataTx;
                    
                    docsToWrite.push({ ref, payload: updatePayload });
                } else {
                    const ref = db.collection(collectionName).doc(`pluggy_${tx.id}`);
                    // Enviamos o tipoDocumento correto para a função
                    const { payload } = buildTransactionPayload({ tx, account, categoria, ownerUID, label, tipoDocumento });
                    docsToWrite.push({ ref, payload });
                }
            }
        }
    }

    await commitInChunks(db, docsToWrite);
    const transactionsWritten = docsToWrite.length - accountsProcessed;
    return { label, accountsProcessed, transactionsWritten };
}

module.exports = { syncCredentialSet }; */


/* --- VERSÃO 3 ---- 
const { PluggyClient } = require("pluggy-sdk");

const IMPORT_CATEGORY_NAME = "Importado (Open Finance)";
const SYNC_LOOKBACK_DAYS = 3;
const FIRESTORE_BATCH_LIMIT = 400;

function toDateOnly(value) {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

async function ensureImportCategoria(db) {
    const snap = await db.collection("categorias").where("nomeCategoria", "==", IMPORT_CATEGORY_NAME).limit(1).get();
    if (!snap.empty) return { id: snap.docs[0].id, nomeCategoria: IMPORT_CATEGORY_NAME };
    const ref = await db.collection("categorias").add({ nomeCategoria: IMPORT_CATEGORY_NAME });
    return { id: ref.id, nomeCategoria: IMPORT_CATEGORY_NAME };
}

function isGastoAvulso(descricao) {
    if (!descricao) return false;
    const desc = descricao.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    return desc.includes("compra debito") || 
           desc.includes("compra credito") || 
           desc.includes("pix enviado") ||
           desc.includes("pagamento de fatura");
}

function buildTransactionPayload({ tx, account, categoria, ownerUID, label, tipoDocumento }) {
    const isCredit = tx.type === "CREDIT";
    const dataTx = toDateOnly(tx.date);
    const valor = Math.abs(tx.amount);

    const payload = {
        created: new Date(),
        categoria: categoria.nomeCategoria,
        categoriaID: categoria.id,
        tipo: tipoDocumento,
        descricao: tx.description || "Transação importada",
        valor,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        pluggyTransactionId: tx.id,
    };

    if (isCredit) {
        payload.status = "Recebido";
        payload.dataRecebimento = dataTx;
        payload.dataPrevisao = dataTx;
    } else {
        payload.status = "Paga";
        payload.dataPagamento = dataTx;
        payload.dataVencimento = dataTx;
    }
    return { isCredit, payload };
}

function buildAccountPayload({ account, ownerUID, label }) {
    return {
        descricao: account.name || account.bankData?.name || "Conta Bancária",
        valor: account.balance || 0,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        tipoConta: account.type || "UNKNOWN",
        moeda: account.currencyCode || "BRL",
        dataAtualizacao: new Date(),
    };
}

async function findMatchingManualEntry(db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, txDesc) {
    const statusValidos = isCredit ? ["À Receber", "Atrasada"] : ["Em Aberto", "Atrasada"];
    const snapshot = await db.collection(collectionName).where("userID", "==", ownerUID).get();
    
    if (snapshot.empty) return null;

    const txDate = new Date(dataTx).getTime();
    const descBanco = (txDesc || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    let melhorMatch = null;
    let menorDiferenca = 15 * 24 * 60 * 60 * 1000; 

    snapshot.forEach(doc => {
        if (idsJaConciliados.has(doc.id)) return;
        const data = doc.data();
        if (!statusValidos.includes(data.status)) return;

        const descManual = (data.descricao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const valorBate = Number(data.valor) === Number(valorTx);
        const nomeBate = descManual.length >= 3 && descBanco.includes(descManual);

        if (valorBate || nomeBate) {
            const dataManual = isCredit ? data.dataPrevisao : data.dataVencimento;
            if (!dataManual) return;
            const manualDate = new Date(dataManual).getTime();
            const diferenca = Math.abs(txDate - manualDate);
            
            if (diferenca <= menorDiferenca) {
                menorDiferenca = diferenca;
                melhorMatch = doc.id;
            }
        }
    });
    return melhorMatch;
}

async function commitInChunks(db, docsToWrite) {
    for (let i = 0; i < docsToWrite.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = docsToWrite.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = db.batch();
        for (const { ref, payload } of chunk) {
            batch.set(ref, payload, { merge: true });
        }
        await batch.commit();
    }
}

async function syncCredentialSet({ db, ownerUID, label, clientId, clientSecret, itemIds }) {
    if (!itemIds || itemIds.length === 0) throw new Error(`Nenhum itemId configurado para "${label}"`);

    const client = new PluggyClient({ clientId, clientSecret });
    const categoria = await ensureImportCategoria(db);
    const dateFromObj = new Date();
    dateFromObj.setDate(dateFromObj.getDate() - SYNC_LOOKBACK_DAYS);
    const dateFrom = dateFromObj.toISOString().slice(0, 10);

    let accountsProcessed = 0;
    const docsToWrite = [];
    const idsJaConciliados = new Set();

    for (const itemId of itemIds) {
        const accountsResponse = await client.fetchAccounts(itemId);
        const accounts = accountsResponse?.results ?? accountsResponse ?? [];

        for (const account of accounts) {
            // 1. ALTERAÇÃO AQUI: Agora deixamos passar tanto contas bancárias quanto cartões
            if (account.type !== "BANK" && account.type !== "CREDIT") continue; 
            
            accountsProcessed += 1;

            // 2. ALTERAÇÃO AQUI: Roteamento inteligente para salvar no lugar certo
            const nomeColecaoConta = account.type === "CREDIT" ? "cartoes_credito" : "contas_bancarias";
            
            const accountRef = db.collection(nomeColecaoConta).doc(`pluggy_acc_${account.id}`);
            const accountPayload = buildAccountPayload({ account, ownerUID, label });
            docsToWrite.push({ ref: accountRef, payload: accountPayload });

            if (account.type === "CREDIT") continue;

            const transactions = await client.fetchAllTransactions(account.id, { dateFrom });
            const txList = transactions?.results ?? transactions ?? [];

            for (const tx of txList) {
                const isCredit = tx.type === "CREDIT";
                
                let collectionName = isCredit ? "receitas" : "despesas";
                let tipoDocumento = isCredit ? "Receita" : "Despesa";

                if (!isCredit && isGastoAvulso(tx.description)) {
                    collectionName = "gastos_avulsos";
                    tipoDocumento = "Gasto Avulso";
                }

                const valorTx = Math.abs(tx.amount);
                const dataTx = toDateOnly(tx.date);

                const jaProcessada = await db.collection(collectionName).where("pluggyTransactionId", "==", tx.id).limit(1).get();
                if (!jaProcessada.empty) continue;

                const manualDocId = await findMatchingManualEntry(db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, tx.description);

                if (manualDocId) {
                    idsJaConciliados.add(manualDocId); 
                    const ref = db.collection(collectionName).doc(manualDocId);
                    const updatePayload = {
                        status: isCredit ? "Recebido" : "Paga",
                        pluggyTransactionId: tx.id,
                        origem: "manual_conciliado",
                        valor: valorTx 
                    };
                    if (isCredit) updatePayload.dataRecebimento = dataTx;
                    else updatePayload.dataPagamento = dataTx;
                    
                    docsToWrite.push({ ref, payload: updatePayload });
                } else {
                    const ref = db.collection(collectionName).doc(`pluggy_${tx.id}`);
                    const { payload } = buildTransactionPayload({ tx, account, categoria, ownerUID, label, tipoDocumento });
                    docsToWrite.push({ ref, payload });
                }
            }
        }
    }

    await commitInChunks(db, docsToWrite);
    const transactionsWritten = docsToWrite.length - accountsProcessed;
    return { label, accountsProcessed, transactionsWritten };
}

module.exports = { syncCredentialSet }; */

/* VERSÃO 4 */

const { PluggyClient } = require("pluggy-sdk");

const IMPORT_CATEGORY_NAME = "Importado (Open Finance)";
const SYNC_LOOKBACK_DAYS = 10; // Aumentado de 3 para 10 dias para não perder fins de semana/feriados
const FIRESTORE_BATCH_LIMIT = 400;

const DICIONARIO_CATEGORIAS_GASTOS = [
	{
		categoria: "Alimentação",
		palavras: [
			"ifood", "rappi", "ze delivery", "mercado", "supermercado",
			"atacadao", "assai", "carrefour", "pao de acucar", "padaria",
			"acougue", "hortifruti", "restaurante", "lanchonete", "burger",
			"mc donalds", "bk ", "pizza", "cafe", "sorvete", "mercearia", 
            "savegnago", "covabra", "panificadora", "gelomania",
            // Categorias em inglês da Pluggy
			"food", "restaurant", "supermarket", "groceries", "bakery"
		]
	},
	{
		categoria: "Transporte",
		palavras: [
			"uber", "99app", "99pop", "posto", "combustivel", "shell",
			"ipiranga", "petrobras", "estacionamento", "estapar", "sem parar",
			"veloe", "pedagio", "ipva", "detran", "mecanica", "auto pecas",
			"lavacar", "borracharia", "um pneus",
            // Categorias em inglês da Pluggy
			"fuel", "parking", "automotive", "taxi", "transport",
		]
	},
	{
		categoria: "Saúde",
		palavras: [
			"farmacia", "drogaria", "droga raia", "drogasil", "pague menos",
			"ultrafarma", "panvel", "hospital", "clinica", "laboratorio",
			"exame", "consulta", "dentista", "odont", "unimed", "bradesco saude",
			"amil", "sulamerica", "academia", "smartfit", "wellhub", "totalpass", "drogalim",
            // Categorias em inglês da Pluggy
			"pharmacy", "health", "hospital", "doctor", "fitness"
		]
	},
	{
		categoria: "Casa & Contas",
		palavras: [
			"cpfl", "enel", "light", "sabesp", "sanasa", "comgas",
			"vivo", "claro", " tim ", " oi ", "internet", "condominio",
			"aluguel", "iptu", "leroy merlin", "telhanorte", "camicado", "desktop s.a", "amelia",
             // Categorias em inglês da Pluggy
			"utilities", "telecom", "housing", "electricity", "water"
		]
	},
	{
		categoria: "Lazer & Assinaturas",
		palavras: [
			"netflix", "spotify", "amazon prime", "disney", " hbo ", " max ",
			"youtube", "apple.com", "google play", "steam", "playstation",
			"xbox", "cinema", "ingresso", "sympla", "shopping", "henri", "pierry", "ebn", "society",
            // Categorias em inglês da Pluggy
			"entertainment", "streaming", "leisure", "subscription"
		]
	},
];

function toDateOnly(value) {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

async function ensureImportCategoria(db) {
    const snap = await db.collection("categorias").where("nomeCategoria", "==", IMPORT_CATEGORY_NAME).limit(1).get();
    if (!snap.empty) return { id: snap.docs[0].id, nomeCategoria: IMPORT_CATEGORY_NAME };
    const ref = await db.collection("categorias").add({ nomeCategoria: IMPORT_CATEGORY_NAME });
    return { id: ref.id, nomeCategoria: IMPORT_CATEGORY_NAME };
}

function extrairTextoCompletoTx(tx) {
    return [
        tx.description,
        tx.descriptionRaw,
        tx.merchant?.name,
        tx.merchant?.businessName,
        tx.category
    ].filter(Boolean).join(" ");
}

function isMovimentacaoInvestimento(descricao) {
    if (!descricao) return false;
    const desc = descricao.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return desc.includes("aplicacao de cdb") ||
           desc.includes("resgate de cdb") ||
           desc.includes("aplicacao cdb") ||
           desc.includes("resgate cdb") ||
           desc.includes("aplicacao rdb") ||
           desc.includes("resgate rdb");
}

function isGastoAvulso(descricao) {
    if (!descricao) return false;
    const desc = descricao.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    // Exceções: contas fixas pagas via Pix/Débito que devem ir direto para 'despesas'
	const excecoesDespesaFixa = ["nome da escola", "nome da internet", "aluguel"];
	if (excecoesDespesaFixa.some((termo) => desc.includes(termo))) {
		return false;
	}
    
    // Pega variações como "pix enviado", "pix - enviado", "transferencia pix enviada", etc.
    const ehPixEnviado = desc.includes("pix") && (desc.includes("enviad") || desc.includes("transf")) || desc.includes("pix devolvido");

    return desc.includes("compra debito") || 
           desc.includes("compra credito") || 
           desc.includes("compra no debito") ||
           ehPixEnviado ||
           desc.includes("pagamento de fatura") ||
           desc.includes("pagamento de pix") ||
           desc.includes("pagamento de boleto") ||
           desc.includes("transferencia enviada") || 
           desc.includes("debito em cartao") ||
           desc.includes("debito de cartao");
            // <-- C6 Bank
}

function isReceitaAvulsa(descricao) {
    if(!descricao) return false;
    const desc = descricao.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    // Pega variações como "pix recebido", "pix - recebido", "transferencia pix recebida", etc.
    const ehPixRecebido = desc.includes("pix") && (desc.includes("recebid") || desc.includes("transf"));

    return ehPixRecebido || 
           desc.includes("estorno") ||
           desc.includes("reembolso") ||
           desc.includes("rendimentos") ||
           desc.includes("valor") || 
           desc.includes("pix devolvido") ||
           desc.includes("transferencia recebida") || 
           desc.includes("entrada rend");
}

function inferirCategoriaGasto(descricao) {
	if (!descricao) return "Outros";
	const desc = descricao
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");

	// Versão colada sem espaços para pegar variações como "mc donalds" vs "mcdonalds"
	const descSemEspacos = desc.replace(/\s+/g, "");

	for (const regra of DICIONARIO_CATEGORIAS_GASTOS) {
		const bateu = regra.palavras.some((palavra) => {
			// Para palavras muito curtas com espaço intencional (ex: "bk ", "oi "), testa só com espaço
			if (palavra.startsWith(" ") || palavra.endsWith(" ")) {
				return desc.includes(palavra);
			}
			const palavraSemEspacos = palavra.replace(/\s+/g, "");
			return desc.includes(palavra) || descSemEspacos.includes(palavraSemEspacos);
		});

		if (bateu) return regra.categoria;
	}

	return "Outros";
}

function buildTransactionPayload({ tx, account, categoria, ownerUID, label, tipoDocumento }) {
    const isCredit = tx.type === "CREDIT";
    const dataTx = toDateOnly(tx.date);
    const valor = Math.abs(tx.amount);

    const payload = {
        created: new Date(),
        categoria: categoria.nomeCategoria,
        categoriaID: categoria.id,
        tipo: tipoDocumento,
        descricao: tx.description || "Transação importada",
        valor,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        pluggyTransactionId: tx.id,
    };

    if (isCredit) {
        payload.status = "Recebido";
        payload.dataRecebimento = dataTx;
        payload.dataPrevisao = dataTx;
    } else {
        payload.status = "Paga";
        payload.dataPagamento = dataTx;
        payload.dataVencimento = dataTx;
    }
    return { isCredit, payload };
}

function buildAccountPayload({ account, ownerUID, label }) {
    return {
        descricao: account.name || account.bankData?.name || "Conta Bancária",
        valor: account.balance || 0,
        userID: ownerUID,
        origem: "pluggy",
        pluggyTitular: label,
        pluggyAccountId: account.id,
        tipoConta: account.type || "UNKNOWN",
        moeda: account.currencyCode || "BRL",
        dataAtualizacao: new Date(),
    };
}

async function findMatchingManualEntry(db, collectionName, isCredit, ownerUID, valorTx, dataTx, idsJaConciliados, txDesc) {
    const statusValidos = isCredit ? ["À Receber", "Atrasada"] : ["Em Aberto", "Atrasada"];
    const snapshot = await db.collection(collectionName).where("userID", "==", ownerUID).get();
    
    if (snapshot.empty) return null;

    const txDate = new Date(dataTx).getTime();
    const descBanco = (txDesc || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    let melhorMatch = null;
    let menorPontuacao = Infinity; // Quanto menor, melhor o match
    const janelaMaximaMs = 15 * 24 * 60 * 60 * 1000;

    snapshot.forEach(doc => {
        if (idsJaConciliados.has(doc.id)) return;
        const data = doc.data();
        if (!statusValidos.includes(data.status)) return;

        const dataManual = isCredit ? data.dataPrevisao : data.dataVencimento;
        if (!dataManual) return;

        const manualDate = new Date(dataManual).getTime();
        const diferencaDiasMs = Math.abs(txDate - manualDate);
        if (diferencaDiasMs > janelaMaximaMs) return;

        const descManual = (data.descricao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        
        // Tolera até R$ 0,05 de diferença de centavos
        const valorBate = Math.abs(Number(data.valor) - Number(valorTx)) <= 0.05;
        const nomeBate = descManual.length >= 3 && (descBanco.includes(descManual) || descManual.includes(descBanco));

        // Exige que o VALOR bata (ou que o nome bata exatamente com pelo menos 5 caracteres)
        if (valorBate || (nomeBate && descManual.length >= 5)) {
            // Dá prioridade máxima se valor E nome baterem juntos
            const bonusNome = (valorBate && nomeBate) ? -1000000000 : 0;
            const pontuacao = diferencaDiasMs + bonusNome;

            if (pontuacao < menorPontuacao) {
                menorPontuacao = pontuacao;
                melhorMatch = doc.id;
            }
        }
    });

    return melhorMatch;
}

async function transacaoJaExiste(db, txId, isCredit) {
    if (isCredit) {
        const [snapReceitas, snapReceitasAvulsas] = await Promise.all([
            db.collection("receitas").where("pluggyTransactionId", "==", txId).limit(1).get(),
            db.collection("receitas_avulsas").where("pluggyTransactionId", "==", txId).limit(1).get()
        ]);
        return !snapReceitas.empty || !snapReceitasAvulsas.empty;
    }

    // Para saídas, verifica nas DUAS coleções para evitar duplicidade cruzada
    const [snapDespesas, snapAvulsos] = await Promise.all([
        db.collection("despesas").where("pluggyTransactionId", "==", txId).limit(1).get(),
        db.collection("gastos_avulsos").where("pluggyTransactionId", "==", txId).limit(1).get()
    ]);
    return !snapDespesas.empty || !snapAvulsos.empty;
}

async function commitInChunks(db, docsToWrite) {
    for (let i = 0; i < docsToWrite.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = docsToWrite.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = db.batch();
        for (const { ref, payload } of chunk) {
            batch.set(ref, payload, { merge: true });
        }
        await batch.commit();
    }
}

async function syncCredentialSet({ db, ownerUID, label, clientId, clientSecret, itemIds }) {
    if (!itemIds || itemIds.length === 0) throw new Error(`Nenhum itemId configurado para "${label}"`);

    const client = new PluggyClient({ clientId, clientSecret });
    const categoria = await ensureImportCategoria(db);
    const dateFromObj = new Date();
    dateFromObj.setDate(dateFromObj.getDate() - SYNC_LOOKBACK_DAYS);
    const dateFrom = dateFromObj.toISOString().slice(0, 10);

    let accountsProcessed = 0;
    let investmentsProcessed = 0;
    const docsToWrite = [];
    const idsJaConciliados = new Set();

    for (const itemId of itemIds) {
        const accountsResponse = await client.fetchAccounts(itemId);
        const accounts = accountsResponse?.results ?? accountsResponse ?? [];

        for (const account of accounts) {
            if (account.type !== "BANK" && account.type !== "CREDIT") continue; 
            
            accountsProcessed += 1;

            const nomeColecaoConta = account.type === "CREDIT" ? "cartoes_credito" : "contas_bancarias";
            const accountRef = db.collection(nomeColecaoConta).doc(`pluggy_acc_${account.id}`);
            const accountPayload = buildAccountPayload({ account, ownerUID, label });
            docsToWrite.push({ ref: accountRef, payload: accountPayload });

            // Não importa transações individuais de cartão de crédito
            if (account.type === "CREDIT") continue;

            const transactions = await client.fetchAllTransactions(account.id, { dateFrom });
            const txList = transactions?.results ?? transactions ?? [];

            for (const tx of txList) {
                const isCredit = tx.type === "CREDIT";
                const valorTx = Math.abs(tx.amount);
                const dataTx = toDateOnly(tx.date);
                const textoCompleto = extrairTextoCompletoTx(tx);

                // 1. Ignora movimentações internas de CDB/RDB para não duplicar com o card de Investimentos
                if (isMovimentacaoInvestimento(textoCompleto)) continue;

                // 2. Verifica se essa transação já foi processada em qualquer coleção
                const jaProcessada = await transacaoJaExiste(db, tx.id, isCredit);
                if (jaProcessada) continue;
                

                // 2. Tenta conciliar PRIMEIRO na coleção principal ('receitas' ou 'despesas')
                const colecaoPrincipal = isCredit ? "receitas" : "despesas";
                const manualDocId = await findMatchingManualEntry(
                    db, 
                    colecaoPrincipal, 
                    isCredit, 
                    ownerUID, 
                    valorTx, 
                    dataTx, 
                    idsJaConciliados, 
                    tx.description
                );

                if (manualDocId) {
                    // Achou uma conta manual cadastrada! Dá baixa nela (mesmo que tenha sido paga via Pix)
                    idsJaConciliados.add(manualDocId); 
                    const ref = db.collection(colecaoPrincipal).doc(manualDocId);
                    const updatePayload = {
                        status: isCredit ? "Recebido" : "Paga",
                        pluggyTransactionId: tx.id,
                        origem: "manual_conciliado",
                        valor: valorTx 
                    };
                    if (isCredit) updatePayload.dataRecebimento = dataTx;
                    else updatePayload.dataPagamento = dataTx;
                    
                    docsToWrite.push({ ref, payload: updatePayload });
                } else {
                    // 3. Não achou lançamento manual: decide se vai para coleção avulsa ou principal
                    let collectionDestino = colecaoPrincipal;
                    let tipoDocumento = isCredit ? "Receita" : "Despesa";
                    let categoriaFinal = categoria.nomeCategoria;

                    if (isCredit && isReceitaAvulsa(tx.description)) {
                        collectionDestino = "receitas_avulsas";
                        tipoDocumento = "Receita Avulsa";
                        categoriaFinal = "Outros"
                    } else if (!isCredit && isGastoAvulso(tx.description)) {
                        collectionDestino = "gastos_avulsos";
                        tipoDocumento = "Gasto Avulso";
                        categoriaFinal = inferirCategoriaGasto(tx.description);
                    }

                    const ref = db.collection(collectionDestino).doc(`pluggy_${tx.id}`);
                    const { payload } = buildTransactionPayload({ 
                        tx, 
                        account, 
                        categoria: {id: categoria.id, nomeCategoria: categoriaFinal},
                        ownerUID, 
                        label, 
                        tipoDocumento 
                    });
                    docsToWrite.push({ ref, payload });
                }
            }
        }
        // Busca investimentos vinculados a este itemId (CDBs do C6, Caixinhas, Tesouro, etc.)
            try {
                const investmentsResponse = await client.fetchInvestments(itemId);
                const investments = investmentsResponse?.results ?? investmentsResponse ?? [];
    
                for (const inv of investments) {
                    const invRef = db.collection("investimentos").doc(`pluggy_inv_${inv.id}`);
                    const invPayload = {
                        nome: inv.name || "Investimento",
                        tipo: inv.type || "FIXED_INCOME",
                        subtipo: inv.subtype || "",
                        valorAtual: Number(inv.balance || 0),
                        valorAplicado: Number(inv.amount || inv.balance || 0),
                        instituicao: inv.institution?.name || label,
                        userID: ownerUID,
                        origem: "pluggy",
                        pluggyTitular: label,
                        pluggyInvestmentId: inv.id,
                        dataAtualizacao: new Date(),
                    };
                    docsToWrite.push({ ref: invRef, payload: invPayload });
                }
            } catch (errInv) {
                console.log(`Aviso ao buscar investimentos do item ${itemId}:`, errInv.message);
            }
    }


    await commitInChunks(db, docsToWrite);
    const transactionsWritten = docsToWrite.length - accountsProcessed - investmentsProcessed;
    return { label, accountsProcessed, transactionsWritten, investmentsProcessed };
}

module.exports = { syncCredentialSet };