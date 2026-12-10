/* import { useState } from "react";
import { TrendUpIcon, VaultIcon } from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function traduzirTipoInvestimento(tipo) {
	const mapa = {
		FIXED_INCOME: "Renda Fixa",
		MUTUAL_FUND: "Fundo",
		EQUITY: "Ações",
		ETF: "ETF",
		SECURITY: "Título",
		COE: "COE",
	};
	return mapa[tipo] || "Aplicação";
}

export default function InvestimentosCard({ investimentos = [] }) {
	const [limiteVisivel, setLimiteVisivel] = useState(3);

	const totalInvestido = investimentos.reduce(
		(acc, item) => acc + Number(item.valorAtual || 0),
		0
	);

	const totalAplicado = investimentos.reduce(
		(acc, item) => acc + Number(item.valorAplicado || item.valorAtual || 0),
		0
	);

	const rendimentoTotal = totalInvestido - totalAplicado;

	// Ordena pelos mais recentes (ou coloca os com saldo ativo primeiro)
	const investimentosOrdenados = [...investimentos].sort((a, b) => {
		const saldoA = Number(a.valorAtual || 0);
		const saldoB = Number(b.valorAtual || 0);
		if (saldoB !== saldoA) return saldoB - saldoA;
		return 0;
	});

	const investimentosVisiveis = investimentosOrdenados.slice(0, limiteVisivel);
	const temMaisParaMostrar = limiteVisivel < investimentosOrdenados.length;
	const estaExpandido = limiteVisivel > 3 && !temMaisParaMostrar;

	function handleToggleVerMais() {
		if (temMaisParaMostrar) {
			// Mostra mais 3 registros a cada clique
			setLimiteVisivel((prev) => prev + 3);
		} else {
			// Recolhe de volta para os 3 primeiros
			setLimiteVisivel(3);
		}
	}

	return (
		<section className="investimentos-section">
			<div className="investimentos-section-header">
				<h2>Investimentos & Reserva</h2>
				{rendimentoTotal > 0 && (
					<span className="investimentos-badge-rendimento">
						<TrendUpIcon size={14} weight="bold" />
						+{formatarValorBRL(rendimentoTotal)}
					</span>
				)}
			</div>

			<div className="investimentos-card">
				{investimentosVisiveis.length === 0 ? (
					<div className="investimentos-empty">
						<VaultIcon size={28} weight="duotone" />
						<p>Nenhum investimento sincronizado ainda.</p>
					</div>
				) : (
					<div className="investimentos-lista">
						{investimentosVisiveis.map((inv) => {
							const atual = Number(inv.valorAtual || 0);
							const aplicado = Number(inv.valorAplicado || atual);
							const lucro = atual - aplicado;

							return (
								<div key={inv.id} className="investimento-item">
									<div className="investimento-info">
										<div className="investimento-icone">
											<VaultIcon size={20} color="#00e676" weight="duotone" />
										</div>
										<div className="investimento-textos">
											<span className="investimento-nome">{inv.nome}</span>
											<span className="investimento-subtitulo">
												{inv.instituicao || "C6 Bank"} • {traduzirTipoInvestimento(inv.tipo)}
											</span>
										</div>
									</div>

									<div className="investimento-valores">
										<span className="investimento-saldo">
											{formatarValorBRL(atual)}
										</span>
										{lucro > 0.01 && (
											<span className="investimento-lucro">
												+{formatarValorBRL(lucro)}
											</span>
										)}
									</div>
								</div>
							);
						})}
					</div>
				)}

				<div className="investimentos-rodape">
					<span className="investimentos-rodape-label">Total Investido</span>
					<span className="investimentos-rodape-total">
						{formatarValorBRL(totalInvestido)}
					</span>
				</div>

				{investimentosOrdenados.length > 3 && (
					<div className="investimentos-acao">
						<button
							type="button"
							className="investimentos-btn-vermais"
							onClick={handleToggleVerMais}
						>
							{temMaisParaMostrar ? "VER MAIS" : estaExpandido ? "VER MENOS" : "VER MAIS"}
						</button>
					</div>
				)}
			</div>
		</section>
	);
} */

import { useState, useMemo } from "react";
import { TrendUpIcon, VaultIcon } from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

function traduzirTipoInvestimento(tipo) {
	const mapa = {
		FIXED_INCOME: "Renda Fixa",
		MUTUAL_FUND: "Fundo",
		EQUITY: "Ações",
		ETF: "ETF",
		SECURITY: "Título",
		COE: "COE",
	};
	return mapa[tipo] || "Aplicação";
}

export default function InvestimentosCard({ investimentos = [] }) {
	const [limiteVisivel, setLimiteVisivel] = useState(3);

	const totalInvestido = useMemo(() => {
		return investimentos.reduce(
			(acc, item) => acc + Number(item.valorAtual || 0),
			0
		);
	}, [investimentos]);

	// Ordena do maior saldo para o menor e calcula a representatividade (%) de cada ativo
	const investimentosOrdenados = useMemo(() => {
		return [...investimentos]
			.sort((a, b) => Number(b.valorAtual || 0) - Number(a.valorAtual || 0))
			.map((inv) => {
				const atual = Number(inv.valorAtual || 0);
				const percentual =
					totalInvestido > 0 ? ((atual / totalInvestido) * 100).toFixed(1) : "0.0";
				return { ...inv, percentual };
			});
	}, [investimentos, totalInvestido]);

	const investimentosVisiveis = investimentosOrdenados.slice(0, limiteVisivel);
	const temMaisParaMostrar = limiteVisivel < investimentosOrdenados.length;

	function handleToggleVerMais() {
		if (temMaisParaMostrar) {
			setLimiteVisivel((prev) => prev + 3);
		} else {
			setLimiteVisivel(3);
		}
	}

	return (
		<section className="investimentos-card-container">
			{/* Cabeçalho idêntico ao de Contas Bancárias */}
			<div className="investimentos-card-header">
				<div className="investimentos-card-titulo-row">
					<TrendUpIcon size={18} color="#22c55e" weight="bold" />
					<span>INVESTIMENTOS & RESERVA</span>
				</div>
				<div className="investimentos-card-total-geral">
					{formatarValorBRL(totalInvestido)}
				</div>
			</div>

			{/* Lista de ativos */}
			<div className="investimentos-card-lista">
				{investimentosVisiveis.length === 0 ? (
					<div className="investimentos-card-vazio">
						Nenhum investimento sincronizado ainda.
					</div>
				) : (
					investimentosVisiveis.map((inv) => {
						const atual = Number(inv.valorAtual || 0);

						return (
							<div key={inv.id} className="investimento-item-row">
								<div className="investimento-item-esquerda">
									<div className="investimento-item-icone">
										<VaultIcon size={18} color="#22c55e" weight="duotone" />
									</div>

									<div className="investimento-item-textos">
										<span className="investimento-item-nome">{inv.nome}</span>
										<span className="investimento-item-subtitulo">
											{traduzirTipoInvestimento(inv.tipo)} ·{" "}
											<strong>{inv.percentual}%</strong>
										</span>
									</div>
								</div>

								<span className="investimento-item-saldo">
									{formatarValorBRL(atual)}
								</span>
							</div>
						);
					})
				)}
			</div>

			{/* Botão VER MAIS no rodapé */}
			{investimentosOrdenados.length > 3 && (
				<div className="investimentos-card-acao">
					<button
						type="button"
						className="investimentos-btn-vermais"
						onClick={handleToggleVerMais}
					>
						{temMaisParaMostrar ? "VER MAIS" : "VER MENOS"}
					</button>
				</div>
			)}
		</section>
	);
}