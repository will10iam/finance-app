/* import { MoneyIcon, TargetIcon } from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

export default function ObjetivosCard({
	objetivos = [],
	onVerMais,
	onAdicionarObjetivo,
}) {
	// Exibe no máximo 2 ou 3 objetivos principais no resumo do dashboard
	const objetivosDestaque = objetivos.slice(0, 2);

	const atual = Number(obj.valorAtual || 0);
	const meta = Number(obj.valorAlvo || obj.valorMeta || 1);
	const tituloExibicao = obj.nome || obj.titulo || "Objetivo";
	const porcentagem = Math.min(Math.max((atual / meta) * 100, 0), 100);

	return (
		<section className="objetivos-section">
			<div className="objetivos-section-header">
				<h2>Objetivos</h2>
				{onAdicionarObjetivo && (
					<button
						type="button"
						className="objetivos-btn-add"
						onClick={onAdicionarObjetivo}
						title="Novo objetivo"
					>
						+ Novo
					</button>
				)}
			</div>

			<div className="objetivos-card">
				{objetivosDestaque.length === 0 ? (
					<div className="objetivos-empty">
						<TargetIcon size={28} weight="duotone" />
						<p>Nenhum objetivo cadastrado ainda.</p>
					</div>
				) : (
					<div className="objetivos-lista">
						{objetivosDestaque.map((obj) => {
							const atual = Number(obj.valorAtual || 0);
							const meta = Number(obj.valorMeta || 1);
							const porcentagem = Math.min(Math.max((atual / meta) * 100, 0), 100);

							return (
								<div key={obj.id} className="objetivo-item">
									<div className="objetivo-topo">
										<div
											className="objetivo-icone"
											style={{ backgroundColor: obj.cor || "#c80000" }}
										>
											<MoneyIcon size={22} color="#ffffff" weight="regular" />
										</div>
										<span className="objetivo-titulo">{obj.titulo}</span>
									</div>

									<div className="objetivo-barra-fundo">
										<div
											className="objetivo-barra-progresso"
											style={{ width: `${porcentagem}%` }}
										/>
									</div>

									<div className="objetivo-valores">
										{formatarValorBRL(atual)} de {formatarValorBRL(meta)}
									</div>
								</div>
							);
						})}
					</div>
				)}

				<div className="objetivos-rodape">
					<button
						type="button"
						className="objetivos-btn-vermais"
						onClick={onVerMais}
					>
						VER MAIS
					</button>
				</div>
			</div>
		</section>
	);
} */

	import { MoneyIcon, TargetIcon } from "@phosphor-icons/react";
import "./index.css";

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

export default function ObjetivosCard({
	objetivos = [],
	onVerMais,
	onAdicionarObjetivo,
}) {
	// Exibe no máximo 2 ou 3 objetivos principais no resumo do dashboard
	const objetivosDestaque = objetivos.slice(0, 2);

	return (
		<section className="objetivos-section">
			<div className="objetivos-section-header">
				<h2>Objetivos</h2>
				{onAdicionarObjetivo && (
					<button
						type="button"
						className="objetivos-btn-add"
						onClick={onAdicionarObjetivo}
						title="Novo objetivo"
					>
						+ Novo
					</button>
				)}
			</div>

			<div className="objetivos-card">
				{objetivosDestaque.length === 0 ? (
					<div className="objetivos-empty">
						<TargetIcon size={28} weight="duotone" />
						<p>Nenhum objetivo cadastrado ainda.</p>
					</div>
				) : (
					<div className="objetivos-lista">
						{objetivosDestaque.map((obj) => {
							const atual = Number(obj.valorAtual || 0);
							const meta = Number(obj.valorAlvo || obj.valorMeta || 1);
							const tituloExibicao = obj.nome || obj.titulo || "Objetivo";
							const porcentagem = Math.min(Math.max((atual / meta) * 100, 0), 100);
							const cor = obj.cor || "#7c4dff";

							return (
								<div key={obj.id} className="objetivo-item">
									<div className="objetivo-topo">
										<div
											className="objetivo-icone"
											style={{ backgroundColor: cor }}
										>
											<MoneyIcon size={22} color="#ffffff" weight="regular" />
										</div>
										<span className="objetivo-titulo">{tituloExibicao}</span>
									</div>

									<div className="objetivo-barra-fundo">
										<div
											className="objetivo-barra-progresso"
											style={{
												width: `${porcentagem}%`,
												backgroundColor: cor,
											}}
										/>
									</div>

									<div className="objetivo-valores">
										{formatarValorBRL(atual)} de {formatarValorBRL(meta)}
									</div>
								</div>
							);
						})}
					</div>
				)}

				<div className="objetivos-rodape">
					<button
						type="button"
						className="objetivos-btn-vermais"
						onClick={onVerMais}
					>
						VER MAIS
					</button>
				</div>
			</div>
		</section>
	);
}