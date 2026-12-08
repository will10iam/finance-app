/* import { useState, useEffect, useMemo, useContext } from "react";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { collection, getDocs, query, where, orderBy } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions"; // <-- Adicionado para o botão de sync

import { Plus, CaretDown, ArrowsClockwise } from "@phosphor-icons/react";

// Funções auxiliares
function parseDate(dateString) {
    if (!dateString) return null;
    const [year, month, day] = dateString.split("-");
    return new Date(Number(year), Number(month) - 1, Number(day));
}

function isInFilteredMonth(dataString, mesFiltro) {
    if (!mesFiltro) return true;
    return dataString?.slice(0, 7) === mesFiltro;
}

// Função para dar a cor certinha pro ícone de cada banco
function getBankStyles(name) {
    const lowerName = (name || "").toLowerCase();
    if (lowerName.includes("nubank") || lowerName.includes("nu pagamentos")) return { bg: "bg-purple-600", text: "text-white", initial: "Nu" };
    if (lowerName.includes("itaú") || lowerName.includes("itau")) return { bg: "bg-orange-500", text: "text-white", initial: "It" };
    if (lowerName.includes("c6")) return { bg: "bg-gray-800", text: "text-white", initial: "C6" };
    if (lowerName.includes("brasil") || lowerName.includes("bb")) return { bg: "bg-yellow-400", text: "text-blue-900", initial: "BB" };
    if (lowerName.includes("bradesco")) return { bg: "bg-red-600", text: "text-white", initial: "Br" };
    return { bg: "bg-gray-700", text: "text-white", initial: name ? name.substring(0, 2).toUpperCase() : "CX" };
}

export default function NewDashboard() {
    const [receitas, setReceitas] = useState([]);
    const [despesas, setDespesas] = useState([]);
    const [saldos, setSaldos] = useState([]);
    const [mesFiltro, setMesFiltro] = useState("2023-09");
    const [isSyncing, setIsSyncing] = useState(false); // Estado do botão de sincronizar

    const { user } = useContext(AuthContext);

    // BUSCA DE DADOS NO FIRESTORE
    useEffect(() => {
        async function loadData() {
            try {
                const receitasQuery = query(collection(db, "receitas"), where("userID", "==", user.uid));
                const despesasQuery = query(collection(db, "despesas"), where("userID", "==", user.uid));
                const saldosQuery = query(collection(db, "saldos"), where("userID", "==", user.uid), orderBy("created", "desc"));

                const [receitasSnap, despesasSnap, saldosSnap] = await Promise.all([
                    getDocs(receitasQuery),
                    getDocs(despesasQuery),
                    getDocs(saldosQuery)
                ]);

                setReceitas(receitasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setDespesas(despesasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setSaldos(saldosSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
            } catch (error) {
                console.error("Erro ao carregar dados:", error);
            }
        }
        if (user?.uid) loadData();
    }, [user?.uid]);

    // CHAMA A FUNÇÃO DO PLUGGY NO BACKEND
    const handleSyncPluggy = async () => {
        setIsSyncing(true);
        try {
            const functions = getFunctions();
            const syncNow = httpsCallable(functions, 'syncPluggyNow');
            await syncNow({userID: user.uid});
            alert("Sincronização concluída! Atualize a página se os dados não aparecerem imediatamente.");
            // Idealmente, poderíamos chamar a loadData() aqui de novo para recarregar sem F5
            window.location.reload(); 
        } catch (error) {
            console.error("Erro ao sincronizar:", error);
            alert("Erro ao puxar dados do Pluggy.");
        } finally {
            setIsSyncing(false);
        }
    };

    function getDespesaStatus(despesa, hoje) {
        const vencimento = parseDate(despesa.dataVencimento);
        if (despesa.status === "Paga") return "Paga";
        if (vencimento && vencimento < hoje) return "Atrasada";
        return "Em Aberto";
    }

    const resumo = useMemo(() => {
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);

        const receitasFiltradas = receitas.filter((r) => isInFilteredMonth(r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao, mesFiltro));
        const despesasFiltradas = despesas.filter((d) => isInFilteredMonth(d.dataVencimento, mesFiltro));

        const totalRecebidas = receitasFiltradas.filter((r) => r.status === "Recebido").reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const totalAReceber = receitasFiltradas.filter((r) => r.status === "À Receber").reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const totalPagas = despesasFiltradas.filter((d) => d.status === "Paga").reduce((acc, d) => acc + Number(d.valor || 0), 0);
        
        const totalAPagar = despesasFiltradas.filter((d) => {
            const status = getDespesaStatus(d, hoje);
            return status === "Atrasada" || status === "Em Aberto";
        }).reduce((acc, d) => acc + Number(d.valor || 0), 0);

        const totalReserva = 433.12; 

        // SOMA REAL DOS SALDOS EM CONTA
       // Filtra os saldos para pegar apenas os que foram atualizados ATÉ o mês selecionado
        const saldosFiltrados = saldos.filter((s) => {
            const data = s.dataAtualizacao || s.data; // Ajuste para o nome do campo de data que você usa
            return data && data.slice(0, 7) <= mesFiltro; 
        });

        // Agrupa para garantir que, se houver vários saldos do mesmo banco no mês, pega apenas o último
        const saldosUnicos = {};
        saldosFiltrados.forEach(conta => {
            if (!saldosUnicos[conta.descricao] || conta.dataAtualizacao > saldosUnicos[conta.descricao].dataAtualizacao) {
                saldosUnicos[conta.descricao] = conta;
            }
        });
        
        const saldosFinais = Object.values(saldosUnicos);
        const totalSaldos = saldosFinais.reduce((acc, conta) => acc + Number(conta.valor || 0), 0);
        
        // Não esqueça de retornar saldosFinais no return do useMemo para usar na lista!
        return { receitasFiltradas, despesasFiltradas, totalRecebidas, totalAReceber, totalPagas, totalAPagar, totalReserva, totalSaldos, saldosFinais };

    }, [receitas, despesas, saldos, mesFiltro]);

    const formatCurrency = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    return (
        <div className="min-h-screen bg-[#121214] text-gray-100 p-8 font-sans">
            
            {/* CABEÇALHO }
            <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6">
                <div className="flex gap-4 items-center w-full md:w-auto">
                    <button className="flex items-center justify-between w-48 px-4 py-2 bg-transparent border border-gray-700 rounded-full text-sm text-gray-300 hover:bg-gray-800 transition-colors">
                        Setembro <CaretDown size={16} />
                    </button>
                    
                    {/* BOTÃO DE SINCRONIZAÇÃO }
                    <button 
                        onClick={handleSyncPluggy}
                        disabled={isSyncing}
                        className="flex items-center gap-2 px-4 py-2 bg-purple-600/20 text-purple-400 border border-purple-600/50 rounded-full text-sm hover:bg-purple-600/40 transition-colors disabled:opacity-50"
                    >
                        <ArrowsClockwise size={16} className={isSyncing ? "animate-spin" : ""} />
                        {isSyncing ? "Puxando dados..." : "Sincronizar Pluggy"}
                    </button>
                </div>

                <div className="flex items-center gap-8 border-l border-gray-700 pl-8">
                    <div>
                        <p className="text-gray-400 text-sm mb-1">Já foi pago</p>
                        <p className="text-2xl font-semibold text-white">{formatCurrency(resumo.totalPagas)}</p>
                    </div>
                    <div className="border-l border-gray-700 pl-8">
                        <p className="text-gray-400 text-sm mb-1">Ainda falta pagar <CaretDown size={14} className="inline text-green-500" /></p>
                        <p className="text-2xl font-semibold text-white">{formatCurrency(resumo.totalAPagar)}</p>
                    </div>
                </div>
            </header>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                
                {/* COLUNA ESQUERDA }
                <div className="xl:col-span-2 flex flex-col gap-8">
                    {/* (Cartões de Receitas, Despesas, etc - Mantidos iguais) /}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-[#18181B] border border-green-500/30 rounded-2xl p-6 shadow-sm">
                            <p className="text-gray-400 text-sm mb-2">Receitas</p>
                            <h3 className="text-2xl font-bold text-white">{formatCurrency(resumo.totalRecebidas + resumo.totalAReceber)}</h3>
                        </div>
                        <div className="bg-[#18181B] border border-red-500/30 rounded-2xl p-6 shadow-sm">
                            <p className="text-gray-400 text-sm mb-2">Despesas</p>
                            <h3 className="text-2xl font-bold text-white">{formatCurrency(resumo.totalAPagar + resumo.totalPagas)}</h3>
                        </div>
                        <div className="bg-[#18181B] border border-blue-500/30 rounded-2xl p-6 shadow-sm">
                            <p className="text-gray-400 text-sm mb-2">Reserva</p>
                            <h3 className="text-2xl font-bold text-white">{formatCurrency(resumo.totalReserva)}</h3>
                        </div>
                    </div>
                </div>

                {/* COLUNA DIREITA - CONTAS CADASTRADAS }
                <div className="xl:col-span-1">
                    <div className="bg-transparent border border-purple-500/30 rounded-3xl p-6 flex flex-col h-full min-h-[400px]">
                        
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-gray-300 font-medium">Contas Cadastradas</h3>
                            <button className="text-gray-400 hover:text-white transition-colors">
                                <Plus size={20} />
                            </button>
                        </div>

                        {/* LISTA DINÂMICA DE CONTAS /}
                        <div className="flex flex-col gap-6 flex-1">
                            {resumo.saldosFinais.length === 0 ? (
                                <p className="text-sm text-gray-500 text-center py-8">
                                    Nenhuma conta encontrada.<br/>Clique em "Sincronizar Pluggy".
                                </p>
                            ) : (
                                resumo.saldosFinais.map((conta) => {
                                    const styles = getBankStyles(conta.descricao);
                                    return (
                                        <div key={conta.id} className="flex justify-between items-center pb-4 border-b border-gray-800/50">
                                            <div className="flex items-center gap-3">
                                                {/* Ícone Dinâmico /}
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold ${styles.bg} ${styles.text}`}>
                                                    {styles.initial}
                                                </div>
                                                <div>
                                                    <p className="text-sm text-gray-200 font-medium">{conta.descricao}</p>
                                                    <p className="text-xs text-gray-500">Saldo Atual</p>
                                                </div>
                                            </div>
                                            <span className="text-green-500 text-sm font-medium">
                                                {formatCurrency(Number(conta.valor || 0))}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* TOTALIZADOR REAL /}
                        <div className="pt-6 mt-auto border-t border-purple-500/30 text-center">
                            <p className="text-gray-400 text-sm mb-1">Saldo em Contas</p>
                            <p className="text-2xl font-bold text-white">
                                {formatCurrency(resumo.totalSaldos)}
                            </p>
                        </div>

                    </div>
                </div>

            </div>
        </div>
    );
} */
/* 
import { useState, useEffect, useMemo, useContext } from "react";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { collection, getDocs, query, where, orderBy } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions"; 

import MonthFilter from "../../components/MonthFilter";
import CategoryChart from "../../components/CategoryChart";

import { Plus, CaretDown, ArrowsClockwise } from "@phosphor-icons/react";
import "./NewDashboard.css"; // Importando o nosso arquivo de CSS puro

function parseDate(dateString) {
    if (!dateString) return null;
    const [year, month, day] = dateString.split("-");
    return new Date(Number(year), Number(month) - 1, Number(day));
}

function isInFilteredMonth(dataString, mesFiltro) {
    if (!mesFiltro) return true;
    return dataString?.slice(0, 7) === mesFiltro;
}

// Retorna cores em HEX para usarmos com estilo inline (sem depender do Tailwind)
function getBankStyles(name) {
    const lowerName = (name || "").toLowerCase();
    if (lowerName.includes("nubank") || lowerName.includes("nu ")) return { bg: "#9333ea", color: "#ffffff", initial: "Nu" };
    if (lowerName.includes("itaú") || lowerName.includes("itau")) return { bg: "#f97316", color: "#ffffff", initial: "It" };
    if (lowerName.includes("c6")) return { bg: "#1f2937", color: "#ffffff", initial: "C6" };
    if (lowerName.includes("brasil") || lowerName.includes("bb")) return { bg: "#facc15", color: "#1e3a8a", initial: "BB" };
    return { bg: "#374151", color: "#ffffff", initial: name ? name.substring(0, 2).toUpperCase() : "CX" };
}

export default function Dashboard() {
    const [receitas, setReceitas] = useState([]);
    const [despesas, setDespesas] = useState([]);
    const [mesFiltro, setMesFiltro] = useState("");
    const [saldos, setSaldos] = useState([]);
    const [isSyncing, setIsSyncing] = useState(false);

    const { user } = useContext(AuthContext);

    useEffect(() => {
        async function loadData() {
            try {
                const receitasQuery = query(collection(db, "receitas"), where("userID", "==", user.uid));
                const receitasSnap = await getDocs(receitasQuery);

                const despesasQuery = query(collection(db, "despesas"), where("userID", "==", user.uid));
                const despesasSnap = await getDocs(despesasQuery);

                const saldosQuery = query(collection(db, "saldos"), where("userID", "==", user.uid), orderBy("created", "desc"));
                const saldosSnap = await getDocs(saldosQuery);

                setReceitas(receitasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setDespesas(despesasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setSaldos(saldosSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
            } catch (error) {
                console.error("Erro ao carregar dados do dashboard:", error);
            }
        }
        if (user?.uid) loadData();
    }, [user?.uid]);

    function getDespesaStatus(despesa, hoje) {
        const vencimento = parseDate(despesa.dataVencimento);
        if (despesa.status === "Paga") return "Paga";
        if (vencimento && vencimento < hoje) return "Atrasada";
        return "Em Aberto";
    }

    const handleSyncPluggy = async () => {
        setIsSyncing(true);
        try {
            const functions = getFunctions();
            const syncNow = httpsCallable(functions, 'syncPluggyNow');
            await syncNow();
            alert("Sincronização concluída!");
            window.location.reload(); 
        } catch (error) {
            console.error("Erro ao sincronizar:", error);
            alert("Erro ao sincronizar. Verifique o console.");
        } finally {
            setIsSyncing(false);
        }
    };

    const resumo = useMemo(() => {
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);

        const receitasFiltradas = receitas.filter((r) =>
            isInFilteredMonth(r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao, mesFiltro)
        );
        const despesasFiltradas = despesas.filter((d) =>
            isInFilteredMonth(d.dataVencimento, mesFiltro)
        );
        const saldosFiltrados = saldos.filter((s) =>
            isInFilteredMonth(s.dataAtualizacao, mesFiltro)
        );

        const totalRecebidas = receitasFiltradas
            .filter((r) => r.status === "Recebido")
            .reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const totalAReceber = receitasFiltradas
            .filter((r) => r.status === "À Receber")
            .reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const totalPagas = despesasFiltradas
            .filter((d) => d.status === "Paga")
            .reduce((acc, d) => acc + Number(d.valor || 0), 0);
        const totalAPagar = despesasFiltradas
            .filter((d) => {
                const status = getDespesaStatus(d, hoje);
                return status === "Atrasada" || status === "Em Aberto";
            })
            .reduce((acc, d) => acc + Number(d.valor || 0), 0);

        const saldosUnicos = {};
        saldosFiltrados.forEach(conta => {
            if (!saldosUnicos[conta.descricao] || conta.dataAtualizacao > saldosUnicos[conta.descricao].dataAtualizacao) {
                saldosUnicos[conta.descricao] = conta;
            }
        });
        const contasFinais = Object.values(saldosUnicos);
        const totalSaldos = contasFinais.reduce((acc, c) => acc + Number(c.valor || 0), 0);

        return {
            totalRecebidas, totalAReceber, totalPagas, totalAPagar,
            contasFinais, totalSaldos, despesasFiltradas, receitasFiltradas
        };
    }, [receitas, despesas, saldos, mesFiltro]);

    const formatCurrency = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    return (
        <div className="dashboard-container">
            { CABEÇALHO }
            <header className="dashboard-header">
                <div className="header-actions">
                    <div className="header-summary">
                    <div className="summary-item">
                        <p className="summary-label">Já Recebi</p>
                        <p className="summary-value">{formatCurrency(resumo.totalRecebidas)}</p>
                    </div>
                    <div className="summary-item border-left">
                        <p className="summary-label">Ainda falta receber</p>
                        <p className="summary-value">{formatCurrency(resumo.totalAReceber)}</p>
                    </div>
                </div>
                    <div className="filter-wrapper">
                         <MonthFilter value={mesFiltro} onChange={setMesFiltro} />
                    </div>

                    { <button 
                        onClick={handleSyncPluggy}
                        disabled={isSyncing}
                        className="btn-sync"
                    >
                        <ArrowsClockwise size={16} className={isSyncing ? "spin-animation" : ""} />
                        {isSyncing ? "Sincronizando..." : "Sincronizar Pluggy"}
                    </button> }
                </div>

                <div className="header-summary">
                    <div className="summary-item">
                        <p className="summary-label">Já foi pago</p>
                        <p className="summary-value">{formatCurrency(resumo.totalPagas)}</p>
                    </div>
                    <div className="summary-item border-left">
                        <p className="summary-label">Ainda falta pagar</p>
                        <p className="summary-value">{formatCurrency(resumo.totalAPagar)}</p>
                    </div>
                </div>
            </header>

            <div className="dashboard-grid">
                { COLUNA ESQUERDA }
                <div className="main-column">
                    <div className="summary-cards">
                        <div className="card border-green">
                            <p className="card-label">Receitas</p>
                            <h3 className="card-value">{formatCurrency(resumo.totalRecebidas + resumo.totalAReceber)}</h3>
                        </div>
                        <div className="card border-red">
                            <p className="card-label">Despesas</p>
                            <h3 className="card-value">{formatCurrency(resumo.totalAPagar + resumo.totalPagas)}</h3>
                        </div>
                        <div className="card border-blue">
                            <p className="card-label">Reserva (Exemplo)</p>
                            <h3 className="card-value">{formatCurrency(433.12)}</h3>
                        </div>
                    </div>

                    <div className="charts-grid">
                        <div className="chart-card">
                            <CategoryChart
                                items={resumo.despesasFiltradas}
                                mesFiltro={mesFiltro}
                                title="Despesas por categoria"
                                getDateString={(d) => d.dataVencimento}
                                accentColor="#ee5d4aff"
                                emptyMessage="Sem despesas neste mês."
                            />
                        </div>
                        <div className="chart-card">
                            <CategoryChart
                                items={resumo.receitasFiltradas}
                                mesFiltro={mesFiltro}
                                title="Receitas por categoria"
                                getDateString={(r) => r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao}
                                accentColor="#6DC956"
                                emptyMessage="Sem receitas neste mês."
                            />
                        </div>
                    </div>
                </div>

                { COLUNA DIREITA - CONTAS CADASTRADAS }
                <div className="sidebar-column">
                    <div className="accounts-panel">
                        <div className="accounts-header">
                            <h3>Contas Cadastradas</h3>
                            <button className="btn-add"><Plus size={20} /></button>
                        </div>

                        <div className="accounts-list">
                            {resumo.contasFinais.length === 0 ? (
                                <p className="empty-message">Nenhuma conta encontrada neste mês.</p>
                            ) : (
                                resumo.contasFinais.map((conta) => {
                                    const styles = getBankStyles(conta.descricao);
                                    return (
                                        <div key={conta.id} className="account-item">
                                            <div className="account-info">
                                                <div 
                                                    className="bank-icon" 
                                                    style={{ backgroundColor: styles.bg, color: styles.color }}
                                                >
                                                    {styles.initial}
                                                </div>
                                                <div>
                                                    <p className="account-name">{conta.descricao}</p>
                                                    <p className="account-label">Saldo Atual</p>
                                                </div>
                                            </div>
                                            <span className="account-balance">
                                                {formatCurrency(Number(conta.valor || 0))}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div className="accounts-total">
                            <p className="summary-label">Saldo em Contas</p>
                            <p className="total-value">{formatCurrency(resumo.totalSaldos)}</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
} */

