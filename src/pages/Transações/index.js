/* import { useEffect, useState, useContext } from "react";
import {
	addDoc,
	collection,
	deleteDoc,
	doc,
	getDocs,
	query,
	where,
	writeBatch,
} from "firebase/firestore";
import { Link, useNavigate } from "react-router-dom";
import { AuthContext } from "../../contexts/auth";
import {
	FaArrowUp,
	FaArrowDown,
	FaRegTrashAlt,
	FaRegEdit,
} from "react-icons/fa";

import { db } from "../../services/firebaseConection";
import Title from "../../components/Title";
import MonthFilter from "../../components/MonthFilter";
import { CopyIcon, ArrowBendUpRightIcon } from "@phosphor-icons/react";

import "./index.css";

function isInFilteredMonth(dataString, mesFiltro) {
	if (!mesFiltro) return true;
	return dataString?.slice(0, 7) === mesFiltro;
}

export default function Transacoes() {
	const [aba, setAba] = useState("todas");
	const [receitas, setReceitas] = useState([]);
	const [despesas, setDespesas] = useState([]);
	const [carregando, setCarregando] = useState(true);

	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [deleteItem, setDeleteItem] = useState(null);

	const [showNewTransactionModal, setShowNewTransactionModal] = useState(false);

	const [mesFiltro, setMesFiltro] = useState("");

	const [showCopyModal, setShowCopyModal] = useState(false);
	const [mesOrigem, setMesOrigem] = useState("");
	const [mesDestino, setMesDestino] = useState("");

	const navigate = useNavigate();

	const { user } = useContext(AuthContext);

	useEffect(() => {
		async function carregarDados() {
			try {
				const receitaQuery = query(
					collection(db, "receitas"),
					where("userID", "==", user.uid),
				);

				const despesaQuery = query(
					collection(db, "despesas"),
					where("userID", "==", user.uid),
				);

				const receitaSnap = await getDocs(receitaQuery);
				const despesaSnap = await getDocs(despesaQuery);
				/* const receitaSnap = await getDocs(collection(db, "receitas"));
				const despesaSnap = await getDocs(collection(db, "despesas")); 

				const listaReceitas = receitaSnap.docs.map((d) => ({
					id: d.id,
					tipo: "receita",
					descricao: d.data().descricao,
					categoria: d.data().categoria,
					valor: d.data().valor,
					status: d.data().status,
					dataRecebimento: d.data().dataRecebimento,
					dataPrevisao: d.data().dataPrevisao,
					created: d.data().created,
				}));

				const listaDespesas = despesaSnap.docs.map((d) => ({
					id: d.id,
					tipo: "despesa",
					descricao: d.data().descricao,
					categoria: d.data().categoria,
					valor: d.data().valor,
					status: d.data().status,
					dataVencimento: d.data().dataVencimento,
					created: d.data().created,
				}));

				setReceitas(listaReceitas);
				setDespesas(listaDespesas);
			} catch (error) {
				console.error("Erro ao carregar transações:", error);
			} finally {
				setCarregando(false);
			}
		}

		carregarDados();
	}, [carregando, user?.uid]);

	function formatarDataBR(dataString) {
		if (!dataString) return "";
		const [ano, mes, dia] = dataString.split("-");
		return `${dia}/${mes}/${ano}`;
	}

	function formatarValorBRL(valor) {
		return Number(valor || 0).toLocaleString("pt-BR", {
			style: "currency",
			currency: "BRL",
		});
	}

	function ordenarPorData(lista) {
		return [...lista].sort((a, b) => {
			const dateA = a.created?.toDate();
			const dateB = b.created?.toDate();

			return dateB - dateA;
		});
	}

	const receitasFiltradas = receitas.filter((r) =>
		isInFilteredMonth(
			r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao,
			mesFiltro,
		),
	);

	const despesasFiltradas = despesas.filter((d) =>
		isInFilteredMonth(d.dataVencimento, mesFiltro),
	);

	const listaTodas = ordenarPorData([
		...receitasFiltradas,
		...despesasFiltradas,
	]);

	console.log(listaTodas);

	function getListaAtual() {
		if (aba === "receitas") return receitasFiltradas;
		if (aba === "despesas") return despesasFiltradas;
		return listaTodas;
	}

	async function handleDelete() {
		if (!deleteItem) return;

		const collectionName =
			deleteItem.tipo === "receita" ? "receitas" : "despesas";

		try {
			await deleteDoc(doc(db, collectionName, deleteItem.id));

			if (collectionName === "receitas") {
				setReceitas((prev) => prev.filter((r) => r.id !== deleteItem.id));
			} else {
				setDespesas((prev) => prev.filter((d) => d.id !== deleteItem.id));
			}

			setShowDeleteModal(false);
			setDeleteItem(null);
		} catch (error) {
			console.log("Erro ao deletar transação", error);
		}
	}

	function toggleModalDelete(item) {
		setDeleteItem(item);
		setShowDeleteModal(true);
	}

	function getMesAnoAtualPTBR() {
		const hoje = new Date();
		return hoje.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
	}

	function capitalizar(str) {
		return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
	}

	function getMesFormatado(mesFiltro) {
		if (!mesFiltro) return capitalizar(getMesAnoAtualPTBR());

		const [ano, mes] = mesFiltro.split("-");
		const data = new Date(ano, mes - 1);

		return capitalizar(
			data.toLocaleDateString("pt-BR", {
				month: "long",
				year: "numeric",
			}),
		);
	}

	async function copiarTransacoes(mesOrigem, mesDestino) {
		if (!user?.uid) return;

		const receitasRef = collection(db, "receitas");
		const despesasRef = collection(db, "despesas");

		const receitasSnap = await getDocs(
			query(receitasRef, where("userID", "==", user.uid)),
		);

		const despesasSnap = await getDocs(
			query(despesasRef, where("userID", "==", user.uid)),
		);

		function ajustarData(dataString) {
			if (!dataString) return;

			// eslint-disable-next-line no-unused-vars
			const [ano, mes, dia] = dataString.split("-");
			const [novoAno, novoMes] = mesDestino.split("-");

			return `${novoAno}-${novoMes}-${dia}`;
		}

		const receitasFiltradas = receitasSnap.docs
			.map((doc) => doc.data())
			.filter((r) => {
				const dataBase =
					r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao;

				return dataBase?.slice(0, 7) === mesOrigem;
			});

		const despesasFiltradas = despesasSnap.docs
			.map((doc) => doc.data())
			.filter((d) => d.dataVencimento?.slice(0, 7) === mesOrigem);

		const novasReceitas = receitasFiltradas.map((r) => ({
			created: new Date(),
			descricao: r.descricao,
			categoria: r.categoria,
			categoriaID: r.categoriaID,
			valor: r.valor,
			tipo: "Receita",
			status: "À Receber",
			dataPrevisao: ajustarData(r.dataPrevisao || r.dataRecebimento),
			dataRecebimento: "",
			userID: user.uid,
		}));

		const novasDespesas = despesasFiltradas.map((d) => ({
			created: new Date(),
			descricao: d.descricao,
			categoria: d.categoria,
			categoriaID: d.categoriaID,
			valor: d.valor,
			tipo: "Despesa",
			status: "Em aberto",
			dataVencimento: ajustarData(d.dataVencimento),
			userID: user.uid,
		}));

		const promises = [
			...novasReceitas.map((r) => addDoc(receitasRef, r)),
			...novasDespesas.map((d) => addDoc(despesasRef, d)),
		];

		await Promise.all(promises);
	}

	function getStatusInfo(item) {
		const hoje = new Date();
		hoje.setHours(0, 0, 0, 0);

		if (item.tipo === "receita") {
			if (item.status === "Recebido") {
				return { label: "Recebido", color: "green" };
			}
			return { label: "À Receber", color: "yellow" };
		}

		if (item.tipo === "despesa") {
			if (item.status === "Paga") {
				return { label: "Paga", color: "green" };
			}
			const vencimento = item.dataVencimento
				? new Date(item.dataVencimento)
				: null;

			if (vencimento && vencimento < hoje) {
				return { label: "Atrasada", color: "red" };
			}

			return { label: "Em Aberto", color: "yellow" };
		}

		return { label: "", color: "white" };
	}

	async function handleMoverParaGastosAvulsos(item) {
	if (!user) return;

	const confirmar = window.confirm(
		`Mover "${item.descricao}" para Gastos Avulsos?`
	);
	if (!confirmar) return;

	try {
		// 1. Busca as categorias de gastos avulsos do usuário para tentar classificar automaticamente
		const qCatsAvulsas = query(
			collection(db, "categorias_gastos_avulsos"),
			where("userID", "==", user.uid)
		);
		const snapCats = await getDocs(qCatsAvulsas);
		const listaCats = snapCats.docs.map((d) => d.data().nomeCategoria);

		// Verifica se a categoria atual já existe nas avulsas; senão, usa "Outros" ou a primeira disponível
		const categoriaDestino = listaCats.includes(item.categoria)
			? item.categoria
			: listaCats.includes("Outros")
			? "Outros"
			: listaCats[0] || "Outros";

		const batch = writeBatch(db);

		// 2. Cria o registro na coleção 'gastos_avulsos' mantendo o mesmo ID e pluggyTransactionId
		const { id, ...dadosOriginais } = item;
		const avulsoRef = doc(db, "gastos_avulsos", item.id);

		batch.set(avulsoRef, {
			...dadosOriginais,
			userID: user.uid,
			tipo: "Gasto Avulso",
			categoria: categoriaDestino,
			status: "Paga",
			dataPagamento: item.dataPagamento || item.dataVencimento || new Date().toISOString().slice(0, 10),
			dataVencimento: item.dataVencimento || item.dataPagamento || new Date().toISOString().slice(0, 10),
		});

		// 3. Remove da coleção 'despesas'
		const despesaRef = doc(db, "despesas", item.id);
		batch.delete(despesaRef);

		await batch.commit();

		// 4. Remove da lista local na tela imediatamente
		setDespesas((prev) => prev.filter((d) => d.id !== item.id));
	} catch (error) {
		console.error("Erro ao mover despesa para gastos avulsos:", error);
		alert("Não foi possível mover o registro para Gastos Avulsos.");
	}
}

	if (carregando) {
		return (
			<div className="transacoes-page">
				<div className="content">
					<h2>Carregando transações...</h2>
				</div>
			</div>
		);
	}

	return (
		<div className="transacoes-page">
			<div className="content">
				<div className="transacoes-header">
					<div className="transacoes-header-left">
						<Title name="Transações" />
					</div>
					<div className="btns">
						<button className="btn-copy" onClick={() => setShowCopyModal(true)}>
							<span className="btn-plus">
								<CopyIcon size={32} />
							</span>
							Copiar de outro mês
						</button>

						<button
							type="button"
							onClick={() => setShowNewTransactionModal(true)}
							className="btn-nova-transacao"
						>
							<span className="btn-plus">+</span>
							Nova Transação
						</button>
					</div>
				</div>

				<div className="dashboard-top">
					<MonthFilter value={mesFiltro} onChange={setMesFiltro} />
				</div>

				<div className="abas-transacoes">
					<button
						className={aba === "todas" ? "aba ativa" : "aba"}
						onClick={() => setAba("todas")}
					>
						Todas <span className="aba-count">({listaTodas.length})</span>
					</button>
					<button
						className={aba === "receitas" ? "aba ativa" : "aba"}
						onClick={() => setAba("receitas")}
					>
						Receitas{" "}
						<span className="aba-count">({receitasFiltradas.length})</span>
					</button>
					<button
						className={aba === "despesas" ? "aba ativa" : "aba"}
						onClick={() => setAba("despesas")}
					>
						Despesas{" "}
						<span className="aba-count">({despesasFiltradas.length})</span>
					</button>
				</div>

				<h2 className="mes-titulo">{getMesFormatado(mesFiltro)}</h2>

				{listaTodas.length === 0 ? (
					<p className="lasttx-empty">Sem transações por enquanto</p>
				) : (
					<div className="lista-transacoes">
						{getListaAtual().map((item) => {
							const statusInfo = getStatusInfo(item);

							return (
								<div className="transacao-card" key={item.id}>
									<div className="transacao-icon">
										{item.tipo === "receita" ? (
											<FaArrowUp className="icon-receita" />
										) : (
											<FaArrowDown className="icon-despesa" />
										)}
									</div>

									<div className="transacao-body">
										<div className="transacao-top">
											<div className="transacao-title-row">
												<p className="transacao-title">{item.descricao}</p>
												<span
													className={`badge ${
														item.tipo === "receita"
															? "badge-receita"
															: "badge-despesa"
													}`}
												>
													{item.categoria}
												</span>

												<span className={`status-badge ${statusInfo.color}`}>
													{statusInfo.label}
												</span>
											</div>

											<div className="transacao-actions">
												<button
													type="button"
													className="icon-btn"
													onClick={() => toggleModalDelete(item)}
													aria-label="Excluir"
													title="Excluir"
												>
													<FaRegTrashAlt />
												</button>

												<Link
													className="icon-btn"
													to={
														item.tipo === "receita"
															? `/newReceita/${item.id}`
															: `/newDespesa/${item.id}`
													}
													aria-label="Editar"
													title="Editar"
												>
													<FaRegEdit />
												</Link>

												<button
													type="button"
													className="btn-mover-avulso"
													onClick={() => handleMoverParaGastosAvulsos(item)}
													title="Mover para Gastos Avulsos"
												>
													<ArrowBendUpRightIcon size={16} />
												</button>
											</div>
										</div>

										<div className="transacao-meta">
											<small>
												{formatarDataBR(
													item.tipo === "receita"
														? item.dataRecebimento || item.dataPrevisao
														: item.dataVencimento,
												)}
											</small>
										</div>

										<div className="transacao-value">
											<strong
												className={
													item.tipo === "receita"
														? "valor-receita"
														: "valor-despesa"
												}
											>
												{item.tipo === "receita" ? "+ " : "- "}
												{formatarValorBRL(item.valor)}
											</strong>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>

			{showDeleteModal && (
				<div className="modal">
					<div className="modal-content">
						<h3>Confirmar exclusão</h3>
						<p>
							Tem certeza que deseja excluir esta <b>{deleteItem?.tipo}</b>?
						</p>
						<div className="modal-actions">
							<button
								onClick={handleDelete}
								className="btn-danger"
								type="button"
							>
								Sim, excluir
							</button>
							<button
								onClick={() => setShowDeleteModal(false)}
								className="btn-ghost"
								type="button"
							>
								Cancelar
							</button>
						</div>
					</div>
				</div>
			)}

			{showNewTransactionModal && (
				<div className="modal">
					<div className="modal-content">
						<h3>Nova transação</h3>
						<p>Escolha o tipo abaixo:</p>
						<div className="modal-actions">
							<button
								onClick={() => navigate("/newReceita")}
								className="btn-primary"
								type="button"
							>
								Receita
							</button>

							<button
								onClick={() => navigate("/newDespesa")}
								className="btn-danger"
								type="button"
							>
								Despesa
							</button>

							<button
								onClick={() => setShowNewTransactionModal(false)}
								className="btn-ghost"
								type="button"
							>
								Cancelar
							</button>
						</div>
					</div>
				</div>
			)}

			{showCopyModal && (
				<div className="modal">
					<div className="modal-content">
						<h3>Copiar Transações</h3>

						<label>Mês Origem</label>
						<input
							type="month"
							value={mesOrigem}
							onChange={(e) => setMesOrigem(e.target.value)}
						/>

						<label>Mês Destino</label>
						<input
							type="month"
							value={mesDestino}
							onChange={(e) => setMesDestino(e.target.value)}
						/>

						<div className="modal-actions">
							<button
								className="btn-primary"
								onClick={async () => {
									await copiarTransacoes(mesOrigem, mesDestino);
									setShowCopyModal(false);
									window.location.reload();
								}}
							>
								Copiar
							</button>

							<button
								className="btn-ghost"
								onClick={() => setShowCopyModal(false)}
							>
								Cancelar
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
 */

