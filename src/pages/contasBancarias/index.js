/* import { useEffect, useState, useContext, useMemo } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { PluggyButton } from "../../components/Pluggy/PluggyButton";
import {
	BankIcon,
	ShieldCheckIcon,
	ArrowsClockwiseIcon,
	CheckCircleIcon,
	InfoIcon,
} from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function getTempoRelativo(dataTimestamp) {
	if (!dataTimestamp) return "Atualizado";
	const data = dataTimestamp?.toDate ? dataTimestamp.toDate() : new Date(dataTimestamp);
	if (Number.isNaN(data.getTime())) return "Atualizado";

	const diffMin = Math.floor((Date.now() - data.getTime()) / 60000);
	if (diffMin < 1) return "agora mesmo";
	if (diffMin < 60) return `há ${diffMin} min`;
	const diffHoras = Math.floor(diffMin / 60);
	if (diffHoras < 24) return `há ${diffHoras}h`;
	const diffDias = Math.floor(diffHoras / 24);
	return `há ${diffDias} ${diffDias === 1 ? "dia" : "dias"}`;
}

function getTemaBanco(nome) {
	const lower = (nome || "").toLowerCase();

	if (lower.includes("nubank") || lower.includes("nu ")) {
		return {
			bg: "#820ad1",
			text: "#ffffff",
			sigla: "nu",
			logoBg: "#ffffff",
			logoText: "#820ad1",
		};
	}

	if (lower.includes("itaú") || lower.includes("itau")) {
		return {
			bg: "#c25000",
			text: "#ffffff",
			sigla: "Itaú",
			logoBg: "#003399",
			logoText: "#ffdb00",
		};
	}

	if (lower.includes("c6")) {
		return {
			bg: "#f7e052",
			text: "#141416",
			sigla: "C6",
			logoBg: "#ffffff",
			logoText: "#141416",
		};
	}

	if (lower.includes("brasil") || lower.includes("bb")) {
		return {
			bg: "#facc15",
			text: "#1e3a8a",
			sigla: "BB",
			logoBg: "#1e3a8a",
			logoText: "#facc15",
		};
	}

	if (lower.includes("inter")) {
		return {
			bg: "#ff7a00",
			text: "#ffffff",
			sigla: "In",
			logoBg: "#ffffff",
			logoText: "#ff7a00",
		};
	}

	return {
		bg: "#27272a",
		text: "#ffffff",
		sigla: (nome || "BC").slice(0, 2).toUpperCase(),
		logoBg: "#3f3f46",
		logoText: "#ffffff",
	};
}

export default function ContasBancarias() {
	const { user } = useContext(AuthContext);
	const [contas, setContas] = useState([]);
	const [loading, setLoading] = useState(true);
	const [contaAtivaId, setContaAtivaId] = useState(null);

	useEffect(() => {
		async function carregarContas() {
			if (!user?.uid) {
				setLoading(false);
				return;
			}
			try {
				const q = query(
					collection(db, "contas_bancarias"),
					where("userID", "==", user.uid),
				);
				const snap = await getDocs(q);
				const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
				setContas(lista);
				if (lista.length > 0) {
					setContaAtivaId(lista[lista.length - 1].id);
				}
			} catch (error) {
				console.error("Erro ao carregar contas bancárias:", error);
			} finally {
				setLoading(false);
			}
		}

		carregarContas();
	}, [user?.uid]);

	const saldoTotal = useMemo(() => {
		return contas.reduce((acc, c) => acc + Number(c.valor || 0), 0);
	}, [contas]);

	// Garante que a conta selecionada fique sempre por último (na frente da pilha)
	const contasOrdenadas = useMemo(() => {
		if (!contaAtivaId || contas.length <= 1) return contas;
		const ativa = contas.find((c) => c.id === contaAtivaId);
		const outras = contas.filter((c) => c.id !== contaAtivaId);
		return ativa ? [...outras, ativa] : contas;
	}, [contas, contaAtivaId]);

	return (
		<div className="contas-page-container">
			<header className="contas-page-header">
				<h1>Contas Bancárias</h1>
				<p>Gerencie suas conexões e acompanhe sua carteira em um só lugar</p>
			</header>

			<div className="contas-layout-grid">
				{COLUNA ESQUERDA: Ação + Flag de sugestão separada }
				<div className="contas-coluna-esquerda">
					<section className="contas-connect-card">
						<div className="contas-connect-icon">
							<BankIcon size={30} color="#7c4dff" weight="duotone" />
						</div>

						<h2>Conectar Nova Conta</h2>

						<div className="pluggy-btn-wrapper">
							<PluggyButton />
						</div>
					</section>

					{ Flag / Card informativo separado }
					<aside className="contas-info-flag">
						<div className="contas-info-flag-header">
							<InfoIcon size={17} color="#a78bfa" weight="fill" />
							<span>Como funciona</span>
						</div>
						<p>
							Adicione suas contas de forma segura via <strong>Open Finance (Pluggy)</strong>.
							Seus saldos, investimentos e movimentações serão atualizados automaticamente no painel.
						</p>
						<div className="contas-info-badges">
							<span className="contas-info-badge">
								<ShieldCheckIcon size={15} color="#22c55e" weight="bold" />
								Somente leitura
							</span>
							<span className="contas-info-badge">
								<ArrowsClockwiseIcon size={15} color="#a78bfa" weight="bold" />
								Sync automático
							</span>
						</div>
					</aside>
				</div>

				{ COLUNA DIREITA: Minha Carteira (cartões empilhados) }
				<section className="contas-carteira-card">
					<div className="carteira-topo">
						<div>
							<span className="carteira-label">SALDO TOTAL</span>
							<strong className="carteira-saldo-total">
								{formatarValorBRL(saldoTotal)}
							</strong>
						</div>
						<div className="carteira-qtd-badge">
							<span>{contas.length}</span>
							<small>{contas.length === 1 ? "conta" : "contas"}</small>
						</div>
					</div>

					{loading ? (
						<div className="carteira-vazio">Carregando sua carteira...</div>
					) : contasOrdenadas.length === 0 ? (
						<div className="carteira-vazio">
							Nenhuma conta conectada ainda. Use o botão ao lado para adicionar seu primeiro banco.
						</div>
					) : (
						<div className="wallet-stack">
							{contasOrdenadas.map((conta, index) => {
								const isAtiva = index === contasOrdenadas.length - 1;
								const tema = getTemaBanco(conta.descricao);
								const nomeExibicao = conta.pluggyTitular
									? `${conta.descricao} · ${conta.pluggyTitular}`
									: conta.descricao || "Conta Bancária";

								return (
									<button
										key={conta.id}
										type="button"
										className={`wallet-card ${isAtiva ? "ativa" : ""}`}
										style={{
											backgroundColor: tema.bg,
											color: tema.text,
											marginTop: index === 0 ? 0 : -18,
											zIndex: index + 1,
										}}
										onClick={() => setContaAtivaId(conta.id)}
									>
										<div className="wallet-card-header">
											<div className="wallet-bank-info">
												<span
													className="wallet-bank-logo"
													style={{
														backgroundColor: tema.logoBg,
														color: tema.logoText,
													}}
												>
													{tema.sigla}
												</span>
												<span className="wallet-bank-name">{nomeExibicao}</span>
											</div>

											<span className="wallet-status-pill">
												<CheckCircleIcon size={14} weight="bold" color="#16a34a" />
												Atualizado
											</span>
										</div>

										{isAtiva && (
											<div className="wallet-card-body">
												<div className="wallet-saldo-bloco">
													<span className="wallet-saldo-label">SALDO EM CONTA</span>
													<strong className="wallet-saldo-valor">
														{formatarValorBRL(conta.valor)}
													</strong>
												</div>
												<span className="wallet-tempo">
													{getTempoRelativo(conta.dataAtualizacao)}
												</span>
											</div>
										)}
									</button>
								);
							})}
						</div>
					)}
				</section>
			</div>
		</div>
	);
} */

