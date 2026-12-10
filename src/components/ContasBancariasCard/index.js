import { useMemo, useState } from "react";
import { ArrowsClockwiseIcon, BankIcon, LockSimpleIcon } from "@phosphor-icons/react";
import "./index.css";

// Importe as imagens dos bancos da sua pasta src/assets/
import logoC6 from "../../assets/c6.svg";
import logoItau from "../../assets/itau.png";
import logoNubank from "../../assets/nu.svg";
// Adicione outras conforme necessário (ex: import logoInter from "../assets/inter.png";)

import { Plus, ArrowsClockwise } from "@phosphor-icons/react";

import { getFunctions, httpsCallable } from "firebase/functions";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function identificarBanco(conta) {
	const texto = `${conta.descricao || ""} ${conta.instituicao || ""}`.toLowerCase();

	if (texto.includes("c6")) {
		return { nome: "C6 Bank", logo: logoC6, sigla: "C6" };
	}
	if (texto.includes("itau") || texto.includes("itaú")) {
		return { nome: "Itaú", logo: logoItau, sigla: "IT" };
	}
	if (texto.includes("nubank") || texto.includes("nu ")) {
		return { nome: "Nubank", logo: logoNubank, sigla: "NU" };
	}
	if (texto.includes("inter")) {
		return { nome: "Banco Inter", logo: null, sigla: "IN" };
	}
	if (texto.includes("bradesco")) {
		return { nome: "Bradesco", logo: null, sigla: "BR" };
	}
	if (texto.includes("santander")) {
		return { nome: "Santander", logo: null, sigla: "SA" };
	}
	if (texto.includes("brasil") || texto.includes("bb")) {
		return { nome: "Banco do Brasil", logo: null, sigla: "BB" };
	}

	return {
		nome: conta.descricao || "Conta Bancária",
		logo: null,
		sigla: (conta.descricao || "BK").slice(0, 2).toUpperCase(),
	};
}

export default function ContasBancariasCard({ contas = [] }) {

	 const [isSyncing, setIsSyncing] = useState(false);

	const totalGeral = useMemo(() => {
		return contas.reduce((acc, c) => acc + Number(c.valor || 0), 0);
	}, [contas]);

	const gruposBancos = useMemo(() => {
		const mapa = new Map();

		for (const conta of contas) {
			const infoBanco = identificarBanco(conta);
			const chave = infoBanco.nome;

			if (!mapa.has(chave)) {
				mapa.set(chave, {
					...infoBanco,
					saldoTotal: 0,
					qtdContas: 0,
					temBloqueioOuManual: false,
				});
			}

			const grupo = mapa.get(chave);
			grupo.saldoTotal += Number(conta.valor || 0);
			grupo.qtdContas += 1;
			if (conta.origem !== "pluggy") {
				grupo.temBloqueioOuManual = true;
			}
		}

		return Array.from(mapa.values())
			.map((g) => ({
				...g,
				percentual: totalGeral > 0 ? ((g.saldoTotal / totalGeral) * 100).toFixed(1) : "0.0",
			}))
			.sort((a, b) => b.saldoTotal - a.saldoTotal);
	}, [contas, totalGeral]);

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

	return (
		<section className="contas-card-container">
			<div className="contas-card-header">
				<div className="contas-card-titulo-row">
					<BankIcon size={18} color="#f43f5e" weight="bold" />
					<span>CONTAS BANCÁRIAS</span>

					<button className="btn-add" onClick={handleSyncPluggy} disabled={isSyncing}>
                                {isSyncing ? <ArrowsClockwiseIcon size={20} className="spin-animation" /> : <ArrowsClockwiseIcon size={20} />}
                    </button>
				</div>
				<div className="contas-card-total-geral">
					{formatarValorBRL(totalGeral)}
				</div>
			</div>

			<div className="contas-card-lista">
				{gruposBancos.length === 0 ? (
					<div className="contas-card-vazio">Nenhuma conta sincronizada.</div>
				) : (
					gruposBancos.map((grupo) => (
						<div key={grupo.nome} className="conta-grupo-row">
							<div className="conta-grupo-esquerda">
								{grupo.logo ? (
									<img
										src={grupo.logo}
										alt={grupo.nome}
										className="conta-banco-logo-img"
									/>
								) : (
									<div className="conta-banco-logo-fallback">
										{grupo.sigla}
									</div>
								)}

								<div className="conta-banco-textos">
									<div className="conta-banco-nome-row">
										<span className="conta-banco-nome">{grupo.nome}</span>
										{grupo.temBloqueioOuManual && (
											<span className="conta-badge-cadeado" title="Conta manual / desconectada">
												<LockSimpleIcon size={12} weight="bold" />
											</span>
										)}
									</div>
									<span className="conta-banco-subtitulo">
										<strong>{grupo.qtdContas}</strong> {grupo.qtdContas === 1 ? "conta" : "contas"} · {grupo.percentual}%
									</span>
								</div>
							</div>

							<span className="conta-banco-saldo">
								{formatarValorBRL(grupo.saldoTotal)}
							</span>
						</div>
					))
				)}
			</div>
		</section>
	);
}