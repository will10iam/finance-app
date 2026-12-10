import { useContext } from "react";
import { AuthContext } from "../../contexts/auth";
import { useNavigate } from "react-router-dom";
import "./index.css";
import { PowerIcon } from "@phosphor-icons/react";

export default function LogOutButton() {
	const { logout } = useContext(AuthContext);
	const navigate = useNavigate();

	async function handleLogOut() {
		try {
			await logout();
			navigate("/"); // redireciona após logout
		} catch (error) {
			console.error("Erro ao deslogar:", error);
		}
	}

	return (
		<button type="button" className="logout-btn" onClick={handleLogOut}>
			<PowerIcon size={25} color="#FFF"/>
		</button>
	);
}