import { useEffect, useState, useContext, useMemo } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { PluggyButton } from "../../components/Pluggy/PluggyButton";
import {
	BankIcon,
	ShieldCheckIcon,
	ArrowsClockwiseIcon,
	CheckCircleIcon,
	InfoIcon,
} from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function getTempoRelativo(dataTimestamp) {
	if (!dataTimestamp) return "Atualizado";
	const data = dataTimestamp?.toDate ? dataTimestamp.toDate() : new Date(dataTimestamp);
	if (Number.isNaN(data.getTime())) return "Atualizado";

	const diffMin = Math.floor((Date.now() - data.getTime()) / 60000);
	if (diffMin < 1) return "agora mesmo";
	if (diffMin < 60) return `há ${diffMin} min`;
	const diffHoras = Math.floor(diffMin / 60);
	if (diffHoras < 24) return `há ${diffHoras}h`;
	const diffDias = Math.floor(diffHoras / 24);
	return `há ${diffDias} ${diffDias === 1 ? "dia" : "dias"}`;
}

function getTemaBanco(nome) {
	const lower = (nome || "").toLowerCase();

	if (lower.includes("nubank") || lower.includes("nu ")) {
		return {
			nomeCurto: "Nubank",
			bg: "#820ad1",
			text: "#ffffff",
			border: "transparent",
			sigla: "nu",
			logoBg: "#ffffff",
			logoText: "#820ad1",
			logoImg: "/logos/nubank.png",
		};
	}

	if (lower.includes("itaú") || lower.includes("itau")) {
		return {
			nomeCurto: "Itaú",
			bg: "#c25000",
			text: "#ffffff",
			border: "transparent",
			sigla: "Itaú",
			logoBg: "#003399",
			logoText: "#ffdb00",
			logoImg: "/logos/itau.png",
		};
	}

	if (lower.includes("c6")) {
		return {
			nomeCurto: "C6 Bank",
			bg: "#1f1f24", // Preto grafite destacado do fundo #141416
			text: "#ffffff",
			border: "1px solid #32323a",
			sigla: "C6",
			logoBg: "#ffffff",
			logoText: "#141416",
			logoImg: "/logos/c6.png",
		};
	}

	if (lower.includes("brasil") || lower.includes("bb")) {
		return {
			nomeCurto: "Banco do Brasil",
			bg: "#facc15",
			text: "#1e3a8a",
			border: "transparent",
			sigla: "BB",
			logoBg: "#1e3a8a",
			logoText: "#facc15",
			logoImg: "/logos/bb.png",
		};
	}

	if (lower.includes("inter")) {
		return {
			nomeCurto: "Inter",
			bg: "#ff7a00",
			text: "#ffffff",
			border: "transparent",
			sigla: "In",
			logoBg: "#ffffff",
			logoText: "#ff7a00",
			logoImg: "/logos/inter.png",
		};
	}

	return {
		nomeCurto: nome || "Conta Bancária",
		bg: "#27272a",
		text: "#ffffff",
		border: "transparent",
		sigla: (nome || "BC").slice(0, 2).toUpperCase(),
		logoBg: "#3f3f46",
		logoText: "#ffffff",
		logoImg: null,
	};
}

