import { useEffect, useState, useMemo } from "react";
import {
	collection,
	addDoc,
	getDocs,
	updateDoc,
	deleteDoc,
	doc,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { db, auth } from "../../services/firebaseConection"; // ajuste o caminho se necessário
import {
	TagIcon,
	PlusIcon,
	PencilSimpleIcon,
	TrashIcon,
	CheckIcon,
	XIcon,
	ShoppingBagIcon,
	ForkKnifeIcon,
	CarIcon,
	HouseIcon,
	HeartIcon,
	GameControllerIcon,
	BriefcaseIcon,
	GraduationCapIcon,
	ReceiptIcon,
	WalletIcon,
} from "@phosphor-icons/react";
import "./index.css";

const CORES_DISPONIVEIS = [
	"#7c4dff", // Roxo
	"#22c55e", // Verde
	"#f43f5e", // Vermelho / Rosa
	"#3b82f6", // Azul
	"#eab308", // Amarelo
	"#f97316", // Laranja
	"#14b8a6", // Turquesa
	"#ec4899", // Magenta
];

const ICONES_DISPONIVEIS = [
	{ id: "tag", label: "Geral", Icon: TagIcon },
	{ id: "food", label: "Alimentação", Icon: ForkKnifeIcon },
	{ id: "car", label: "Transporte", Icon: CarIcon },
	{ id: "home", label: "Casa", Icon: HouseIcon },
	{ id: "health", label: "Saúde", Icon: HeartIcon },
	{ id: "shop", label: "Compras", Icon: ShoppingBagIcon },
	{ id: "leisure", label: "Lazer", Icon: GameControllerIcon },
	{ id: "work", label: "Trabalho", Icon: BriefcaseIcon },
	{ id: "edu", label: "Estudos", Icon: GraduationCapIcon },
];

const CATEGORIAS_AVULSAS_PADRAO = [
	{ nomeCategoria: "Alimentação", cor: "#f97316", icone: "food" },
	{ nomeCategoria: "Transporte", cor: "#3b82f6", icone: "car" },
	{ nomeCategoria: "Saúde", cor: "#f43f5e", icone: "health" },
	{ nomeCategoria: "Casa & Contas", cor: "#14b8a6", icone: "home" },
	{ nomeCategoria: "Lazer & Assinaturas", cor: "#7c4dff", icone: "leisure" },
	{ nomeCategoria: "Outros", cor: "#eab308", icone: "tag" },
];

export function renderIconeCategoria(iconeId, size = 18, color = "#ffffff") {
	const encontrado = ICONES_DISPONIVEIS.find((item) => item.id === iconeId);
	const IconComponent = encontrado ? encontrado.Icon : TagIcon;
	return <IconComponent size={size} color={color} weight="duotone" />;
}

export default function Categoria() {
	const [user, setUser] = useState(null);
	const [categoriasPrincipais, setCategoriasPrincipais] = useState([]);
	const [categoriasAvulsas, setCategoriasAvulsas] = useState([]);
	const [loading, setLoading] = useState(true);
	const [salvando, setSalvando] = useState(false);

	// Filtro de aba na lista à direita: "todas" | "principal" | "avulso"
	const [abaLista, setAbaLista] = useState("todas");

	// Estados do formulário
	// destinoColecao: "principal" (coleção 'categorias') | "avulso" (coleção 'categorias_gastos_avulsos')
	const [destinoColecao, setDestinoColecao] = useState("principal");
	const [nomeCategoria, setNomeCategoria] = useState("");
	const [subtipoPrincipal, setSubtipoPrincipal] = useState("Despesa"); // "Despesa" | "Receita" | "Ambos"
	const [corSelecionada, setCorSelecionada] = useState("#7c4dff");
	const [iconeSelecionado, setIconeSelecionado] = useState("tag");

	// Controle de edição (guarda id e de qual coleção veio)
	const [editando, setEditando] = useState(null); // { id: string, destino: "principal" | "avulso" }

	useEffect(() => {
		const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
			setUser(currentUser);
			if (currentUser) {
				carregarTodasCategorias(currentUser.uid);
			} else {
				setLoading(false);
			}
		});
		return () => unsubscribe();
	}, []);

	async function carregarTodasCategorias(uid) {
		setLoading(true);
		try {
			// 1. Busca coleção existente 'categorias' (Receitas e Despesas)
			// Nota: busca todas para compatibilidade com categorias antigas sem userID, filtrando as do usuário ou globais
			const snapPrincipais = await getDocs(collection(db, "categorias"));
			const listaPrincipais = snapPrincipais.docs
				.map((d) => ({
					id: d.id,
					destino: "principal",
					...d.data(),
				}))
				.sort((a, b) =>
					(a.nomeCategoria || "").localeCompare(b.nomeCategoria || "")
				);

			// 2. Busca nova coleção 'categorias_gastos_avulsos'
			const snapAvulsas = await getDocs(collection(db, "categorias_gastos_avulsos"));
			const listaAvulsas = snapAvulsas.docs
				.map((d) => ({
					id: d.id,
					destino: "avulso",
					...d.data(),
				}))
				.filter((item) => !item.userID || item.userID === uid)
				.sort((a, b) =>
					(a.nomeCategoria || "").localeCompare(b.nomeCategoria || "")
				);

			setCategoriasPrincipais(listaPrincipais);
			setCategoriasAvulsas(listaAvulsas);
		} catch (error) {
			console.error("Erro ao carregar categorias:", error);
		} finally {
			setLoading(false);
		}
	}

	async function handleImportarPadraoAvulsas() {
		if (!user) return;
		setSalvando(true);
		try {
			const existentes = new Set(
				categoriasAvulsas.map((c) => c.nomeCategoria?.toLowerCase())
			);

			for (const padrao of CATEGORIAS_AVULSAS_PADRAO) {
				if (!existentes.has(padrao.nomeCategoria.toLowerCase())) {
					await addDoc(collection(db, "categorias_gastos_avulsos"), {
						...padrao,
						tipo: "Gasto Avulso",
						userID: user.uid,
						created: new Date(),
					});
				}
			}
			await carregarTodasCategorias(user.uid);
		} catch (error) {
			console.error("Erro ao importar categorias padrão:", error);
		} finally {
			setSalvando(false);
		}
	}

	const categoriasFiltradas = useMemo(() => {
		if (abaLista === "principal") return categoriasPrincipais;
		if (abaLista === "avulso") return categoriasAvulsas;
		return [...categoriasPrincipais, ...categoriasAvulsas].sort((a, b) =>
			(a.nomeCategoria || "").localeCompare(b.nomeCategoria || "")
		);
	}, [abaLista, categoriasPrincipais, categoriasAvulsas]);

	function limparFormulario() {
		setNomeCategoria("");
		setSubtipoPrincipal("Despesa");
		setCorSelecionada("#7c4dff");
		setIconeSelecionado("tag");
		setEditando(null);
	}

	function iniciarEdicao(cat) {
		setEditando({ id: cat.id, destino: cat.destino });
		setDestinoColecao(cat.destino);
		setNomeCategoria(cat.nomeCategoria || "");
		setSubtipoPrincipal(cat.tipo || "Despesa");
		setCorSelecionada(cat.cor || (cat.destino === "avulso" ? "#22c55e" : "#7c4dff"));
		setIconeSelecionado(cat.icone || "tag");
	}

	function handleTrocarDestino(novoDestino) {
		if (editando) return; // Não troca de coleção enquanto edita um item existente
		setDestinoColecao(novoDestino);
		setCorSelecionada(novoDestino === "avulso" ? "#22c55e" : "#7c4dff");
	}

	async function handleSalvar(e) {
		e.preventDefault();
		const nomeLimpo = nomeCategoria.trim();
		if (!nomeLimpo || !user) return;

		setSalvando(true);
		try {
			const nomeColecao =
				destinoColecao === "avulso" ? "categorias_gastos_avulsos" : "categorias";

			const payload = {
				nomeCategoria: nomeLimpo,
				tipo: destinoColecao === "avulso" ? "Gasto Avulso" : subtipoPrincipal,
				cor: corSelecionada,
				icone: iconeSelecionado,
				userID: user.uid,
			};

			if (editando) {
				await updateDoc(doc(db, nomeColecao, editando.id), payload);
			} else {
				await addDoc(collection(db, nomeColecao), {
					...payload,
					created: new Date(),
				});
			}

			limparFormulario();
			await carregarTodasCategorias(user.uid);
		} catch (error) {
			console.error("Erro ao salvar categoria:", error);
		} finally {
			setSalvando(false);
		}
	}

	async function handleExcluir(cat) {
		const confirmar = window.confirm(
			`Deseja realmente excluir a categoria "${cat.nomeCategoria}"?`
		);
		if (!confirmar || !user) return;

		const nomeColecao =
			cat.destino === "avulso" ? "categorias_gastos_avulsos" : "categorias";

		try {
			await deleteDoc(doc(db, nomeColecao, cat.id));
			if (editando?.id === cat.id) limparFormulario();
			await carregarTodasCategorias(user.uid);
		} catch (error) {
			console.error("Erro ao excluir categoria:", error);
		}
	}

	const labelPreviewTipo =
		destinoColecao === "avulso"
			? "Gastos Avulsos"
			: `Receita / Despesa (${subtipoPrincipal})`;

	return (
		<div className="categoria-page-container">
			<header className="categoria-page-header">
				<div>
					<h1>Categorias</h1>
					<p>
						Gerencie em um só lugar as categorias de Receitas/Despesas e de Gastos Avulsos
					</p>
				</div>
			</header>

			<div className="categoria-grid">
				{/* COLUNA ESQUERDA: Formulário + Preview */}
				<section className="categoria-card">
					<div className="categoria-card-header">
						<div className="categoria-card-titulo-row">
							<TagIcon size={18} color="#7c4dff" weight="bold" />
							<span>{editando ? "EDITAR CATEGORIA" : "NOVA CATEGORIA"}</span>
						</div>
					</div>

					<form className="categoria-form" onSubmit={handleSalvar}>
						{/* Preview ao vivo */}
						<div className="categoria-preview-box">
							<span className="categoria-preview-label">PRÉ-VISUALIZAÇÃO</span>
							<div className="categoria-preview-chip">
								<div
									className="categoria-icone-badge"
									style={{
										backgroundColor: `${corSelecionada}22`,
										border: `1px solid ${corSelecionada}55`,
									}}
								>
									{renderIconeCategoria(iconeSelecionado, 18, corSelecionada)}
								</div>
								<div className="categoria-preview-textos">
									<span className="categoria-preview-nome">
										{nomeCategoria.trim() || "Nome da categoria"}
									</span>
									<span className="categoria-preview-tipo">{labelPreviewTipo}</span>
								</div>
							</div>
						</div>

						{/* Seletor Principal: Receita ou Despesa vs Gastos Avulsos */}
						<div className="categoria-field">
							<label>TIPO DE CATEGORIA (DESTINO)</label>
							<div className="categoria-destino-grid">
								<button
									type="button"
									disabled={Boolean(editando)}
									className={`destino-card-btn ${
										destinoColecao === "principal" ? "active principal" : ""
									}`}
									onClick={() => handleTrocarDestino("principal")}
								>
									<ReceiptIcon size={20} weight="duotone" />
									<div className="destino-card-textos">
										<span className="destino-titulo">Receita ou Despesa</span>
										<span className="destino-desc">Lançamentos fixos e recorrentes</span>
									</div>
								</button>

								<button
									type="button"
									disabled={Boolean(editando)}
									className={`destino-card-btn ${
										destinoColecao === "avulso" ? "active avulso" : ""
									}`}
									onClick={() => handleTrocarDestino("avulso")}
								>
									<WalletIcon size={20} weight="duotone" />
									<div className="destino-card-textos">
										<span className="destino-titulo">Gastos Avulsos</span>
										<span className="destino-desc">Compras do dia a dia e débito</span>
									</div>
								</button>
							</div>
						</div>

						{/* Subtipo (aparece apenas quando for Receita ou Despesa) */}
						{destinoColecao === "principal" && (
							<div className="categoria-field">
								<label>APLICAÇÃO EM LANÇAMENTOS</label>
								<div className="categoria-segmented">
									{["Despesa", "Receita", "Ambos"].map((tipo) => (
										<button
											key={tipo}
											type="button"
											className={`segmented-btn ${
												subtipoPrincipal === tipo ? "active" : ""
											}`}
											onClick={() => setSubtipoPrincipal(tipo)}
										>
											{tipo}
										</button>
									))}
								</div>
							</div>
						)}

						{/* Nome */}
						<div className="categoria-field">
							<label htmlFor="nomeCategoria">NOME DA CATEGORIA</label>
							<input
								id="nomeCategoria"
								type="text"
								placeholder={
									destinoColecao === "avulso"
										? "Ex: Alimentação, Transporte, Lazer..."
										: "Ex: Moradia, Salário, Contas Fixas..."
								}
								value={nomeCategoria}
								onChange={(e) => setNomeCategoria(e.target.value)}
								required
							/>
						</div>

						{/* Seletor de Cor */}
						<div className="categoria-field">
							<label>COR DE IDENTIFICAÇÃO</label>
							<div className="categoria-cores-grid">
								{CORES_DISPONIVEIS.map((cor) => (
									<button
										key={cor}
										type="button"
										className={`cor-bolinha ${
											corSelecionada === cor ? "selecionada" : ""
										}`}
										style={{ backgroundColor: cor }}
										onClick={() => setCorSelecionada(cor)}
										aria-label={`Selecionar cor ${cor}`}
									>
										{corSelecionada === cor && (
											<CheckIcon size={14} color="#fff" weight="bold" />
										)}
									</button>
								))}
							</div>
						</div>

						{/* Seletor de Ícone */}
						<div className="categoria-field">
							<label>ÍCONE</label>
							<div className="categoria-icones-grid">
								{ICONES_DISPONIVEIS.map(({ id, label, Icon }) => {
									const ativo = iconeSelecionado === id;
									return (
										<button
											key={id}
											type="button"
											title={label}
											className={`icone-opcao-btn ${ativo ? "ativo" : ""}`}
											style={
												ativo
													? {
															borderColor: corSelecionada,
															backgroundColor: `${corSelecionada}18`,
													  }
													: undefined
											}
											onClick={() => setIconeSelecionado(id)}
										>
											<Icon
												size={20}
												color={ativo ? corSelecionada : "#9ca3af"}
												weight="duotone"
											/>
										</button>
									);
								})}
							</div>
						</div>

						{/* Botões de Ação */}
						<div className="categoria-form-actions">
							{editando && (
								<button
									type="button"
									className="btn-categoria-cancelar"
									onClick={limparFormulario}
								>
									<XIcon size={16} weight="bold" />
									Cancelar
								</button>
							)}

							<button
								type="submit"
								className="btn-categoria-salvar"
								disabled={salvando || !nomeCategoria.trim()}
							>
								<PlusIcon size={16} weight="bold" />
								{salvando
									? "Salvando..."
									: editando
									? "Atualizar Categoria"
									: "Cadastrar Categoria"}
							</button>
						</div>
					</form>
				</section>

				{/* COLUNA DIREITA: Lista com Abas de Filtro */}
				<section className="categoria-card">
					<div className="categoria-card-header categoria-lista-header">
						<div className="categoria-card-titulo-row">
							<span>CATEGORIAS CADASTRADAS ({categoriasFiltradas.length})</span>
						</div>
						{categoriasAvulsas.length === 0 && !loading && (
	<button
		type="button"
		className="aba-filtro-btn"
		onClick={handleImportarPadraoAvulsas}
		disabled={salvando}
		style={{ borderColor: "rgba(34, 197, 94, 0.4)", color: "#86efac" }}
	>
		+ Importar categorias padrão de Gastos Avulsos
	</button>
)}

						<div className="categoria-abas-filtro">
							<button
								type="button"
								className={`aba-filtro-btn ${abaLista === "todas" ? "active" : ""}`}
								onClick={() => setAbaLista("todas")}
							>
								Todas ({categoriasPrincipais.length + categoriasAvulsas.length})
							</button>
							<button
								type="button"
								className={`aba-filtro-btn ${abaLista === "principal" ? "active" : ""}`}
								onClick={() => setAbaLista("principal")}
							>
								Receita / Despesa ({categoriasPrincipais.length})
							</button>
							<button
								type="button"
								className={`aba-filtro-btn ${abaLista === "avulso" ? "active" : ""}`}
								onClick={() => setAbaLista("avulso")}
							>
								Gastos Avulsos ({categoriasAvulsas.length})
							</button>
						</div>
					</div>

					<div className="categoria-lista">
						{loading ? (
							<div className="categoria-vazio">Carregando categorias...</div>
						) : categoriasFiltradas.length === 0 ? (
							<div className="categoria-vazio">
								Nenhuma categoria encontrada nesta seção.
							</div>
						) : (
							categoriasFiltradas.map((cat) => {
								const ehAvulso = cat.destino === "avulso";
								const cor = cat.cor || (ehAvulso ? "#22c55e" : "#7c4dff");

								return (
									<div key={`${cat.destino}-${cat.id}`} className="categoria-item-row">
										<div className="categoria-item-esquerda">
											<div
												className="categoria-icone-badge"
												style={{
													backgroundColor: `${cor}20`,
													border: `1px solid ${cor}45`,
												}}
											>
												{renderIconeCategoria(cat.icone, 18, cor)}
											</div>

											<div className="categoria-item-textos">
												<div className="categoria-item-nome-row">
													<span className="categoria-item-nome">
														{cat.nomeCategoria}
													</span>
													<span
														className={`categoria-tag-destino ${
															ehAvulso ? "avulso" : "principal"
														}`}
													>
														{ehAvulso ? "Gasto Avulso" : "Receita / Despesa"}
													</span>
												</div>
												{!ehAvulso && (
													<span className="categoria-item-subtitulo">
														{cat.tipo || "Geral"}
													</span>
												)}
											</div>
										</div>

										<div className="categoria-item-acoes">
											<button
												type="button"
												className="btn-icone-acao"
												onClick={() => iniciarEdicao(cat)}
												title="Editar"
											>
												<PencilSimpleIcon size={16} />
											</button>
											<button
												type="button"
												className="btn-icone-acao excluir"
												onClick={() => handleExcluir(cat)}
												title="Excluir"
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
		</div>
	);
}