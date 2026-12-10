import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../services/firebaseConection";
import {
	SquaresFourIcon,
	ArrowsLeftRightIcon,
	FolderSimplePlusIcon,
	CaretDownIcon,
	SignOutIcon,
	UserIcon,
} from "@phosphor-icons/react";

import "./index.css"

export default function UsuarioLogado(){
    const [usuario, setUsuario] = useState(null);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            setUsuario(user);
        });
        return () => unsubscribe();
    }, []);


    const nomeExibicao = usuario?.displayName || "Família 72";


    return(
        <div className="sidebar-user-row">
            <div className="sidebar-user-info">
                <span className="sidebar-user-name">{nomeExibicao}</span>
            </div>
        </div>


    );
}