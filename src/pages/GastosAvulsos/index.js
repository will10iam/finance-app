import { useEffect, useState, useMemo } from "react";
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
import { onAuthStateChanged } from "firebase/auth";
import { db, auth } from "../../services/firebaseConection"; // ajuste o caminho se necessário
import { renderIconeCategoria } from "../Categoria"; // reutiliza o renderizador de ícones da tela de Categorias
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

export default function GastosAvulsos() {
	const [user, setUser] = useState(null);
	const [gastos, setGastos] = useState([]);
	const [categorias, setCategorias] = useState([]);
	const [loading, setLoading] = useState(true);

	// Filtros
	const [mesFiltro, setMesFiltro] = useState(getMesAtualISO());
	const [busca, setBusca] = useState("");
	const [categoriaFiltro, setCategoriaFiltro] = useState("Todas");

	// Modal/Drawer rápido para novo gasto avulso manual
	const [mostrarFormNovo, setMostrarFormNovo] = useState(false);
	const [novaDescricao, setNovaDescricao] = useState("");
	const [novoValor, setNovoValor] = useState("");
	const [novaData, setNovaData] = useState(new Date().toISOString().slice(0, 10));
	const [novaCategoria, setNovaCategoria] = useState("Outros");
	const [salvandoNovo, setSalvandoNovo] = useState(false);

	useEffect(() => {
		const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
			setUser(currentUser);
			if (currentUser) {
				carregarDados(currentUser.uid);
			} else {
				setLoading(false);
			}
		});
		return () => unsubscribe();
	}, []);

	async function carregarDados(uid) {
		setLoading(true);
		try {
			const [snapGastos, snapCats] = await Promise.all([
				getDocs(query(collection(db, "gastos_avulsos"), where("userID", "==", uid))),
				getDocs(query(collection(db, "categorias_gastos_avulsos"), where("userID", "==", uid))),
			]);

			const listaGastos = snapGastos.docs
				.map((d) => ({ id: d.id, ...d.data() }))
				.sort((a, b) => {
					const dataA = a.dataPagamento || a.dataVencimento || "";
					const dataB = b.dataPagamento || b.dataVencimento || "";
					return dataB.localeCompare(dataA); // Mais recentes primeiro
				});

			const listaCats = snapCats.docs
				.map((d) => ({ id: d.id, ...d.data() }))
				.sort((a, b) => (a.nomeCategoria || "").localeCompare(b.nomeCategoria || ""));

			setGastos(listaGastos);
			setCategorias(listaCats);
			if (listaCats.length > 0 && !listaCats.some((c) => c.nomeCategoria === novaCategoria)) {
				setNovaCategoria(listaCats[0].nomeCategoria);
			}
		} catch (error) {
			console.error("Erro ao carregar gastos avulsos:", error);
		} finally {
			setLoading(false);
		}
	}

	// Mapa rápido de nomeCategoria -> { cor, icone } para estilizar cada linha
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

	// Opções de nomes de categorias (garante que categorias antigas ainda apareçam no select)
	const opcoesCategorias = useMemo(() => {
		const nomes = new Set(categorias.map((c) => c.nomeCategoria));
		for (const g of gastos) {
			if (g.categoria) nomes.add(g.categoria);
		}
		if (nomes.size === 0) {
			["Alimentação", "Transporte", "Saúde", "Casa & Contas", "Lazer & Assinaturas", "Outros"].forEach(
				(n) => nomes.add(n)
			);
		}
		return Array.from(nomes).sort((a, b) => a.localeCompare(b));
	}, [categorias, gastos]);

	// Lista filtrada por mês, categoria e termo de busca
	const gastosFiltrados = useMemo(() => {
		return gastos.filter((item) => {
			const dataRef = (item.dataPagamento || item.dataVencimento || "").slice(0, 7);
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
	}, [gastos, mesFiltro, categoriaFiltro, busca]);

	const resumoMes = useMemo(() => {
		const total = gastosFiltrados.reduce((acc, item) => acc + Number(item.valor || 0), 0);
		const qtd = gastosFiltrados.length;
		const maiorGasto = gastosFiltrados.reduce(
			(max, item) => (Number(item.valor || 0) > max ? Number(item.valor || 0) : max),
			0
		);
		return { total, qtd, maiorGasto };
	}, [gastosFiltrados]);

	// Atualiza a categoria direto no Firestore ao trocar no dropdown da linha
	async function handleAlterarCategoria(gastoId, novaCat) {
		try {
			await updateDoc(doc(db, "gastos_avulsos", gastoId), {
				categoria: novaCat,
			});

			setGastos((prev) =>
				prev.map((item) => (item.id === gastoId ? { ...item, categoria: novaCat } : item))
			);
		} catch (error) {
			console.error("Erro ao atualizar categoria do gasto:", error);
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
				tipo: "Gasto Avulso",
				status: "Paga",
				dataPagamento: novaData,
				dataVencimento: novaData,
				origem: "manual",
				userID: user.uid,
				created: new Date(),
			};

			const docRef = await addDoc(collection(db, "gastos_avulsos"), payload);
			setGastos((prev) => [{ id: docRef.id, ...payload }, ...prev]);

			setNovaDescricao("");
			setNovoValor("");
			setMostrarFormNovo(false);
		} catch (error) {
			console.error("Erro ao salvar gasto manual:", error);
		} finally {
			setSalvandoNovo(false);
		}
	}

    async function handleMoverParaDespesas(item) {
	if (!user) return;

	const confirmar = window.confirm(
		`Mover "${item.descricao}" para Despesas (conciliando se já houver lançamento em aberto)?`
	);
	if (!confirmar) return;

	try {
		const dataTx = item.dataPagamento || item.dataVencimento || new Date().toISOString().slice(0, 10);
		const valorTx = Number(item.valor || 0);
		const txTime = new Date(dataTx).getTime();
		const descBanco = (item.descricao || "")
			.toLowerCase()
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "");

		// 1. Busca despesas em aberto do usuário para tentar conciliar
		const qDespesas = query(
			collection(db, "despesas"),
			where("userID", "==", user.uid)
		);
		const snapDespesas = await getDocs(qDespesas);

		let melhorMatch = null;
		let menorPontuacao = Infinity;
		const janelaMaximaMs = 15 * 24 * 60 * 60 * 1000; // 15 dias

		snapDespesas.forEach((docSnap) => {
			const d = docSnap.data();
			if (d.status !== "Em Aberto" && d.status !== "Atrasada") return;
			if (!d.dataVencimento) return;

			const manualTime = new Date(d.dataVencimento).getTime();
			const diffMs = Math.abs(txTime - manualTime);
			if (diffMs > janelaMaximaMs) return;

			const descManual = (d.descricao || "")
				.toLowerCase()
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "");

			const valorBate = Math.abs(Number(d.valor) - valorTx) <= 0.05;
			const nomeBate =
				descManual.length >= 3 &&
				(descBanco.includes(descManual) || descManual.includes(descBanco));

			if (valorBate || (nomeBate && descManual.length >= 5)) {
				const bonusNome = valorBate && nomeBate ? -1000000000 : 0;
				const pontuacao = diffMs + bonusNome;

				if (pontuacao < menorPontuacao) {
					menorPontuacao = pontuacao;
					melhorMatch = { id: docSnap.id, ...d };
				}
			}
		});

		const batch = writeBatch(db);

		if (melhorMatch) {
			// CONCILIA: atualiza a despesa manual existente para "Paga"
			const despesaExistenteRef = doc(db, "despesas", melhorMatch.id);
			batch.update(despesaExistenteRef, {
				status: "Paga",
				dataPagamento: dataTx,
				valor: valorTx,
				origem: "manual_conciliado",
				...(item.pluggyTransactionId ? { pluggyTransactionId: item.pluggyTransactionId } : {}),
			});
		} else {
			// NÃO ACHOU CORRESPONDENTE: cria como nova despesa
			const snapCats = await getDocs(collection(db, "categorias"));
			const catImportada = snapCats.docs.find(
				(d) => d.data().nomeCategoria === "Importado (Open Finance)"
			);
			const catFallback = catImportada || snapCats.docs[0];

			const { id, ...dadosOriginais } = item;
			const novaDespesaRef = doc(db, "despesas", item.id);

			batch.set(novaDespesaRef, {
				...dadosOriginais,
				userID: user.uid,
				tipo: "Despesa",
				status: "Paga",
				categoria: catFallback ? catFallback.data().nomeCategoria : "Importado (Open Finance)",
				categoriaID: catFallback ? catFallback.id : "",
				dataPagamento: dataTx,
				dataVencimento: dataTx,
			});
		}

		// Remove da coleção 'gastos_avulsos'
		batch.delete(doc(db, "gastos_avulsos", item.id));
		await batch.commit();

		setGastos((prev) => prev.filter((g) => g.id !== item.id));

		if (melhorMatch) {
			alert(`Integrado com sucesso ao lançamento "${melhorMatch.descricao}"!`);
		}
	} catch (error) {
		console.error("Erro ao mover/conciliar registro:", error);
		alert("Não foi possível mover o registro para Despesas.");
	}
}

	async function handleExcluirGasto(id, descricao) {
		const confirmar = window.confirm(`Excluir o gasto "${descricao}"?`);
		if (!confirmar) return;

		try {
			await deleteDoc(doc(db, "gastos_avulsos", id));
			setGastos((prev) => prev.filter((item) => item.id !== id));
		} catch (error) {
			console.error("Erro ao excluir gasto avulso:", error);
		}
	}

	return (
		<div className="gastos-page-container">
			{/* Cabeçalho da Página */}
			<header className="gastos-page-header">
				<div>
					<h1>Gastos Avulsos</h1>
					<p>Acompanhe e categorize suas compras no débito, Pix e gastos do dia a dia</p>
				</div>

				<button
					type="button"
					className="btn-novo-gasto-avulso"
					onClick={() => setMostrarFormNovo((prev) => !prev)}
				>
					{mostrarFormNovo ? <XIcon size={18} weight="bold" /> : <PlusIcon size={18} weight="bold" />}
					<span>{mostrarFormNovo ? "Fechar" : "Novo Gasto"}</span>
				</button>
			</header>

			{/* Formulário Rápido para Lançamento Manual (expande ao clicar em Novo Gasto) */}
			{mostrarFormNovo && (
				<form className="gasto-manual-card" onSubmit={handleAdicionarManual}>
					<div className="gasto-manual-grid">
						<div className="gasto-manual-field">
							<label>DESCRIÇÃO</label>
							<input
								type="text"
								placeholder="Ex: Almoço, Café, Uber..."
								value={novaDescricao}
								onChange={(e) => setNovaDescricao(e.target.value)}
								required
							/>
						</div>

						<div className="gasto-manual-field">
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

						<div className="gasto-manual-field">
							<label>DATA</label>
							<input
								type="date"
								value={novaData}
								onChange={(e) => setNovaData(e.target.value)}
								required
							/>
						</div>

						<div className="gasto-manual-field">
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
							className="btn-salvar-gasto-manual"
							disabled={salvandoNovo}
						>
							{salvandoNovo ? "Salvando..." : "Salvar"}
						</button>
					</div>
				</form>
			)}

			{/* Cards de Resumo do Mês */}
			<div className="gastos-resumo-grid">
				<div className="gasto-resumo-card">
					<span className="gasto-resumo-label">TOTAL NO PERÍODO</span>
					<strong className="gasto-resumo-valor destaque">
						{formatarValorBRL(resumoMes.total)}
					</strong>
				</div>

				<div className="gasto-resumo-card">
					<span className="gasto-resumo-label">LANÇAMENTOS</span>
					<strong className="gasto-resumo-valor">{resumoMes.qtd} registros</strong>
				</div>

				<div className="gasto-resumo-card">
					<span className="gasto-resumo-label">MAIOR GASTO</span>
					<strong className="gasto-resumo-valor">
						{formatarValorBRL(resumoMes.maiorGasto)}
					</strong>
				</div>
			</div>

			{/* Barra de Filtros + Lista de Registros */}
			<section className="gastos-lista-card">
				<div className="gastos-filtros-bar">
					<div className="gasto-filtro-input-box busca">
						<MagnifyingGlassIcon size={17} color="#7c7c8a" />
						<input
							type="text"
							placeholder="Buscar estabelecimento ou descrição..."
							value={busca}
							onChange={(e) => setBusca(e.target.value)}
						/>
					</div>

					<div className="gastos-filtros-direita">
						<div className="gasto-filtro-input-box">
							<CalendarBlankIcon size={17} color="#7c7c8a" />
							<input
								type="month"
								value={mesFiltro}
								onChange={(e) => setMesFiltro(e.target.value)}
							/>
						</div>

						<div className="gasto-filtro-input-box">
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

				{/* Lista de Registros */}
				<div className="gastos-registros-lista">
					{loading ? (
						<div className="gastos-vazio">Carregando gastos avulsos...</div>
					) : gastosFiltrados.length === 0 ? (
						<div className="gastos-vazio">
							Nenhum gasto avulso encontrado para os filtros selecionados.
						</div>
					) : (
						gastosFiltrados.map((item) => {
							const catAtual = item.categoria || "Outros";
							const infoCat = mapaCategorias[catAtual] || {
								cor: "#22c55e",
								icone: "tag",
							};
							const dataExibicao = formatarDataBR(
								item.dataPagamento || item.dataVencimento
							);

							return (
								<div key={item.id} className="gasto-registro-row">
									{/* Esquerda: Ícone da categoria + Descrição + Metadados */}
									<div className="gasto-registro-esquerda">
										<div
											className="gasto-registro-icone"
											style={{
												backgroundColor: `${infoCat.cor}20`,
												border: `1px solid ${infoCat.cor}45`,
											}}
										>
											{renderIconeCategoria(infoCat.icone, 18, infoCat.cor)}
										</div>

										<div className="gasto-registro-textos">
											<span className="gasto-registro-desc">{item.descricao}</span>
											<div className="gasto-registro-meta">
												<span>{dataExibicao}</span>
												{item.pluggyTitular && (
													<>
														<span>·</span>
														<span className="gasto-meta-titular">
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

									{/* Direita: Seletor de Categoria Inline + Valor + Excluir */}
									<div className="gasto-registro-direita">
										<select
											className="gasto-select-categoria"
											value={catAtual}
											onChange={(e) =>
												handleAlterarCategoria(item.id, e.target.value)
											}
											style={{
												borderColor: `${infoCat.cor}55`,
											}}
											aria-label="Alterar categoria"
										>
											{opcoesCategorias.map((cat) => (
												<option key={cat} value={cat}>
													{cat}
												</option>
											))}
										</select>

										<span className="gasto-registro-valor">
											- {formatarValorBRL(item.valor)}
										</span>

										<button
											type="button"
											className="btn-excluir-gasto"
											onClick={() => handleExcluirGasto(item.id, item.descricao)}
											title="Excluir registro"
										>
											<TrashIcon size={16} />
										</button>

                                        <button
	                                        type="button"
	                                        className="btn-mover-despesa"
	                                        onClick={() => handleMoverParaDespesas(item)}
	                                        title="Mover para Despesas (fixas/principais)"
                                        >
	                                        <ArrowBendUpRightIcon size={16} />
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