import { useEffect, useState, useContext, useMemo } from "react";
import {
	collection,
	getDocs,
	addDoc,
	updateDoc,
	deleteDoc,
	doc,
	query,
	where,
} from "firebase/firestore";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import {
	PlusIcon,
	TargetIcon,
	TrashIcon,
	PencilSimpleIcon,
	CalendarBlankIcon,
	CheckCircleIcon,
	XIcon,
	CoinsIcon,
} from "@phosphor-icons/react";
import "./index.css";

const CORES_OBJETIVO = [
	"#7c4dff", // Roxo padrão 72Finn
	"#22c55e", // Verde
	"#3b82f6", // Azul
	"#f59e0b", // Amarelo/Laranja
	"#ec4899", // Rosa
	"#06b6d4", // Ciano
];

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function formatarDataBR(dataStr) {
	if (!dataStr) return "Sem prazo";
	const partes = dataStr.slice(0, 10).split("-");
	if (partes.length !== 3) return dataStr;
	return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function calcularAporteMensal(valorAlvo, valorAtual, dataMeta) {
	const falta = Math.max(0, Number(valorAlvo || 0) - Number(valorAtual || 0));
	if (falta === 0 || !dataMeta) return null;

	const hoje = new Date();
	const meta = new Date(`${dataMeta}T00:00:00`);
	const diffAnos = meta.getFullYear() - hoje.getFullYear();
	const diffMeses = meta.getMonth() - hoje.getMonth();
	const totalMeses = diffAnos * 12 + diffMeses;

	if (totalMeses <= 0) {
		return { texto: "Prazo vencendo este mês", valorMensal: falta };
	}

	const valorMensal = falta / totalMeses;
	return {
		texto: `${formatarValorBRL(valorMensal)}/mês (${totalMeses} ${totalMeses === 1 ? "mês" : "meses"})`,
		valorMensal,
	};
}

export default function Objetivos() {
	const { user } = useContext(AuthContext);
	const [objetivos, setObjetivos] = useState([]);
	const [loading, setLoading] = useState(true);

	// Modal de Criar / Editar
	const [showFormModal, setShowFormModal] = useState(false);
	const [editandoId, setEditandoId] = useState(null);
	const [nome, setNome] = useState("");
	const [valorAlvo, setValorAlvo] = useState("");
	const [valorAtual, setValorAtual] = useState("");
	const [dataMeta, setDataMeta] = useState("");
	const [cor, setCor] = useState(CORES_OBJETIVO[0]);
	const [salvando, setSalvando] = useState(false);

	// Modal de Aporte Rápido
	const [objetivoAporte, setObjetivoAporte] = useState(null);
	const [valorAporte, setValorAporte] = useState("");

	useEffect(() => {
		if (user?.uid) {
			carregarObjetivos(user.uid);
		} else {
			setLoading(false);
		}
	}, [user?.uid]);

	async function carregarObjetivos(uid) {
		setLoading(true);
		try {
			const q = query(collection(db, "objetivos"), where("userID", "==", uid));
			const snap = await getDocs(q);
			const lista = snap.docs
				.map((d) => ({ id: d.id, ...d.data() }))
				.sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
			setObjetivos(lista);
		} catch (error) {
			console.error("Erro ao carregar objetivos:", error);
		} finally {
			setLoading(false);
		}
	}

	const resumo = useMemo(() => {
		const totalGuardado = objetivos.reduce(
			(acc, o) => acc + Number(o.valorAtual || 0),
			0,
		);
		const totalAlvo = objetivos.reduce(
			(acc, o) => acc + Number(o.valorAlvo || 0),
			0,
		);
		const concluidos = objetivos.filter(
			(o) => Number(o.valorAtual || 0) >= Number(o.valorAlvo || 0) && Number(o.valorAlvo || 0) > 0,
		).length;
		const percentualGeral =
			totalAlvo > 0 ? Math.min(100, (totalGuardado / totalAlvo) * 100) : 0;

		return { totalGuardado, totalAlvo, concluidos, percentualGeral };
	}, [objetivos]);

	function abrirModalNovo() {
		setEditandoId(null);
		setNome("");
		setValorAlvo("");
		setValorAtual("0");
		setDataMeta("");
		setCor(CORES_OBJETIVO[0]);
		setShowFormModal(true);
	}

	function abrirModalEditar(obj) {
		setEditandoId(obj.id);
		setNome(obj.nome || "");
		setValorAlvo(String(obj.valorAlvo || ""));
		setValorAtual(String(obj.valorAtual || 0));
		setDataMeta(obj.dataMeta || "");
		setCor(obj.cor || CORES_OBJETIVO[0]);
		setShowFormModal(true);
	}

	async function handleSalvarObjetivo(e) {
		e.preventDefault();
		if (!user || !nome.trim() || !valorAlvo) return;

		setSalvando(true);
		const alvoNum = Number(String(valorAlvo).replace(",", "."));
		const atualNum = Number(String(valorAtual || 0).replace(",", "."));

		try {
			if (editandoId) {
				const updatePayload = {
					nome: nome.trim(),
					valorAlvo: alvoNum,
					valorAtual: atualNum,
					dataMeta: dataMeta || "",
					cor,
				};
				await updateDoc(doc(db, "objetivos", editandoId), updatePayload);
				setObjetivos((prev) =>
					prev.map((o) => (o.id === editandoId ? { ...o, ...updatePayload } : o)),
				);
			} else {
				const novoPayload = {
					nome: nome.trim(),
					valorAlvo: alvoNum,
					valorAtual: atualNum,
					dataMeta: dataMeta || "",
					cor,
					userID: user.uid,
					created: new Date(),
				};
				const docRef = await addDoc(collection(db, "objetivos"), novoPayload);
				setObjetivos((prev) => [...prev, { id: docRef.id, ...novoPayload }]);
			}

			setShowFormModal(false);
		} catch (error) {
			console.error("Erro ao salvar objetivo:", error);
			alert("Não foi possível salvar o objetivo.");
		} finally {
			setSalvando(false);
		}
	}

	async function handleConfirmarAporte(e) {
		e.preventDefault();
		if (!objetivoAporte || !valorAporte) return;

		const delta = Number(String(valorAporte).replace(",", "."));
		if (Number.isNaN(delta) || delta === 0) return;

		const novoValorAtual = Math.max(0, Number(objetivoAporte.valorAtual || 0) + delta);

		try {
			await updateDoc(doc(db, "objetivos", objetivoAporte.id), {
				valorAtual: novoValorAtual,
			});

			setObjetivos((prev) =>
				prev.map((o) =>
					o.id === objetivoAporte.id ? { ...o, valorAtual: novoValorAtual } : o,
				),
			);

			setObjetivoAporte(null);
			setValorAporte("");
		} catch (error) {
			console.error("Erro ao registrar aporte:", error);
			alert("Não foi possível atualizar o saldo do objetivo.");
		}
	}

	async function handleExcluir(obj) {
		const confirmar = window.confirm(`Excluir o objetivo "${obj.nome}"?`);
		if (!confirmar) return;

		try {
			await deleteDoc(doc(db, "objetivos", obj.id));
			setObjetivos((prev) => prev.filter((o) => o.id !== obj.id));
		} catch (error) {
			console.error("Erro ao excluir objetivo:", error);
		}
	}

	return (
		<div className="objetivos-page-container">
			<header className="objetivos-page-header">
				<div>
					<h1>Objetivos</h1>
					<p>Defina suas metas financeiras e acompanhe sua evolução</p>
				</div>

				<button
					type="button"
					className="btn-novo-objetivo"
					onClick={abrirModalNovo}
				>
					<PlusIcon size={18} weight="bold" />
					<span>Novo Objetivo</span>
				</button>
			</header>

			{/* Cards de Resumo Geral */}
			<div className="objetivos-resumo-grid">
				<div className="objetivo-resumo-card">
					<span className="objetivo-resumo-label">TOTAL GUARDADO</span>
					<strong className="objetivo-resumo-valor destaque">
						{formatarValorBRL(resumo.totalGuardado)}
					</strong>
				</div>

				<div className="objetivo-resumo-card">
					<span className="objetivo-resumo-label">META TOTAL</span>
					<strong className="objetivo-resumo-valor">
						{formatarValorBRL(resumo.totalAlvo)}
					</strong>
				</div>

				<div className="objetivo-resumo-card">
					<span className="objetivo-resumo-label">PROGRESSO GERAL</span>
					<strong className="objetivo-resumo-valor">
						{resumo.percentualGeral.toFixed(1)}%
					</strong>
				</div>
			</div>

			{/* Grade de Objetivos */}
			{loading ? (
				<div className="objetivos-vazio">Carregando objetivos...</div>
			) : objetivos.length === 0 ? (
				<div className="objetivos-vazio-card">
					<TargetIcon size={40} color="rgba(255,255,255,0.25)" />
					<h3>Nenhum objetivo cadastrado ainda</h3>
					<p>
						Crie sua primeira meta (como Reserva de Emergência, Viagem ou Carro) para
						acompanhar seu progresso aqui.
					</p>
					<button
						type="button"
						className="btn-novo-objetivo"
						onClick={abrirModalNovo}
					>
						<PlusIcon size={18} weight="bold" />
						<span>Criar primeiro objetivo</span>
					</button>
				</div>
			) : (
				<div className="objetivos-grid">
					{objetivos.map((obj) => {
						const alvo = Number(obj.valorAlvo || 0);
						const atual = Number(obj.valorAtual || 0);
						const falta = Math.max(0, alvo - atual);
						const percentual = alvo > 0 ? Math.min(100, (atual / alvo) * 100) : 0;
						const concluido = alvo > 0 && atual >= alvo;
						const corCard = concluido ? "#22c55e" : obj.cor || "#7c4dff";
						const aporteInfo = calcularAporteMensal(alvo, atual, obj.dataMeta);

						return (
							<div key={obj.id} className="objetivo-card">
								<div className="objetivo-card-top">
									<div className="objetivo-card-titulo">
										<div
											className="objetivo-card-icone"
											style={{
												backgroundColor: `${corCard}20`,
												border: `1px solid ${corCard}45`,
											}}
										>
											{concluido ? (
												<CheckCircleIcon size={20} color={corCard} weight="fill" />
											) : (
												<TargetIcon size={20} color={corCard} weight="bold" />
											)}
										</div>
										<div>
											<h3>{obj.nome}</h3>
											<span className="objetivo-card-prazo">
												<CalendarBlankIcon size={13} />
												{obj.dataMeta ? `Meta: ${formatarDataBR(obj.dataMeta)}` : "Sem prazo definido"}
											</span>
										</div>
									</div>

									<div className="objetivo-card-acoes">
										<button
											type="button"
											className="btn-acao-obj"
											onClick={() => abrirModalEditar(obj)}
											title="Editar objetivo"
										>
											<PencilSimpleIcon size={16} />
										</button>
										<button
											type="button"
											className="btn-acao-obj excluir"
											onClick={() => handleExcluir(obj)}
											title="Excluir objetivo"
										>
											<TrashIcon size={16} />
										</button>
									</div>
								</div>

								<div className="objetivo-card-valores">
									<div>
										<span className="objetivo-sub-label">Guardado</span>
										<strong style={{ color: corCard }}>
											{formatarValorBRL(atual)}
										</strong>
									</div>
									<div className="objetivo-alvo-col">
										<span className="objetivo-sub-label">Meta</span>
										<strong>{formatarValorBRL(alvo)}</strong>
									</div>
								</div>

								<div className="objetivo-progresso-wrapper">
									<div className="objetivo-progresso-bg">
										<div
											className="objetivo-progresso-fill"
											style={{
												width: `${percentual}%`,
												backgroundColor: corCard,
											}}
										/>
									</div>
									<span className="objetivo-progresso-pct">
										{percentual.toFixed(0)}%
									</span>
								</div>

								<div className="objetivo-card-footer">
									<span className="objetivo-estimativa">
										{concluido
											? "Meta atingida!"
											: aporteInfo
											? `Sugestão: ${aporteInfo.texto}`
											: `Faltam ${formatarValorBRL(falta)}`}
									</span>

									<button
										type="button"
										className="btn-aportar-obj"
										onClick={() => {
											setObjetivoAporte(obj);
											setValorAporte("");
										}}
									>
										<CoinsIcon size={15} weight="bold" />
										<span>Aportar</span>
									</button>
								</div>
							</div>
						);
					})}
				</div>
			)}

			{/* Modal Criar / Editar Objetivo */}
			{showFormModal && (
				<div className="objetivo-modal-overlay">
					<form className="objetivo-modal-box" onSubmit={handleSalvarObjetivo}>
						<div className="objetivo-modal-header">
							<h3>{editandoId ? "Editar Objetivo" : "Novo Objetivo"}</h3>
							<button
								type="button"
								className="btn-fechar-modal"
								onClick={() => setShowFormModal(false)}
							>
								<XIcon size={18} />
							</button>
						</div>

						<div className="objetivo-modal-field">
							<label>NOME DO OBJETIVO</label>
							<input
								type="text"
								placeholder="Ex: Reserva de Emergência, Viagem..."
								value={nome}
								onChange={(e) => setNome(e.target.value)}
								required
							/>
						</div>

						<div className="objetivo-modal-row">
							<div className="objetivo-modal-field">
								<label>VALOR ALVO (R$)</label>
								<input
									type="number"
									step="0.01"
									min="0.01"
									placeholder="0,00"
									value={valorAlvo}
									onChange={(e) => setValorAlvo(e.target.value)}
									required
								/>
							</div>

							<div className="objetivo-modal-field">
								<label>JÁ GUARDADO (R$)</label>
								<input
									type="number"
									step="0.01"
									min="0"
									placeholder="0,00"
									value={valorAtual}
									onChange={(e) => setValorAtual(e.target.value)}
								/>
							</div>
						</div>

						<div className="objetivo-modal-field">
							<label>DATA META (OPCIONAL)</label>
							<input
								type="date"
								value={dataMeta}
								onChange={(e) => setDataMeta(e.target.value)}
							/>
						</div>

						<div className="objetivo-modal-field">
							<label>COR DE DESTAQUE</label>
							<div className="objetivo-cores-lista">
								{CORES_OBJETIVO.map((c) => (
									<button
										key={c}
										type="button"
										className={`objetivo-cor-btn ${cor === c ? "ativa" : ""}`}
										style={{ backgroundColor: c }}
										onClick={() => setCor(c)}
										aria-label={`Selecionar cor ${c}`}
									/>
								))}
							</div>
						</div>

						<div className="objetivo-modal-actions">
							<button
								type="button"
								className="btn-obj-ghost"
								onClick={() => setShowFormModal(false)}
							>
								Cancelar
							</button>
							<button
								type="submit"
								className="btn-obj-primario"
								disabled={salvando}
							>
								{salvando ? "Salvando..." : editandoId ? "Salvar alterações" : "Criar objetivo"}
							</button>
						</div>
					</form>
				</div>
			)}

			{/* Modal Aporte Rápido */}
			{objetivoAporte && (
				<div className="objetivo-modal-overlay">
					<form className="objetivo-modal-box" onSubmit={handleConfirmarAporte}>
						<div className="objetivo-modal-header">
							<h3>Registrar Aporte</h3>
							<button
								type="button"
								className="btn-fechar-modal"
								onClick={() => setObjetivoAporte(null)}
							>
								<XIcon size={18} />
							</button>
						</div>

						<p className="objetivo-modal-desc">
							Adicione um valor em <strong>{objetivoAporte.nome}</strong> (use sinal negativo, como -100, caso precise registrar uma retirada).
						</p>

						<div className="objetivo-modal-field">
							<label>VALOR DO APORTE (R$)</label>
							<input
								type="number"
								step="0.01"
								placeholder="Ex: 250.00"
								value={valorAporte}
								onChange={(e) => setValorAporte(e.target.value)}
								autoFocus
								required
							/>
						</div>

						<div className="objetivo-modal-actions">
							<button
								type="button"
								className="btn-obj-ghost"
								onClick={() => setObjetivoAporte(null)}
							>
								Cancelar
							</button>
							<button type="submit" className="btn-obj-primario">
								Confirmar Aporte
							</button>
						</div>
					</form>
				</div>
			)}
		</div>
	);
}