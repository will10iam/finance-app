import { useMemo } from "react";
import "./index.css";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Legend,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { useNavigate } from "react-router-dom";
	import { MagnifyingGlassIcon } from "@phosphor-icons/react";

const MESES_NOMES = [
	"Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
	"Jul", "Ago", "Set", "Out", "Nov", "Dez"
];

function formatarValorBRL(valor) {
	return Number(valor || 0).toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
}

export default function ReceitaDespesaChart({
	receitas = [],
	despesas = [],
	mesFiltro,
	quantidadeMeses = 3,
}) {
	const navigate = useNavigate();
	const dadosMensais = useMemo(() => {
		const refDate = mesFiltro
			? new Date(`${mesFiltro}-15T12:00:00`)
			: new Date();

		const mesesParaExibir = [];

		for (let i = quantidadeMeses - 1; i >= 0; i--) {
			const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
			const ano = d.getFullYear();
			const mesIndex = d.getMonth();
			const chaveMes = `${ano}-${String(mesIndex + 1).padStart(2, "0")}`;

			mesesParaExibir.push({
				chave: chaveMes,
				nome: MESES_NOMES[mesIndex],
				Receitas: 0,
				Despesas: 0,
			});
		}

		receitas.forEach((r) => {
			const dataStr = r.status === "Recebido" ? r.dataRecebimento : r.dataPrevisao;
			if (!dataStr) return;
			const chave = dataStr.slice(0, 7);
			const alvo = mesesParaExibir.find((m) => m.chave === chave);
			if (alvo) alvo.Receitas += Number(r.valor || 0);
		});

		despesas.forEach((d) => {
			const dataStr = d.dataVencimento;
			if (!dataStr) return;
			const chave = dataStr.slice(0, 7);
			const alvo = mesesParaExibir.find((m) => m.chave === chave);
			if (alvo) alvo.Despesas += Number(d.valor || 0);
		});

		return mesesParaExibir;
	}, [receitas, despesas, mesFiltro, quantidadeMeses]);

	return (
		<div className="rdchart-container">
			<div className="rdchart-head">
				<h3>Receita vs Despesas</h3>
				<MagnifyingGlassIcon 
					size={25} 
					color="#FFF" 
					onClick={() => navigate("/receitas-avulsas")}
					className="rdchart-icon"	
				/>
			</div>

			<div className="rdchart-chart">
				<ResponsiveContainer width="100%" height="100%">
					<BarChart
						data={dadosMensais}
						margin={{ top: 10, right: 40, left: -5, bottom: 0 }}
						barGap={4}
					>
						<CartesianGrid
							vertical={false}
							stroke="rgba(255, 255, 255, 0.06)"
						/>
						<XAxis
							dataKey="nome"
							axisLine={{ stroke: "rgba(255, 255, 255, 0.12)" }}
							tickLine={false}
						/>
						<YAxis
							axisLine={false}
							tickLine={false}
							tickFormatter={(val) =>
								val >= 1000 ? `${(val / 1000).toFixed(0)}.000` : val
							}
						/>
						<Tooltip
							cursor={{ fill: "rgba(255, 255, 255, 0.04)" }}
							formatter={(value) => formatarValorBRL(value)}
							contentStyle={{
								background: "#1c1c22",
								border: "1px solid rgba(255, 255, 255, 0.1)",
								borderRadius: 10,
								fontSize: 12,
							}}
							itemStyle={{ color: "#fff" }}
						/>
						<Legend
							verticalAlign="top"
							align="center"
							iconType="circle"
							iconSize={8}
							wrapperStyle={{ fontSize: 12, paddingBottom: 16 }}
						/>
						<Bar
							dataKey="Receitas"
							fill="#437ef7"
							radius={[6, 6, 0, 0]}
							maxBarSize={36}
						/>
						<Bar
							dataKey="Despesas"
							fill="#b084f7"
							radius={[6, 6, 0, 0]}
							maxBarSize={36}
						/>
					</BarChart>
				</ResponsiveContainer>
			</div>
		</div>
	);
}