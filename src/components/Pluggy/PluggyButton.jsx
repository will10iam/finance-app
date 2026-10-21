import React, { useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { PluggyConnect } from 'react-pluggy-connect';

export function PluggyButton() {
  const [connectToken, setConnectToken] = useState(null);
  const [loading, setLoading] = useState(false);
  const [novoItemId, setNovoItemId] = useState(null);

  // Instância do Firebase Functions
  const functions = getFunctions();

  // 1. Pede ao seu back-end o token para abrir a janela
  const handleOpenPluggy = async () => {
    setLoading(true);
    try {
      const createToken = httpsCallable(functions, 'createPluggyToken');
      const response = await createToken();
      setConnectToken(response.data.accessToken);
    } catch (error) {
      console.error("Erro ao gerar token:", error);
      alert("Erro ao conectar com o Pluggy.");
    } finally {
      setLoading(false);
    }
  };

  // 2. Ocorre quando você termina de digitar a senha do banco no widget
  const handleSuccess = (itemData) => {
    // O Pluggy retorna os dados da conexão bem-sucedida, incluindo o ID
    const itemIdGerado = itemData.item.id;
    setNovoItemId(itemIdGerado);
    setConnectToken(null); // Fecha o widget
  };

  return (
    <div className="flex flex-col items-start gap-4 p-4 border rounded-lg shadow-sm bg-white">
      <h3 className="text-lg font-bold">Conectar Nova Conta</h3>
      
      {!connectToken && !novoItemId && (
        <button 
          onClick={handleOpenPluggy} 
          disabled={loading}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "Carregando..." : "Adicionar Banco (Open Finance)"}
        </button>
      )}

      {/* Widget do Pluggy que abre por cima da tela */}
      {connectToken && (
        <PluggyConnect
          updateItem={null}
          connectToken={connectToken}
          includeSandbox={false} // Mude para false quando for usar dados reais na produção
          onSuccess={handleSuccess}
          onError={(error) => console.error("Erro no widget:", error)}
          onClose={() => setConnectToken(null)}
        />
      )}

      {/* Exibe o Item ID para você copiar e colar no seu .env */}
      {novoItemId && (
        <div className="p-4 bg-green-50 text-green-800 rounded border border-green-200">
          <p className="font-semibold mb-2">✅ Conta conectada com sucesso!</p>
          <p className="text-sm">Copie o ID abaixo e cole no seu <strong>functions/.env</strong> na variável <code>PLUGGY_ITEM_IDS</code>:</p>
          <code className="block mt-2 p-2 bg-white rounded border select-all">
            {novoItemId}
          </code>
          <p className="text-xs mt-2 text-gray-600">Após atualizar o .env, faça o deploy novamente: <code>firebase deploy --only functions</code></p>
        </div>
      )}
    </div>
  );
}