import { useState, useEffect, useMemo, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { collection, getDocs, query, where } from "firebase/firestore"; // Removido o orderBy para não dar erro de índice
import { getFunctions, httpsCallable } from "firebase/functions"; 

import MonthFilter from "../../components/MonthFilter";
import CategoryChart from "../../components/CategoryChart";
import ReceitaDespesaChart from "../../components/ReceitaDespesaChart"
import InvestimentosCard from "../../components/InvestimentosCard";
import ObjetivosCard from "../../components/ObjetivosCard"; // ajuste o caminho conforme sua estrutura
import ContasBancariasCard from "../../components/ContasBancariasCard"; // ajuste o caminho se criou uma pasta com index.jsx

import { Plus, ArrowsClockwise } from "@phosphor-icons/react";
import "./NewDashboard.css"; 

function parseDate(dateString) {
    if (!dateString) return null;
    const [year, month, day] = dateString.split("-");
    return new Date(Number(year), Number(month) - 1, Number(day));
}

function isInFilteredMonth(dataString, mesFiltro) {
    if (!mesFiltro) return true;
    return dataString?.slice(0, 7) === mesFiltro;
}

/* function getBankStyles(name) {
    const lowerName = (name || "").toLowerCase();
    
    if (lowerName.includes("nubank") || lowerName.includes("nu ")) return { bg: "#9333ea", color: "#ffffff", initial: "Nu" };
    if (lowerName.includes("itaú") || lowerName.includes("itau")) return { bg: "#f97316", color: "#ffffff", initial: "It" };
    if (lowerName.includes("c6")) return { bg: "#1f2937", color: "#ffffff", initial: "C6" };
    if (lowerName.includes("brasil") || lowerName.includes("bb")) return { bg: "#facc15", color: "#1e3a8a", initial: "BB" };
    return { bg: "#374151", color: "#ffffff", initial: name ? name.substring(0, 2).toUpperCase() : "CX" };
} */

    function getBankStyles(name) {
    const lowerName = (name || "").toLowerCase();

    // Nubank
    if (lowerName.includes("nubank") || lowerName.includes("nu ")) {
        return {
            bg: "#820ad1",
            color: "#ffffff",
            logo: (
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                    <path d="M5.5 16.5V10.5C5.5 8.567 7.067 7 9 7C10.933 7 12.5 8.567 12.5 10.5V16.5M11.5 7.5V13.5C11.5 15.433 13.067 17 15 17C16.933 17 18.5 15.433 18.5 13.5V7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
                </svg>
            )
        };
    }

    // Itaú
    if (lowerName.includes("itaú") || lowerName.includes("itau")) {
        return {
            bg: "#ec7000",
            color: "#ffffff",
            logo: (
                <div style={{
                    backgroundColor: "#003399",
                    color: "#ffdb00",
                    width: "26px",
                    height: "26px",
                    borderRadius: "6px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "11px",
                    fontWeight: "800",
                    fontFamily: "sans-serif",
                    letterSpacing: "-0.5px"
                }}>
                    Itaú
                </div>
            )
        };
    }

    // C6 Bank
    if (lowerName.includes("c6")) {
        return {
            bg: "#18181b",
            color: "#ffffff",
            logo: (
                <span style={{ fontWeight: "900", fontSize: "16px", letterSpacing: "-1px", fontFamily: "sans-serif" }}>
                    C6
                </span>
            )
        };
    }

    // Banco do Brasil
    if (lowerName.includes("brasil") || lowerName.includes("bb")) {
        return {
            bg: "#facc15",
            color: "#1e3a8a",
            logo: (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2L4 7v10l8 5 8-5V7l-8-5zm0 3.2L17.2 8.5 12 11.8 6.8 8.5 12 5.2zm-6 5.5l5 3.1v6l-5-3.1v-6zm12 6l-5 3.1v-6l5-3.1v6z"/>
                </svg>
            )
        };
    }

    // Fallback (caso cadastre outro banco)
    return {
        bg: "#374151",
        color: "#ffffff",
        logo: <span>{name ? name.substring(0, 2).toUpperCase() : "CX"}</span>
    };
}

export default function Dashboard() {
    const [receitas, setReceitas] = useState([]);
    const [despesas, setDespesas] = useState([]);
    const [mesFiltro, setMesFiltro] = useState("");
    const [contasBancarias, setContasBancarias] = useState([]); // <-- Nova variável para os saldos ao vivo
    const [isSyncing, setIsSyncing] = useState(false);
    const [gastosAvulsos, setGastosAvulsos] = useState([]);
    const [investimentos, setInvestimentos] = useState([]);
    const [objetivos, setObjetivos] = useState([]);

    const { user } = useContext(AuthContext);

    const navigate = useNavigate();

    useEffect(() => {
        async function loadData() {
            try {
                const receitasQuery = query(collection(db, "receitas"), where("userID", "==", user.uid));
                const despesasQuery = query(collection(db, "despesas"), where("userID", "==", user.uid));
                const contasQuery = query(collection(db, "contas_bancarias"), where("userID", "==", user.uid)); // <-- Puxando da nova coleção!
                const gastosQuery = query(collection(db, "gastos_avulsos"), where("userID", "==", user.uid));
                const investimentosQuery = query(collection(db, "investimentos"), where("userID", "==", user.uid));
                const objetivosQuery = query(collection(db, "objetivos"), where("userID", "==", user.uid));

                const [receitasSnap, despesasSnap, contasSnap, gastosSnap, investimentosSnap, objetivosSnap] = await Promise.all([
                    getDocs(receitasQuery),
                    getDocs(despesasQuery),
                    getDocs(contasQuery),
                    getDocs(gastosQuery),
                    getDocs(investimentosQuery),
                    getDocs(objetivosQuery)
                ]);

                setReceitas(receitasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setDespesas(despesasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setContasBancarias(contasSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setGastosAvulsos(gastosSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setInvestimentos(investimentosSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setObjetivos(objetivosSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
            } catch (error) {
                console.error("Erro ao carregar dados do dashboard:", error);
            }
        }
        if (user?.uid) loadData();
    }, [user?.uid]);

    function getDespesaStatus(despesa, hoje) {
        const vencimento = parseDate(despesa.dataVencimento);
        if (despesa.status === "Paga") return "Paga";
        if (vencimento && vencimento < hoje) return "Atrasada";
        return "Em Aberto";
    }

    const handleSyncPluggy = async () => {
        setIsSyncing(true);
        try {
            const functions = getFunctions();
            const syncNow = httpsCallable(functions, 'syncPluggyNow');
            await syncNow();
            alert("Sincronização concluída!");
            window.location.reload(); 
        } catch (error) {
            console.error("Erro ao sincronizar:", error);
            alert("Erro ao sincronizar. Verifique o console.");
        } finally {
            setIsSyncing(false);
        }
    };

    const resumo = useMemo(() => {
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);

        const receitasFiltradas = receitas.filter((r) =>
            isInFilteredMonth(r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao, mesFiltro)
        );
        const despesasFiltradas = despesas.filter((d) =>
            isInFilteredMonth(d.dataVencimento, mesFiltro)
        );

        const totalRecebidas = receitasFiltradas
            .filter((r) => r.status === "Recebido")
            .reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const totalAReceber = receitasFiltradas
            .filter((r) => r.status === "À Receber")
            .reduce((acc, r) => acc + Number(r.valor || 0), 0);
        const totalPagas = despesasFiltradas
            .filter((d) => d.status === "Paga")
            .reduce((acc, d) => acc + Number(d.valor || 0), 0);
        const totalAPagar = despesasFiltradas
            .filter((d) => {
                const status = getDespesaStatus(d, hoje);
                return status === "Atrasada" || status === "Em Aberto";
            })
            .reduce((acc, d) => acc + Number(d.valor || 0), 0);

        // O total de saldos agora é uma soma simples e direta das contas cadastradas (sem filtro de mês!)
        const totalSaldos = contasBancarias.reduce((acc, c) => acc + Number(c.valor || 0), 0);

        const totalGeralReceitas = totalRecebidas + totalAReceber;
        const totalGeralDespesas = totalPagas + totalAPagar;
        const saldoFinal = totalGeralReceitas - totalGeralDespesas;

        return {
            totalRecebidas, totalAReceber, totalPagas, totalAPagar,
            totalSaldos, despesasFiltradas, receitasFiltradas, totalGeralDespesas, totalGeralReceitas, saldoFinal
        };
    }, [receitas, despesas, contasBancarias, mesFiltro]);

    const formatCurrency = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    return (
        <div className="dashboard-container">
            {/* CABEÇALHO */}
            <header className="dashboard-header">
                <div className="header-actions">
                    <div className="header-summary">
                        <div className="summary-item">
                            <p className="summary-label">Já Recebi</p>
                            <p className="summary-value">{formatCurrency(resumo.totalRecebidas)}</p>
                        </div>
                        <div className="summary-item border-left">
                            <p className="summary-label">Ainda falta receber</p>
                            <p className="summary-value">{formatCurrency(resumo.totalAReceber)}</p>
                        </div>
                    </div>
                    <div className="filter-wrapper">
                         <MonthFilter value={mesFiltro} onChange={setMesFiltro} />
                    </div>
                </div>

                <div className="header-summary">
                    <div className="summary-item">
                        <p className="summary-label">Já foi pago</p>
                        <p className="summary-value">{formatCurrency(resumo.totalPagas)}</p>
                    </div>
                    <div className="summary-item border-left">
                        <p className="summary-label">Ainda falta pagar</p>
                        <p className="summary-value">{formatCurrency(resumo.totalAPagar)}</p>
                    </div>
                </div>
            </header>

            <div className="dashboard-grid">
                {/* COLUNA ESQUERDA */}
                <div className="main-column">
                    <div className="summary-cards">
                        <div className="card border-green">
                            <p className="card-label">Receitas</p>
                            <h3 className="card-value">{formatCurrency(resumo.totalGeralReceitas)}</h3>
                        </div>
                        <div className="card border-red">
                            <p className="card-label">Despesas</p>
                            <h3 className="card-value">{formatCurrency(resumo.totalGeralDespesas)}</h3>
                        </div>
                        <div className="card border-blue">
                            <p className="card-label">Saldo Final do Mês</p>
                            <h3 className="card-value">{formatCurrency(resumo.saldoFinal)}</h3>
                        </div>
                    </div>

                    {/* <div className="charts-grid">
                        <div className="chart-card">
                            <CategoryChart
                                items={resumo.despesasFiltradas}
                                mesFiltro={mesFiltro}
                                title="Despesas por categoria"
                                getDateString={(d) => d.dataVencimento}
                                accentColor="#ee5d4aff"
                                emptyMessage="Sem despesas neste mês."
                            />
                        </div>
                        <div className="chart-card">
                            <CategoryChart
                                items={resumo.receitasFiltradas}
                                mesFiltro={mesFiltro}
                                title="Receitas por categoria"
                                getDateString={(r) => r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao}
                                accentColor="#6DC956"
                                emptyMessage="Sem receitas neste mês."
                            />
                        </div>
                    </div> */}

                    <div className="chart-card charts-unified">
	                    {/* Lado Esquerdo: Gráfico de Pizza (deixaremos pronto para os Gastos Avulsos) */}
	                    <CategoryChart
		                    items={gastosAvulsos} 
		                    mesFiltro={mesFiltro}
		                    title="Gastos por Categoria"
		                    getDateString={(g) => g.dataPagamento || g.dataVencimento}
		                    emptyMessage="Sem gastos neste mês."
	                    />      

	                    {/* Lado Direito: Gráfico de Barras Receita vs Despesas */}
	                    <ReceitaDespesaChart
	    	                receitas={receitas}
		                    despesas={despesas}
		                    mesFiltro={mesFiltro}
		                    quantidadeMeses={3}
	                    />
                    </div>

                    <ObjetivosCard
	                    objetivos={objetivos}
	                    onVerMais={() => navigate("/objetivos")}
                    />
                </div>

                {/* COLUNA DIREITA - CONTAS CADASTRADAS */}
                <div className="sidebar-column">

                    {/*    <div className="accounts-panel">
                        <div className="accounts-header">
                            <h3>Contas Cadastradas</h3>
                            <button className="btn-add" onClick={handleSyncPluggy} disabled={isSyncing}>
                                {isSyncing ? <ArrowsClockwise size={20} className="spin-animation" /> : <Plus size={20} />}
                            </button>
                        </div>

                        <div className="accounts-list">
                            {contasBancarias.length === 0 ? (
                                <p className="empty-message">Nenhuma conta encontrada.</p>
                            ) : (
                                contasBancarias.map((conta) => {
                                    const bankStyle = getBankStyles(conta.descricao);
                                    return (
                                        <div key={conta.id} className="account-item">
                                            <div className="account-info">
                                                <div 
                                                    className="bank-icon" 
                                                    style={{ backgroundColor: bankStyle.bg, color: bankStyle.color, width: "44px",
                                                    height: "44px",
                                                    borderRadius: "50%",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    flexShrink: 0,
                                                    border: conta.descricao?.toLowerCase().includes("c6") ? "1px solid #2e2e32" : "none"}}
                                                >
                                                    {bankStyle.logo}
                                                </div>
                                                <div>
                                                    <p className="account-name">{conta.descricao}</p>
                                                    <p className="account-label">Saldo Atual</p>
                                                </div>
                                            </div>
                                            <span className="account-balance">
                                                {formatCurrency(Number(conta.valor || 0))}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div className="accounts-total">
                            <p className="summary-label">Saldo em Contas</p>
                            <p className="total-value">{formatCurrency(resumo.totalSaldos)}</p>
                        </div>
                    </div> */}

                    <ContasBancariasCard contas={contas} />

                    <div className="dashboard-bottom-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "20px" }}>
                        <InvestimentosCard
                            investimentos={investimentos}
                        />
                    </div>
                </div> 
            </div>
        </div>
    );
}