function LogoBanco({ tema }) {
	const [erroImg, setErroImg] = useState(false);

	if (tema.logoImg && !erroImg) {
		return (
			<span className="wallet-bank-logo" style={{ backgroundColor: tema.logoBg }}>
				<img
					src={tema.logoImg}
					alt={tema.nomeCurto}
					className="wallet-bank-logo-img"
					onError={() => setErroImg(true)}
				/>
			</span>
		);
	}

	return (
		<span
			className="wallet-bank-logo"
			style={{ backgroundColor: tema.logoBg, color: tema.logoText }}
		>
			{tema.sigla}
		</span>
	);
}

export default function ContasBancarias() {
	const { user } = useContext(AuthContext);
	const [contas, setContas] = useState([]);
	const [loading, setLoading] = useState(true);
	const [contaAtivaId, setContaAtivaId] = useState(null);

	useEffect(() => {
		async function carregarContas() {
			if (!user?.uid) {
				setLoading(false);
				return;
			}
			try {
				const q = query(
					collection(db, "contas_bancarias"),
					where("userID", "==", user.uid),
				);
				const snap = await getDocs(q);
				const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
				setContas(lista);
				if (lista.length > 0) {
					setContaAtivaId(lista[lista.length - 1].id);
				}
			} catch (error) {
				console.error("Erro ao carregar contas bancárias:", error);
			} finally {
				setLoading(false);
			}
		}

		carregarContas();
	}, [user?.uid]);

	const saldoTotal = useMemo(() => {
		return contas.reduce((acc, c) => acc + Number(c.valor || 0), 0);
	}, [contas]);

	const contasOrdenadas = useMemo(() => {
		if (!contaAtivaId || contas.length <= 1) return contas;
		const ativa = contas.find((c) => c.id === contaAtivaId);
		const outras = contas.filter((c) => c.id !== contaAtivaId);
		return ativa ? [...outras, ativa] : contas;
	}, [contas, contaAtivaId]);

	return (
		<div className="contas-page-container">
			<header className="contas-page-header">
				<h1>Contas Bancárias</h1>
				<p>Gerencie suas conexões e acompanhe sua carteira em um só lugar</p>
			</header>

			<div className="contas-layout-grid">
				<div className="contas-coluna-esquerda">
					<section className="contas-connect-card">
						<div className="contas-connect-icon">
							<BankIcon size={30} color="#7c4dff" weight="duotone" />
						</div>

						<h2>Conectar Nova Conta</h2>

						<div className="pluggy-btn-wrapper">
							<PluggyButton />
						</div>
					</section>

					<aside className="contas-info-flag">
						<div className="contas-info-flag-header">
							<InfoIcon size={17} color="#a78bfa" weight="fill" />
							<span>Como funciona</span>
						</div>
						<p>
							Adicione suas contas de forma segura via <strong>Open Finance (Pluggy)</strong>.
							Seus saldos, investimentos e movimentações serão atualizados automaticamente no painel.
						</p>
						<div className="contas-info-badges">
							<span className="contas-info-badge">
								<ShieldCheckIcon size={15} color="#22c55e" weight="bold" />
								Somente leitura
							</span>
							<span className="contas-info-badge">
								<ArrowsClockwiseIcon size={15} color="#a78bfa" weight="bold" />
								Sync automático
							</span>
						</div>
					</aside>
				</div>

				<section className="contas-carteira-card">
					<div className="carteira-topo">
						<div>
							<span className="carteira-label">SALDO TOTAL</span>
							<strong className="carteira-saldo-total">
								{formatarValorBRL(saldoTotal)}
							</strong>
						</div>
						<div className="carteira-qtd-badge">
							<span>{contas.length}</span>
							<small>{contas.length === 1 ? "conta" : "contas"}</small>
						</div>
					</div>

					{loading ? (
						<div className="carteira-vazio">Carregando sua carteira...</div>
					) : contasOrdenadas.length === 0 ? (
						<div className="carteira-vazio">
							Nenhuma conta conectada ainda. Use o botão ao lado para adicionar seu primeiro banco.
						</div>
					) : (
						<div className="wallet-stack">
							{contasOrdenadas.map((conta, index) => {
								const isAtiva = index === contasOrdenadas.length - 1;
								const tema = getTemaBanco(conta.descricao);

								return (
									<button
										key={isAtiva ? `${conta.id}-ativa` : conta.id}
										type="button"
										className={`wallet-card ${isAtiva ? "ativa" : ""}`}
										style={{
											backgroundColor: tema.bg,
											color: tema.text,
											borderTop: tema.border,
											marginTop: index === 0 ? 0 : -18,
											zIndex: index + 1,
										}}
										onClick={() => setContaAtivaId(conta.id)}
									>
										<div className="wallet-card-header">
											<div className="wallet-bank-info">
												<LogoBanco tema={tema} />
												<span className="wallet-bank-name">{tema.nomeCurto}</span>
											</div>

											<span className="wallet-status-pill">
												<CheckCircleIcon size={14} weight="bold" color="#16a34a" />
												Atualizado
											</span>
										</div>

										{isAtiva && (
											<div className="wallet-card-body">
												<div className="wallet-saldo-bloco">
													<span className="wallet-saldo-label">SALDO EM CONTA</span>
													<strong className="wallet-saldo-valor">
														{formatarValorBRL(conta.valor)}
													</strong>
												</div>
												<span className="wallet-tempo">
													{getTempoRelativo(conta.dataAtualizacao)}
												</span>
											</div>
										)}
									</button>
								);
							})}
						</div>
					)}
				</section>
			</div>
		</div>
	);
}