import { useEffect, useState, useContext, useMemo } from "react";
import {
	addDoc,
	collection,
	deleteDoc,
	doc,
	getDocs,
	query,
	where,
	writeBatch,
} from "firebase/firestore";
import { Link, useNavigate } from "react-router-dom";
import { AuthContext } from "../../contexts/auth";
import { db } from "../../services/firebaseConection";
import { renderIconeCategoria } from "../Categoria";
import {
	CopyIcon,
	ArrowBendUpRightIcon,
	PlusIcon,
	MagnifyingGlassIcon,
	CalendarBlankIcon,
	FunnelIcon,
	TrashIcon,
	PencilSimpleIcon,
	ArrowUpIcon,
	ArrowDownIcon,
	XIcon,
} from "@phosphor-icons/react";

import "./index.css";

function isInFilteredMonth(dataString, mesFiltro) {
	if (!mesFiltro) return true;
	return dataString?.slice(0, 7) === mesFiltro;
}

function getMesAtualISO() {
	const hoje = new Date();
	const ano = hoje.getFullYear();
	const mes = String(hoje.getMonth() + 1).padStart(2, "0");
	return `${ano}-${mes}`;
}

export default function Transacoes() {
	const [tipoFiltro, setTipoFiltro] = useState("todas"); // "todas" | "receitas" | "despesas"
	const [statusFiltro, setStatusFiltro] = useState("Todos");
	const [categoriaFiltro, setCategoriaFiltro] = useState("Todas");
	const [busca, setBusca] = useState("");
	const [mesFiltro, setMesFiltro] = useState(getMesAtualISO());

	const [receitas, setReceitas] = useState([]);
	const [despesas, setDespesas] = useState([]);
	const [categorias, setCategorias] = useState([]);
	const [carregando, setCarregando] = useState(true);

	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [deleteItem, setDeleteItem] = useState(null);

	const [showNewTransactionModal, setShowNewTransactionModal] = useState(false);

	const [showCopyModal, setShowCopyModal] = useState(false);
	const [mesOrigem, setMesOrigem] = useState("");
	const [mesDestino, setMesDestino] = useState("");
	const [copiando, setCopiando] = useState(false);

	const navigate = useNavigate();
	const { user } = useContext(AuthContext);

	async function carregarDados() {
		if (!user?.uid) return;
		setCarregando(true);
		try {
			const receitaQuery = query(
				collection(db, "receitas"),
				where("userID", "==", user.uid),
			);
			const despesaQuery = query(
				collection(db, "despesas"),
				where("userID", "==", user.uid),
			);

			const [receitaSnap, despesaSnap, categoriasSnap] = await Promise.all([
				getDocs(receitaQuery),
				getDocs(despesaQuery),
				getDocs(collection(db, "categorias")),
			]);

			const listaReceitas = receitaSnap.docs.map((d) => ({
				id: d.id,
				...d.data(),
				tipo: "receita",
			}));

			const listaDespesas = despesaSnap.docs.map((d) => ({
				id: d.id,
				...d.data(),
				tipo: "despesa",
			}));

			const listaCategorias = categoriasSnap.docs
				.map((d) => ({ id: d.id, ...d.data() }))
				.filter((item) => !item.userID || item.userID === user.uid);

			setReceitas(listaReceitas);
			setDespesas(listaDespesas);
			setCategorias(listaCategorias);
		} catch (error) {
			console.error("Erro ao carregar transações:", error);
		} finally {
			setCarregando(false);
		}
	}

	useEffect(() => {
		carregarDados();
	}, [user?.uid]);

	// Mapa de categoria -> { cor, icone } para renderização visual
	const mapaCategorias = useMemo(() => {
		const mapa = {};
		for (const cat of categorias) {
			mapa[cat.nomeCategoria] = {
				cor: cat.cor || "#7c4dff",
				icone: cat.icone || "tag",
			};
		}
		return mapa;
	}, [categorias]);

	// Lista de nomes de categorias únicas para o dropdown de filtro
	const opcoesCategorias = useMemo(() => {
		const nomes = new Set(categorias.map((c) => c.nomeCategoria));
		receitas.forEach((r) => r.categoria && nomes.add(r.categoria));
		despesas.forEach((d) => d.categoria && nomes.add(d.categoria));
		return Array.from(nomes).sort((a, b) => a.localeCompare(b));
	}, [categorias, receitas, despesas]);

	function formatarDataBR(dataString) {
		if (!dataString) return "--/--/----";
		const partes = dataString.slice(0, 10).split("-");
		if (partes.length !== 3) return dataString;
		return `${partes[2]}/${partes[1]}/${partes[0]}`;
	}

	function formatarValorBRL(valor) {
		return Number(valor || 0).toLocaleString("pt-BR", {
			style: "currency",
			currency: "BRL",
		});
	}

	function ordenarPorData(lista) {
		return [...lista].sort((a, b) => {
			const dataA =
				a.tipo === "receita"
					? a.dataRecebimento || a.dataPrevisao || ""
					: a.dataVencimento || "";
			const dataB =
				b.tipo === "receita"
					? b.dataRecebimento || b.dataPrevisao || ""
					: b.dataVencimento || "";

			return dataB.localeCompare(dataA);
		});
	}

	// Filtragem unificada (Mês, Tipo, Categoria e Busca)
	const transacoesFiltradas = useMemo(() => {
		const receitasDoMes = receitas.filter((r) =>
			isInFilteredMonth(
				r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao,
				mesFiltro,
			),
		);

		const despesasDoMes = despesas.filter((d) =>
			isInFilteredMonth(d.dataVencimento, mesFiltro),
		);

		let base = [];
		if (tipoFiltro === "receitas") base = receitasDoMes;
		else if (tipoFiltro === "despesas") base = despesasDoMes;
		else base = [...receitasDoMes, ...despesasDoMes];

		if (statusFiltro !== "Todos") {
		base = base.filter((item) => getStatusInfo(item).label === statusFiltro);
		}

		if (categoriaFiltro !== "Todas") {
			base = base.filter((item) => item.categoria === categoriaFiltro);
		}

		if (busca.trim()) {
			const termo = busca.toLowerCase();
			base = base.filter(
				(item) =>
					(item.descricao || "").toLowerCase().includes(termo) ||
					(item.categoria || "").toLowerCase().includes(termo),
			);
		}

		return ordenarPorData(base);
	}, [receitas, despesas, mesFiltro, tipoFiltro, statusFiltro, categoriaFiltro, busca]);

	// Totais rápidos do período filtrado
	const resumoPeriodo = useMemo(() => {
		const totalReceitas = receitas
			.filter((r) =>
				isInFilteredMonth(
					r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao,
					mesFiltro,
				),
			)
			.reduce((acc, r) => acc + Number(r.valor || 0), 0);

		const totalDespesas = despesas
			.filter((d) => isInFilteredMonth(d.dataVencimento, mesFiltro))
			.reduce((acc, d) => acc + Number(d.valor || 0), 0);

		return {
			receitas: totalReceitas,
			despesas: totalDespesas,
			saldo: totalReceitas - totalDespesas,
		};
	}, [receitas, despesas, mesFiltro]);

	// Totais dinâmicos abaixo da linha divisória conforme Tipo + Categoria
	const resumoFiltroDetalhado = useMemo(() => {
		if (tipoFiltro === "todas") return null;

		const isDespesa = tipoFiltro === "despesas";
		const listaBase = isDespesa
			? despesas.filter((d) => isInFilteredMonth(d.dataVencimento, mesFiltro))
			: receitas.filter((r) =>
					isInFilteredMonth(
						r.status === "Recebido" || r.status === "Recebida"
							? r.dataRecebimento
							: r.dataPrevisao,
						mesFiltro,
					),
			  );

		// Cenário 1: Categoria específica selecionada -> 1 card com o total da categoria
		if (categoriaFiltro !== "Todas") {
			const totalCategoria = listaBase
				.filter((item) => item.categoria === categoriaFiltro)
				.reduce((acc, item) => acc + Number(item.valor || 0), 0);

			return {
				modo: "categoria",
				label: `TOTAL EM ${categoriaFiltro.toUpperCase()}`,
				valor: totalCategoria,
				classe: isDespesa ? "despesa" : "receita",
			};
		}

		// Cenário 2: Todas as categorias -> 2 cards (Pagas vs A Pagar / Recebidas vs À Receber)
		if (isDespesa) {
			let pagas = 0;
			let aPagar = 0;

			listaBase.forEach((item) => {
				const statusNorm = (getStatusInfo(item).label || "").toLowerCase().trim();
				const valor = Number(item.valor || 0);
				if (statusNorm === "paga" || statusNorm === "pagas") {
					pagas += valor;
				} else {
					aPagar += valor;
				}
			});

			return {
				modo: "status",
				card1: { label: "DESPESAS PAGAS", valor: pagas, classe: "receita" },
				card2: { label: "DESPESAS A PAGAR", valor: aPagar, classe: "alerta" },
			};
		} else {
			let recebidas = 0;
			let aReceber = 0;

			listaBase.forEach((item) => {
				const statusNorm = (getStatusInfo(item).label || "").toLowerCase().trim();
				const valor = Number(item.valor || 0);
				if (statusNorm === "recebido" || statusNorm === "recebida" || statusNorm === "recebidas") {
					recebidas += valor;
				} else {
					aReceber += valor;
				}
			});

			return {
				modo: "status",
				card1: { label: "RECEITAS RECEBIDAS", valor: recebidas, classe: "receita" },
				card2: { label: "RECEITAS À RECEBER", valor: aReceber, classe: "alerta" },
			};
		}

		// Cenário 2: Todas as categorias -> 2 cards (Pagas vs A Pagar / Recebidas vs À Receber)
		/* if (isDespesa) {
			let pagas = 0;
			let aPagar = 0;

			listaBase.forEach((item) => {
				const statusLabel = getStatusInfo(item).label;
				const valor = Number(item.valor || 0);
				if (statusLabel === "Pagas") pagas += valor;
				else aPagar += valor; // Soma "Em Aberto" + "Atrasada"
			});

			return {
				modo: "status",
				card1: { label: "DESPESAS PAGAS", valor: pagas, classe: "receita" },
				card2: { label: "DESPESAS A PAGAR", valor: aPagar, classe: "alerta" },
			};
		} else {
			let recebidas = 0;
			let aReceber = 0;

			listaBase.forEach((item) => {
				const statusLabel = getStatusInfo(item).label;
				const valor = Number(item.valor || 0);
				if (statusLabel === "Recebida") recebidas += valor;
				else aReceber += valor;
			});

			return {
				modo: "status",
				card1: { label: "RECEITAS RECEBIDAS", valor: recebidas, classe: "receita" },
				card2: { label: "RECEITAS À RECEBER", valor: aReceber, classe: "alerta" },
			};
		} */
	}, [tipoFiltro, categoriaFiltro, despesas, receitas, mesFiltro]);

	async function handleDelete() {
		if (!deleteItem) return;

		const collectionName =
			deleteItem.tipo === "receita" ? "receitas" : "despesas";

		try {
			await deleteDoc(doc(db, collectionName, deleteItem.id));

			if (collectionName === "receitas") {
				setReceitas((prev) => prev.filter((r) => r.id !== deleteItem.id));
			} else {
				setDespesas((prev) => prev.filter((d) => d.id !== deleteItem.id));
			}

			setShowDeleteModal(false);
			setDeleteItem(null);
		} catch (error) {
			console.error("Erro ao deletar transação:", error);
		}
	}

	function toggleModalDelete(item) {
		setDeleteItem(item);
		setShowDeleteModal(true);
	}

	async function copiarTransacoes(origem, destino) {
		if (!user?.uid || !origem || !destino) return;
		setCopiando(true);

		try {
			const receitasRef = collection(db, "receitas");
			const despesasRef = collection(db, "despesas");

			const [receitasSnap, despesasSnap] = await Promise.all([
				getDocs(query(receitasRef, where("userID", "==", user.uid))),
				getDocs(query(despesasRef, where("userID", "==", user.uid))),
			]);

			function ajustarData(dataString) {
				if (!dataString) return "";
				const [, , dia] = dataString.split("-");
				const [novoAno, novoMes] = destino.split("-");
				return `${novoAno}-${novoMes}-${dia}`;
			}

			const receitasOrigem = receitasSnap.docs
				.map((doc) => doc.data())
				.filter((r) => {
					const dataBase =
						r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao;
					return dataBase?.slice(0, 7) === origem;
				});

			const despesasOrigem = despesasSnap.docs
				.map((doc) => doc.data())
				.filter((d) => d.dataVencimento?.slice(0, 7) === origem);

			const novasReceitas = receitasOrigem.map((r) => ({
				created: new Date(),
				descricao: r.descricao,
				categoria: r.categoria,
				categoriaID: r.categoriaID || "",
				valor: r.valor,
				tipo: "Receita",
				status: "À Receber",
				dataPrevisao: ajustarData(r.dataPrevisao || r.dataRecebimento),
				dataRecebimento: "",
				userID: user.uid,
			}));

			const novasDespesas = despesasOrigem.map((d) => ({
				created: new Date(),
				descricao: d.descricao,
				categoria: d.categoria,
				categoriaID: d.categoriaID || "",
				valor: d.valor,
				tipo: "Despesa",
				status: "Em Aberto",
				dataVencimento: ajustarData(d.dataVencimento),
				userID: user.uid,
			}));

			await Promise.all([
				...novasReceitas.map((r) => addDoc(receitasRef, r)),
				...novasDespesas.map((d) => addDoc(despesasRef, d)),
			]);

			setShowCopyModal(false);
			setMesFiltro(destino);
			await carregarDados();
		} catch (error) {
			console.error("Erro ao copiar transações:", error);
			alert("Não foi possível copiar as transações.");
		} finally {
			setCopiando(false);
		}
	}

	function getStatusInfo(item) {
		const hoje = new Date();
		hoje.setHours(0, 0, 0, 0);

		const tipoNorm = (item.tipo || "").toLowerCase().trim();
		const statusNorm = (item.status || "").toLowerCase().trim();

		if (tipoNorm === "receita") {
			if (statusNorm === "recebido") {
				return { label: "Recebido", color: "green" };
			}
			return { label: "À Receber", color: "yellow" };
		}

		if (tipoNorm === "despesa") {
			if (statusNorm === "paga") {
				return { label: "Paga", color: "green" };
			}
			const vencimento = item.dataVencimento
				? new Date(`${item.dataVencimento.slice(0,10)}T00:00:00`)
				: null;

			if (vencimento && vencimento < hoje) {
				return { label: "Atrasada", color: "red" };
			}

			return { label: "Em Aberto", color: "yellow" };
		}

		return { label: "", color: "white" };
	}

	async function handleMoverParaGastosAvulsos(item) {
		if (!user) return;

		const confirmar = window.confirm(
			`Mover "${item.descricao}" para Gastos Avulsos?`,
		);
		if (!confirmar) return;

		try {
			const qCatsAvulsas = query(
				collection(db, "categorias_gastos_avulsos"),
				where("userID", "==", user.uid),
			);
			const snapCats = await getDocs(qCatsAvulsas);
			const listaCats = snapCats.docs.map((d) => d.data().nomeCategoria);

			const categoriaDestino = listaCats.includes(item.categoria)
				? item.categoria
				: listaCats.includes("Outros")
				? "Outros"
				: listaCats[0] || "Outros";

			const batch = writeBatch(db);

			const { id, ...dadosOriginais } = item;
			const avulsoRef = doc(db, "gastos_avulsos", item.id);

			batch.set(avulsoRef, {
				...dadosOriginais,
				userID: user.uid,
				tipo: "Gasto Avulso",
				categoria: categoriaDestino,
				status: "Paga",
				dataPagamento:
					item.dataPagamento ||
					item.dataVencimento ||
					new Date().toISOString().slice(0, 10),
				dataVencimento:
					item.dataVencimento ||
					item.dataPagamento ||
					new Date().toISOString().slice(0, 10),
			});

			const despesaRef = doc(db, "despesas", item.id);
			batch.delete(despesaRef);

			await batch.commit();
			setDespesas((prev) => prev.filter((d) => d.id !== item.id));
		} catch (error) {
			console.error("Erro ao mover despesa para gastos avulsos:", error);
			alert("Não foi possível mover o registro para Gastos Avulsos.");
		}
	}

	return (
		<div className="transacoes-page-container">
			{/* Cabeçalho */}
			<header className="transacoes-page-header">
				<div>
					<h1>Transações</h1>
					<p>Gerencie suas receitas e despesas previstas ou realizadas</p>
				</div>

				<div className="transacoes-header-actions">
					<button
						type="button"
						className="btn-transacao-secundario"
						onClick={() => setShowCopyModal(true)}
					>
						<CopyIcon size={18} weight="bold" />
						<span>Copiar de outro mês</span>
					</button>

					<button
						type="button"
						className="btn-transacao-primario"
						onClick={() => setShowNewTransactionModal(true)}
					>
						<PlusIcon size={18} weight="bold" />
						<span>Nova Transação</span>
					</button>
				</div>
			</header>

			{/* Resumo do Período */}
			<div className="transacoes-resumo-grid">
				<div className="transacao-resumo-card">
					<span className="transacao-resumo-label">RECEITAS NO PERÍODO</span>
					<strong className="transacao-resumo-valor receita">
						{formatarValorBRL(resumoPeriodo.receitas)}
					</strong>
				</div>

				<div className="transacao-resumo-card">
					<span className="transacao-resumo-label">DESPESAS NO PERÍODO</span>
					<strong className="transacao-resumo-valor despesa">
						{formatarValorBRL(resumoPeriodo.despesas)}
					</strong>
				</div>

				<div className="transacao-resumo-card">
					<span className="transacao-resumo-label">BALANÇO DO MÊS</span>
					<strong
						className={`transacao-resumo-valor ${
							resumoPeriodo.saldo >= 0 ? "receita" : "despesa"
						}`}
					>
						{formatarValorBRL(resumoPeriodo.saldo)}
					</strong>
				</div>
			</div>

			{/* Linha divisória + Cards dinâmicos (só aparecem quando não for "Todas") */}
			{resumoFiltroDetalhado && (
				<>
					<hr className="transacoes-resumo-divider" />

					{resumoFiltroDetalhado.modo === "categoria" ? (
						<div className="transacoes-resumo-dinamico unico">
							<div className="transacao-resumo-card">
								<span className="transacao-resumo-label">
									{resumoFiltroDetalhado.label}
								</span>
								<strong
									className={`transacao-resumo-valor ${resumoFiltroDetalhado.classe}`}
								>
									{formatarValorBRL(resumoFiltroDetalhado.valor)}
								</strong>
							</div>
						</div>
					) : (
						<div className="transacoes-resumo-dinamico duplo">
							<div className="transacao-resumo-card">
								<span className="transacao-resumo-label">
									{resumoFiltroDetalhado.card1.label}
								</span>
								<strong
									className={`transacao-resumo-valor ${resumoFiltroDetalhado.card1.classe}`}
								>
									{formatarValorBRL(resumoFiltroDetalhado.card1.valor)}
								</strong>
							</div>

							<div className="transacao-resumo-card">
								<span className="transacao-resumo-label">
									{resumoFiltroDetalhado.card2.label}
								</span>
								<strong
									className={`transacao-resumo-valor ${resumoFiltroDetalhado.card2.classe}`}
								>
									{formatarValorBRL(resumoFiltroDetalhado.card2.valor)}
								</strong>
							</div>
						</div>
					)}
				</>
			)}

			{/* Card Principal: Barra de Filtros + Lista */}
			<section className="transacoes-lista-card">
				<div className="transacoes-filtros-bar">
					{/* Busca por palavras */}
					<div className="transacao-filtro-input-box busca">
						<MagnifyingGlassIcon size={17} color="#7c7c8a" />
						<input
							type="text"
							placeholder="Buscar por descrição ou categoria..."
							value={busca}
							onChange={(e) => setBusca(e.target.value)}
						/>
					</div>

					<div className="transacoes-filtros-direita">
						{/* Filtro por Tipo (Dropdown: Todas, Receitas, Despesas) */}
						<div className="transacao-filtro-input-box">
							<FunnelIcon size={17} color="#7c7c8a" />
							<select
								value={tipoFiltro}
								onChange={(e) => {
									setTipoFiltro(e.target.value);
									setStatusFiltro("Todos");
								}}
								aria-label="Filtrar por tipo"
							>
								<option value="todas">Todas as transações</option>
								<option value="receitas">Apenas Receitas</option>
								<option value="despesas">Apenas Despesas</option>
							</select>
						</div>

						{/* Filtro por Status (dinâmico conforme o tipo selecionado) */}
						<div className="transacao-filtro-input-box">
							<select
								value={statusFiltro}
								onChange={(e) => setStatusFiltro(e.target.value)}
								aria-label="Filtrar por status"
							>
								<option value="Todos">Todos os status</option>

								{tipoFiltro !== "receitas" && (
									<optgroup label="Despesas">
									<option value="Paga">Paga</option>
									<option value="Em Aberto">Em Aberto</option>
									<option value="Atrasada">Atrasada</option>
								</optgroup>
							)}

								{tipoFiltro !== "despesas" && (
									<optgroup label="Receitas">
										<option value="Recebido">Recebida</option>
										<option value="À Receber">À Receber</option>
									</optgroup>
								)}
							</select>
						</div>

						{/* Filtro por Categoria */}
						<div className="transacao-filtro-input-box">
							<select
								value={categoriaFiltro}
								onChange={(e) => setCategoriaFiltro(e.target.value)}
								aria-label="Filtrar por categoria"
							>
								<option value="Todas">Todas as categorias</option>
								{opcoesCategorias.map((cat) => (
									<option key={cat} value={cat}>
										{cat}
									</option>
								))}
							</select>
						</div>

						{/* Filtro por Mês */}
						<div className="transacao-filtro-input-box">
							<CalendarBlankIcon size={17} color="#7c7c8a" />
							<input
								type="month"
								value={mesFiltro}
								onChange={(e) => setMesFiltro(e.target.value)}
								aria-label="Filtrar por mês"
							/>
						</div>
					</div>
				</div>

				{/* Lista de Transações */}
				<div className="transacoes-registros-lista">
					{carregando ? (
						<div className="transacoes-vazio">Carregando transações...</div>
					) : transacoesFiltradas.length === 0 ? (
						<div className="transacoes-vazio">
							Nenhuma transação encontrada para os filtros selecionados.
						</div>
					) : (
						transacoesFiltradas.map((item) => {
							const statusInfo = getStatusInfo(item);
							const ehReceita = (item.tipo || "").toLowerCase() === "receita";
							const infoCat = mapaCategorias[item.categoria];
							const corBadge =
								infoCat?.cor || (ehReceita ? "#22c55e" : "#f43f5e");

							const dataExibicao = formatarDataBR(
								ehReceita
									? item.dataRecebimento || item.dataPrevisao
									: item.dataVencimento,
							);

							return (
								<div key={`${item.tipo}-${item.id}`} className="transacao-registro-row">
									{/* Esquerda: Ícone da Categoria + Descrição + Badges */}
									<div className="transacao-registro-esquerda">
										<div
											className="transacao-registro-icone"
											style={{
												backgroundColor: `${corBadge}20`,
												border: `1px solid ${corBadge}45`,
											}}
										>
											{infoCat ? (
												renderIconeCategoria(infoCat.icone, 18, corBadge)
											) : ehReceita ? (
												<ArrowUpIcon size={18} color="#22c55e" weight="bold" />
											) : (
												<ArrowDownIcon size={18} color="#f43f5e" weight="bold" />
											)}
										</div>

										<div className="transacao-registro-textos">
											<div className="transacao-registro-titulo-row">
												<span className="transacao-registro-desc">
													{item.descricao}
												</span>
												<span className={`transacao-status-pill ${statusInfo.color}`}>
													{statusInfo.label}
												</span>
											</div>

											<div className="transacao-registro-meta">
												<span>{dataExibicao}</span>
												{item.categoria && (
													<>
														<span>·</span>
														<span
															className="transacao-categoria-tag"
															style={{ color: corBadge }}
														>
															{item.categoria}
														</span>
													</>
												)}
											</div>
										</div>
									</div>

									{/* Direita: Valor + Ações */}
									<div className="transacao-registro-direita">
										<span
											className={`transacao-registro-valor ${
												ehReceita ? "receita" : "despesa"
											}`}
										>
											{ehReceita ? "+ " : "- "}
											{formatarValorBRL(item.valor)}
										</span>

										<div className="transacao-registro-acoes">
											<Link
												className="btn-acao-transacao"
												to={
													ehReceita
														? `/newReceita/${item.id}`
														: `/newDespesa/${item.id}`
												}
												title="Editar"
											>
												<PencilSimpleIcon size={16} />
											</Link>

											{!ehReceita && (
												<button
													type="button"
													className="btn-acao-transacao mover"
													onClick={() => handleMoverParaGastosAvulsos(item)}
													title="Mover para Gastos Avulsos"
												>
													<ArrowBendUpRightIcon size={16} />
												</button>
											)}

											<button
												type="button"
												className="btn-acao-transacao excluir"
												onClick={() => toggleModalDelete(item)}
												title="Excluir"
											>
												<TrashIcon size={16} />
											</button>
										</div>
									</div>
								</div>
							);
						})
					)}
				</div>
			</section>

			{/* Modal Confirmar Exclusão */}
			{showDeleteModal && (
				<div className="transacao-modal-overlay">
					<div className="transacao-modal-box">
						<div className="transacao-modal-header">
							<h3>Confirmar exclusão</h3>
							<button
								type="button"
								className="btn-fechar-modal"
								onClick={() => setShowDeleteModal(false)}
							>
								<XIcon size={18} />
							</button>
						</div>
						<p>
							Tem certeza que deseja excluir esta <strong>{deleteItem?.tipo}</strong> (
							{deleteItem?.descricao})?
						</p>
						<div className="transacao-modal-actions">
							<button
								onClick={() => setShowDeleteModal(false)}
								className="btn-modal-ghost"
								type="button"
							>
								Cancelar
							</button>
							<button
								onClick={handleDelete}
								className="btn-modal-danger"
								type="button"
							>
								Sim, excluir
							</button>
						</div>
					</div>
				</div>
			)}

			{/* Modal Nova Transação */}
			{showNewTransactionModal && (
				<div className="transacao-modal-overlay">
					<div className="transacao-modal-box">
						<div className="transacao-modal-header">
							<h3>Nova transação</h3>
							<button
								type="button"
								className="btn-fechar-modal"
								onClick={() => setShowNewTransactionModal(false)}
							>
								<XIcon size={18} />
							</button>
						</div>
						<p>Selecione o tipo de lançamento que deseja cadastrar:</p>
						<div className="transacao-modal-actions">
							<button
								onClick={() => navigate("/newReceita")}
								className="btn-modal-receita"
								type="button"
							>
								+ Nova Receita
							</button>

							<button
								onClick={() => navigate("/newDespesa")}
								className="btn-modal-danger"
								type="button"
							>
								- Nova Despesa
							</button>
						</div>
					</div>
				</div>
			)}

			{/* Modal Copiar de Outro Mês */}
			{showCopyModal && (
				<div className="transacao-modal-overlay">
					<div className="transacao-modal-box">
						<div className="transacao-modal-header">
							<h3>Copiar Transações</h3>
							<button
								type="button"
								className="btn-fechar-modal"
								onClick={() => setShowCopyModal(false)}
							>
								<XIcon size={18} />
							</button>
						</div>
						<p>
							Duplica as receitas e despesas de um mês base para outro mês com status
							em aberto.
						</p>

						<div className="transacao-modal-fields">
							<div className="transacao-modal-field">
								<label>MÊS ORIGEM</label>
								<input
									type="month"
									value={mesOrigem}
									onChange={(e) => setMesOrigem(e.target.value)}
								/>
							</div>

							<div className="transacao-modal-field">
								<label>MÊS DESTINO</label>
								<input
									type="month"
									value={mesDestino}
									onChange={(e) => setMesDestino(e.target.value)}
								/>
							</div>
						</div>

						<div className="transacao-modal-actions">
							<button
								type="button"
								className="btn-modal-ghost"
								onClick={() => setShowCopyModal(false)}
							>
								Cancelar
							</button>

							<button
								type="button"
								className="btn-modal-primario"
								disabled={copiando || !mesOrigem || !mesDestino}
								onClick={() => copiarTransacoes(mesOrigem, mesDestino)}
							>
								{copiando ? "Copiando..." : "Copiar Transações"}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}