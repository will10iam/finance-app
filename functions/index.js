/* const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { syncCredentialSet } = require("./pluggy");
const { PluggyClient } = require("pluggy-sdk");

initializeApp();

const PLUGGY_CLIENT_ID = defineSecret("PLUGGY_CLIENT_ID");
const PLUGGY_CLIENT_SECRET = defineSecret("PLUGGY_CLIENT_SECRET");

// Quando conectar o segundo CPF: criar os secrets PLUGGY_CLIENT_ID_2 /
// PLUGGY_CLIENT_SECRET_2, descomentar as linhas abaixo e adicionar o segundo
// bloco em buildCredentialSets() + na lista "secrets" das duas functions.
// const PLUGGY_CLIENT_ID_2 = defineSecret("PLUGGY_CLIENT_ID_2");
// const PLUGGY_CLIENT_SECRET_2 = defineSecret("PLUGGY_CLIENT_SECRET_2");

function parseItemIds(envValue) {
	return (envValue || "")
		.split(",")
		.map((id) => id.trim())
		.filter(Boolean);
}

function buildCredentialSets() {
	const sets = [];

	if (process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET) {
		sets.push({
			label: "titular1",
			clientId: process.env.PLUGGY_CLIENT_ID,
			clientSecret: process.env.PLUGGY_CLIENT_SECRET,
			itemIds: parseItemIds(process.env.PLUGGY_ITEM_IDS),
		});
	}

	// if (process.env.PLUGGY_CLIENT_ID_2 && process.env.PLUGGY_CLIENT_SECRET_2) {
	// 	sets.push({
	// 		label: "titular2",
	// 		clientId: process.env.PLUGGY_CLIENT_ID_2,
	// 		clientSecret: process.env.PLUGGY_CLIENT_SECRET_2,
	// 		itemIds: parseItemIds(process.env.PLUGGY_ITEM_IDS_2),
	// 	});
	// }

	return sets;
}

async function runSync() {
	const ownerUID = process.env.OWNER_UID;
	if (!ownerUID) {
		throw new Error("OWNER_UID não configurado (functions/.env)");
	}

	const credentialSets = buildCredentialSets();
	if (credentialSets.length === 0) {
		throw new Error("Nenhuma credencial Pluggy configurada");
	}

	const db = getFirestore();
	const results = [];
	for (const creds of credentialSets) {
		results.push(await syncCredentialSet({ db, ownerUID, ...creds }));
	}
	return results;
}

exports.syncPluggyDaily = onSchedule(
	{
		schedule: "every day 06:00",
		timeZone: "America/Sao_Paulo",
		secrets: [PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET],
		retryCount: 1,
		memory: "256MiB",
	},
	async () => {
		const results = await runSync();
		console.log("Sincronização Pluggy concluída:", JSON.stringify(results));
	},
);

// Callable só para você testar manualmente (ex: via firebase functions:shell
// ou um curl autenticado) sem precisar esperar o agendamento diário.
exports.syncPluggyNow = onCall(
	{
		secrets: [PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET],
	},
	async (request) => {
		if (!request.auth) {
			throw new HttpsError("unauthenticated", "Faça login para sincronizar.");
		}
		return runSync();
	},
);

exports.createPluggyToken = onCall(
    {
        secrets: [PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET],
		cors: true,
    },
    async (request) => {
        // Verifica se o utilizador está logado no Firebase Auth
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "Faça login para conectar o banco.");
        }

        try {
            // Inicializa o cliente Pluggy usando os secrets da v2
            const client = new PluggyClient({
                clientId: PLUGGY_CLIENT_ID.value(),
                clientSecret: PLUGGY_CLIENT_SECRET.value(),
            });

            // Cria o token temporário para o Widget do React
            const connectToken = await client.createConnectToken();
            
            return { accessToken: connectToken.accessToken };
        } catch (error) {
            console.error("Erro ao gerar token do Pluggy:", error);
            throw new HttpsError("internal", "Falha ao gerar o token de conexão.");
        }
    }
);
 */


const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { syncCredentialSet } = require("./pluggy");
const { PluggyClient } = require("pluggy-sdk");

initializeApp();

const PLUGGY_CLIENT_ID = defineSecret("PLUGGY_CLIENT_ID");
const PLUGGY_CLIENT_SECRET = defineSecret("PLUGGY_CLIENT_SECRET");

function parseItemIds(envValue) {
    return (envValue || "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
}

function buildCredentialSets() {
    const sets = [];
    if (process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET) {
        sets.push({
            label: "titular1",
            clientId: process.env.PLUGGY_CLIENT_ID,
            clientSecret: process.env.PLUGGY_CLIENT_SECRET,
            itemIds: parseItemIds(process.env.PLUGGY_ITEM_IDS),
        });
    }
    return sets;
}

// NOVA ASSINATURA: Agora aceita o uid dinâmico do front-end
async function runSync(callerUID = null) {
    // Usa o UID de quem clicou no botão OU, se for a rotina diária automática, usa o do .env
    const ownerUID = callerUID || process.env.OWNER_UID;
    
    if (!ownerUID) {
        throw new Error("UID não fornecido nem configurado no .env");
    }

    const credentialSets = buildCredentialSets();
    if (credentialSets.length === 0) {
        throw new Error("Nenhuma credencial Pluggy configurada");
    }

    const db = getFirestore();
    const results = [];
    for (const creds of credentialSets) {
        results.push(await syncCredentialSet({ db, ownerUID, ...creds }));
    }
    return results;
}

exports.syncPluggyDaily = onSchedule(
    {
        schedule: "every day 06:00",
        timeZone: "America/Sao_Paulo",
        secrets: [PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET],
        retryCount: 1,
        memory: "256MiB",
    },
    async () => {
        // A rotina automática não tem usuário logado, então não passa nada 
        // e o runSync vai usar o OWNER_UID do .env
        const results = await runSync();
        console.log("Sincronização Pluggy concluída:", JSON.stringify(results));
    },
);

exports.syncPluggyNow = onCall(
    {
        secrets: [PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET],
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "Faça login para sincronizar.");
        }
        // AQUI ESTÁ A MÁGICA: Passamos o ID real do usuário logado!
        return runSync(request.auth.uid);
    },
);

exports.createPluggyToken = onCall(
    {
        secrets: [PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET],
        cors: true,
    },
    async (request) => {
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "Faça login para conectar o banco.");
        }
        try {
            const client = new PluggyClient({
                clientId: PLUGGY_CLIENT_ID.value(),
                clientSecret: PLUGGY_CLIENT_SECRET.value(),
            });
            const connectToken = await client.createConnectToken();
            return { accessToken: connectToken.accessToken };
        } catch (error) {
            console.error("Erro ao gerar token do Pluggy:", error);
            throw new HttpsError("internal", "Falha ao gerar o token de conexão.");
        }
    }
);