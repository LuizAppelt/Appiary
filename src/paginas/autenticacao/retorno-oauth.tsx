import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getRedirectResult, onAuthStateChanged } from "firebase/auth";
import { auth, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import { sincronizarPerfilUsuarioFirestore } from "@/lib/autenticacao/provedor-autenticacao";
import { ROTA_PADRAO_AUTENTICADA, ROTA_DESCONECTADO } from "@/lib/rotas-autenticacao";
import "./retorno-oauth.css";

export default function RetornoOAuth() {
  const navigate = useNavigate();
  const executou = useRef(false);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (executou.current) return;
    executou.current = true;

    if (!firebaseConfigurado || !auth) {
      setFalhou(true);
      return;
    }

    (async () => {
      try {
        const resultado = await getRedirectResult(auth);
        if (resultado?.user) {
          await sincronizarPerfilUsuarioFirestore(resultado.user);
          navigate(ROTA_PADRAO_AUTENTICADA, { replace: true });
          return;
        }
      } catch {
        // Deixa o estado de autenticação decidir o redirecionamento
      }

      if (auth.currentUser) {
        await sincronizarPerfilUsuarioFirestore(auth.currentUser);
        navigate(ROTA_PADRAO_AUTENTICADA, { replace: true });
        return;
      }

      const cancelar = onAuthStateChanged(auth, (usuarioAtual) => {
        cancelar();
        if (usuarioAtual) {
          void sincronizarPerfilUsuarioFirestore(usuarioAtual).finally(() => {
            navigate(ROTA_PADRAO_AUTENTICADA, { replace: true });
          });
        } else {
          setFalhou(true);
        }
      });
    })();
  }, [navigate]);

  if (falhou) {
    return (
      <div className="sgdi-retorno-oauth-falha">
        <p className="sgdi-retorno-oauth-texto">
          Não foi possível concluir seu login. Por favor, tente novamente.
        </p>
        <button
          onClick={() => navigate(ROTA_DESCONECTADO, { replace: true })}
          className="sgdi-retorno-oauth-botao"
        >
          Voltar para login
        </button>
      </div>
    );
  }

  return (
    <div className="sgdi-retorno-oauth-loading">
      <div className="sgdi-spinner-oauth" />
    </div>
  );
}
