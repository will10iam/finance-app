import { useEffect, useState, useMemo, useContext } from "react";
import {
	collection,
	getDocs,
	updateDoc,
	deleteDoc,
	addDoc,
	doc,
	query,
	where,
	writeBatch,
} from "firebase/firestore";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { renderIconeCategoria } from "../Categoria";
import {
	MagnifyingGlassIcon,
	FunnelIcon,
	PlusIcon,
	TrashIcon,
	CalendarBlankIcon,
	BankIcon,
	XIcon,
	ArrowBendUpRightIcon,
} from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function formatarDataBR(dataStr) {
	if (!dataStr) return "--/--/----";
	const partes = dataStr.slice(0, 10).split("-");
	if (partes.length !== 3) return dataStr;
	return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function getMesAtualISO() {
	const hoje = new Date();
	const ano = hoje.getFullYear();
	const mes = String(hoje.getMonth() + 1).padStart(2, "0");
	return `${ano}-${mes}`;
}

export default function ReceitasAvulsas() {
	const { user } = useContext(AuthContext);
	const [receitas, setReceitas] = useState([]);
	const [categorias, setCategorias] = useState([]);
	const [loading, setLoading] = useState(true);

	// Filtros
	const [mesFiltro, setMesFiltro] = useState(getMesAtualISO());
	const [busca, setBusca] = useState("");
	const [categoriaFiltro, setCategoriaFiltro] = useState("Todas");

	// Formulário rápido manual
	const [mostrarFormNovo, setMostrarFormNovo] = useState(false);
	const [novaDescricao, setNovaDescricao] = useState("");
	const [novoValor, setNovoValor] = useState("");
	const [novaData, setNovaData] = useState(new Date().toISOString().slice(0, 10));
	const [novaCategoria, setNovaCategoria] = useState("Outros");
	const [salvandoNovo, setSalvandoNovo] = useState(false);

	const CATEGORIAS_RECEITAS_AVULSAS = [
	"Estorno",
	"Importado (Open Finance)",
	"Outros",
	"Pix Recebido",
	"Reembolso",
	"Rendimentos",
	"Movimentação entre Contas",
];

	useEffect(() => {
		if (user?.uid) {
			carregarDados(user.uid);
		} else {
			setLoading(false);
		}
	}, [user?.uid]);

	async function carregarDados(uid) {
		setLoading(true);
		try {
			const [snapReceitas, snapCats] = await Promise.all([
				getDocs(query(collection(db, "receitas_avulsas"), where("userID", "==", uid))),
				getDocs(collection(db, "categorias")),
			]);

			const listaReceitas = snapReceitas.docs
				.map((d) => ({ id: d.id, ...d.data() }))
				.sort((a, b) => {
					const dataA = a.dataRecebimento || a.dataPrevisao || "";
					const dataB = b.dataRecebimento || b.dataPrevisao || "";
					return dataB.localeCompare(dataA);
				});

			const listaCats = snapCats.docs
				.map((d) => ({ id: d.id, ...d.data() }))
				.filter((item) => !item.userID || item.userID === uid)
				.sort((a, b) => (a.nomeCategoria || "").localeCompare(b.nomeCategoria || ""));

			setReceitas(listaReceitas);
			setCategorias(listaCats);
		} catch (error) {
			console.error("Erro ao carregar receitas avulsas:", error);
		} finally {
			setLoading(false);
		}
	}

	const mapaCategorias = useMemo(() => {
		const mapa = {};
		for (const cat of categorias) {
			mapa[cat.nomeCategoria] = {
				cor: cat.cor || "#22c55e",
				icone: cat.icone || "tag",
			};
		}
		return mapa;
	}, [categorias]);

	const opcoesCategorias = useMemo(() => {
		const nomes = new Set(CATEGORIAS_RECEITAS_AVULSAS);
		for (const r of receitas) {
			if (r.categoria && CATEGORIAS_RECEITAS_AVULSAS.includes(r.categoria)) {
				nomes.add(r.categoria);
			}
		}
		return Array.from(nomes).sort((a, b) => a.localeCompare(b));
	}, [receitas]);

	const receitasFiltradas = useMemo(() => {
		return receitas.filter((item) => {
			const dataRef = (item.dataRecebimento || item.dataPrevisao || "").slice(0, 7);
			if (mesFiltro && dataRef !== mesFiltro) return false;

			if (categoriaFiltro !== "Todas" && (item.categoria || "Outros") !== categoriaFiltro) {
				return false;
			}

			if (busca.trim()) {
				const termo = busca.toLowerCase();
				const desc = (item.descricao || "").toLowerCase();
				const titular = (item.pluggyTitular || "").toLowerCase();
				if (!desc.includes(termo) && !titular.includes(termo)) return false;
			}

			return true;
		});
	}, [receitas, mesFiltro, categoriaFiltro, busca]);

	const resumoMes = useMemo(() => {
		const total = receitasFiltradas.reduce((acc, item) => acc + Number(item.valor || 0), 0);
		const qtd = receitasFiltradas.length;
		const maiorReceita = receitasFiltradas.reduce(
			(max, item) => (Number(item.valor || 0) > max ? Number(item.valor || 0) : max),
			0
		);
		return { total, qtd, maiorReceita };
	}, [receitasFiltradas]);

	async function handleAlterarCategoria(receitaId, novaCat) {
		try {
			await updateDoc(doc(db, "receitas_avulsas", receitaId), {
				categoria: novaCat,
			});

			setReceitas((prev) =>
				prev.map((item) => (item.id === receitaId ? { ...item, categoria: novaCat } : item))
			);
		} catch (error) {
			console.error("Erro ao atualizar categoria da receita:", error);
			alert("Não foi possível atualizar a categoria.");
		}
	}

	async function handleAdicionarManual(e) {
		e.preventDefault();
		if (!user || !novaDescricao.trim() || !novoValor) return;

		setSalvandoNovo(true);
		try {
			const valorNum = Number(String(novoValor).replace(",", "."));
			const payload = {
				descricao: novaDescricao.trim(),
				valor: valorNum,
				categoria: novaCategoria,
				tipo: "Receita Avulsa",
				status: "Recebido",
				dataRecebimento: novaData,
				dataPrevisao: novaData,
				origem: "manual",
				userID: user.uid,
				created: new Date(),
			};

			const docRef = await addDoc(collection(db, "receitas_avulsas"), payload);
			setReceitas((prev) => [{ id: docRef.id, ...payload }, ...prev]);

			setNovaDescricao("");
			setNovoValor("");
			setMostrarFormNovo(false);
		} catch (error) {
			console.error("Erro ao salvar receita avulsa manual:", error);
		} finally {
			setSalvandoNovo(false);
		}
	}

	async function handleExcluirReceita(id, descricao) {
		const confirmar = window.confirm(`Excluir a receita "${descricao}"?`);
		if (!confirmar) return;

		try {
			await deleteDoc(doc(db, "receitas_avulsos", id));
			setReceitas((prev) => prev.filter((item) => item.id !== id));
		} catch (error) {
			// Fallback garantido para o nome exato da coleção 'receitas_avulsas'
			try {
				await deleteDoc(doc(db, "receitas_avulsas", id));
				setReceitas((prev) => prev.filter((item) => item.id !== id));
			} catch (err) {
				console.error("Erro ao excluir receita avulsa:", err);
			}
		}
	}

	async function handleMoverParaReceitas(item) {
		if (!user) return;

		const confirmar = window.confirm(
			`Mover "${item.descricao}" para Receitas (conciliando se já houver lançamento à receber)?`
		);
		if (!confirmar) return;

		try {
			const dataTx = item.dataRecebimento || item.dataPrevisao || new Date().toISOString().slice(0, 10);
			const valorTx = Number(item.valor || 0);
			const txTime = new Date(dataTx).getTime();
			const descBanco = (item.descricao || "")
				.toLowerCase()
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "");

			const qReceitas = query(collection(db, "receitas"), where("userID", "==", user.uid));
			const snapReceitas = await getDocs(qReceitas);

			let melhorMatch = null;
			let menorPontuacao = Infinity;
			const janelaMaximaMs = 15 * 24 * 60 * 60 * 1000;

			snapReceitas.forEach((docSnap) => {
				const r = docSnap.data();
				if (r.status !== "À Receber" && r.status !== "Atrasada") return;
				if (!r.dataPrevisao) return;

				const manualTime = new Date(r.dataPrevisao).getTime();
				const diffMs = Math.abs(txTime - manualTime);
				if (diffMs > janelaMaximaMs) return;

				const descManual = (r.descricao || "")
					.toLowerCase()
					.normalize("NFD")
					.replace(/[\u0300-\u036f]/g, "");

				const valorBate = Math.abs(Number(r.valor) - valorTx) <= 0.05;
				const nomeBate =
					descManual.length >= 3 &&
					(descBanco.includes(descManual) || descManual.includes(descBanco));

				if (valorBate || (nomeBate && descManual.length >= 5)) {
					const bonusNome = valorBate && nomeBate ? -1000000000 : 0;
					const pontuacao = diffMs + bonusNome;
					if (pontuacao < menorPontuacao) {
						menorPontuacao = pontuacao;
						melhorMatch = { id: docSnap.id, ...r };
					}
				}
			});

			const batch = writeBatch(db);

			if (melhorMatch) {
				batch.update(doc(db, "receitas", melhorMatch.id), {
					status: "Recebido",
					dataRecebimento: dataTx,
					valor: valorTx,
					origem: "manual_conciliado",
					...(item.pluggyTransactionId ? { pluggyTransactionId: item.pluggyTransactionId } : {}),
				});
			} else {
				const catImportada = categorias.find(
					(c) => c.nomeCategoria === "Importado (Open Finance)"
				);
				const catFallback = catImportada || categorias[0];
				const { id, ...dadosOriginais } = item;

				batch.set(doc(db, "receitas", item.id), {
					...dadosOriginais,
					userID: user.uid,
					tipo: "Receita",
					status: "Recebido",
					categoria: catFallback ? catFallback.nomeCategoria : "Importado (Open Finance)",
					categoriaID: catFallback ? catFallback.id : "",
					dataRecebimento: dataTx,
					dataPrevisao: dataTx,
				});
			}

			batch.delete(doc(db, "receitas_avulsas", item.id));
			await batch.commit();

			setReceitas((prev) => prev.filter((r) => r.id !== item.id));

			if (melhorMatch) {
				alert(`Integrado com sucesso ao lançamento "${melhorMatch.descricao}"!`);
			}
		} catch (error) {
			console.error("Erro ao mover/conciliar receita:", error);
			alert("Não foi possível mover o registro para Receitas.");
		}
	}

	return (
		<div className="receitas-avulsas-container">
			<header className="receitas-avulsas-header">
				<div>
					<h1>Receitas Avulsas</h1>
					<p>Acompanhe Pix recebidos, estornos, reembolsos e entradas extras</p>
				</div>

				<button
					type="button"
					className="btn-nova-receita-avulsa"
					onClick={() => setMostrarFormNovo((prev) => !prev)}
				>
					{mostrarFormNovo ? <XIcon size={18} weight="bold" /> : <PlusIcon size={18} weight="bold" />}
					<span>{mostrarFormNovo ? "Fechar" : "Nova Receita"}</span>
				</button>
			</header>

			{mostrarFormNovo && (
				<form className="receita-manual-card" onSubmit={handleAdicionarManual}>
					<div className="receita-manual-grid">
						<div className="receita-manual-field">
							<label>DESCRIÇÃO</label>
							<input
								type="text"
								placeholder="Ex: Reembolso, Freelance, Venda..."
								value={novaDescricao}
								onChange={(e) => setNovaDescricao(e.target.value)}
								required
							/>
						</div>

						<div className="receita-manual-field">
							<label>VALOR (R$)</label>
							<input
								type="number"
								step="0.01"
								min="0.01"
								placeholder="0,00"
								value={novoValor}
								onChange={(e) => setNovoValor(e.target.value)}
								required
							/>
						</div>

						<div className="receita-manual-field">
							<label>DATA</label>
							<input
								type="date"
								value={novaData}
								onChange={(e) => setNovaData(e.target.value)}
								required
							/>
						</div>

						<div className="receita-manual-field">
							<label>CATEGORIA</label>
							<select
								value={novaCategoria}
								onChange={(e) => setNovaCategoria(e.target.value)}
							>
								{opcoesCategorias.map((cat) => (
									<option key={cat} value={cat}>
										{cat}
									</option>
								))}
							</select>
						</div>

						<button
							type="submit"
							className="btn-salvar-receita-manual"
							disabled={salvandoNovo}
						>
							{salvandoNovo ? "Salvando..." : "Salvar"}
						</button>
					</div>
				</form>
			)}

			<div className="receitas-resumo-grid">
				<div className="receita-resumo-card">
					<span className="receita-resumo-label">TOTAL NO PERÍODO</span>
					<strong className="receita-resumo-valor destaque">
						{formatarValorBRL(resumoMes.total)}
					</strong>
				</div>

				<div className="receita-resumo-card">
					<span className="receita-resumo-label">LANÇAMENTOS</span>
					<strong className="receita-resumo-valor">{resumoMes.qtd} registros</strong>
				</div>

				<div className="receita-resumo-card">
					<span className="receita-resumo-label">MAIOR ENTRADA</span>
					<strong className="receita-resumo-valor">
						{formatarValorBRL(resumoMes.maiorReceita)}
					</strong>
				</div>
			</div>

			<section className="receitas-lista-card">
				<div className="receitas-filtros-bar">
					<div className="receita-filtro-input-box busca">
						<MagnifyingGlassIcon size={17} color="#7c7c8a" />
						<input
							type="text"
							placeholder="Buscar origem ou descrição..."
							value={busca}
							onChange={(e) => setBusca(e.target.value)}
						/>
					</div>

					<div className="receitas-filtros-direita">
						<div className="receita-filtro-input-box">
							<CalendarBlankIcon size={17} color="#7c7c8a" />
							<input
								type="month"
								value={mesFiltro}
								onChange={(e) => setMesFiltro(e.target.value)}
							/>
						</div>

						<div className="receita-filtro-input-box">
							<FunnelIcon size={17} color="#7c7c8a" />
							<select
								value={categoriaFiltro}
								onChange={(e) => setCategoriaFiltro(e.target.value)}
							>
								<option value="Todas">Todas as categorias</option>
								{opcoesCategorias.map((cat) => (
									<option key={cat} value={cat}>
										{cat}
									</option>
								))}
							</select>
						</div>
					</div>
				</div>

				<div className="receitas-registros-lista">
					{loading ? (
						<div className="receitas-vazio">Carregando receitas avulsas...</div>
					) : receitasFiltradas.length === 0 ? (
						<div className="receitas-vazio">
							Nenhuma receita avulsa encontrada para os filtros selecionados.
						</div>
					) : (
						receitasFiltradas.map((item) => {
							const catAtual = item.categoria || "Outros";
							const infoCat = mapaCategorias[catAtual] || {
								cor: "#22c55e",
								icone: "tag",
							};
							const dataExibicao = formatarDataBR(
								item.dataRecebimento || item.dataPrevisao
							);

							return (
								<div key={item.id} className="receita-registro-row">
									<div className="receita-registro-esquerda">
										<div
											className="receita-registro-icone"
											style={{
												backgroundColor: `${infoCat.cor}20`,
												border: `1px solid ${infoCat.cor}45`,
											}}
										>
											{renderIconeCategoria(infoCat.icone, 18, infoCat.cor)}
										</div>

										<div className="receita-registro-textos">
											<span className="receita-registro-desc">{item.descricao}</span>
											<div className="receita-registro-meta">
												<span>{dataExibicao}</span>
												{item.pluggyTitular && (
													<>
														<span>·</span>
														<span className="receita-meta-titular">
															<BankIcon size={12} />
															{item.pluggyTitular}
														</span>
													</>
												)}
												{item.origem === "manual" && (
													<>
														<span>·</span>
														<span>Manual</span>
													</>
												)}
											</div>
										</div>
									</div>

									<div className="receita-registro-direita">
										<select
											className="receita-select-categoria"
											value={catAtual}
											onChange={(e) =>
												handleAlterarCategoria(item.id, e.target.value)
											}
											style={{ borderColor: `${infoCat.cor}55` }}
											aria-label="Alterar categoria"
										>
											{opcoesCategorias.map((cat) => (
												<option key={cat} value={cat}>
													{cat}
												</option>
											))}
										</select>

										<span className="receita-registro-valor">
											+ {formatarValorBRL(item.valor)}
										</span>

										<button
											type="button"
											className="btn-mover-receita"
											onClick={() => handleMoverParaReceitas(item)}
											title="Mover para Receitas (principais)"
										>
											<ArrowBendUpRightIcon size={16} />
										</button>

										<button
											type="button"
											className="btn-excluir-receita"
											onClick={() => handleExcluirReceita(item.id, item.descricao)}
											title="Excluir registro"
										>
											<TrashIcon size={16} />
										</button>
									</div>
								</div>
							);
						})
					)}
				</div>
			</section>
		</div>
	);
}