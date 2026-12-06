import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  GithubAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth";
import { cn } from "@/lib/utilitarios";
import { auth, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import { sincronizarPerfilUsuarioFirestore } from "@/lib/autenticacao/provedor-autenticacao";
import { ROTA_PADRAO_AUTENTICADA } from "@/lib/rotas-autenticacao";
import "./botoes-autenticacao-social.css";

export type ProvedorSocial = "google" | "github" | "apple";

export interface PropsBotoesAutenticacaoSocial {
  mode?: "signin" | "signup";
  providers?: ProvedorSocial[];
  className?: string;
}

const IconeGoogle = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const IconeGithub = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
    fill="currentColor"
  >
    <path d="M12 0.5C5.65 0.5 0.5 5.65 0.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11.02 11.02 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35 0.5 12 0.5z" />
  </svg>
);

const IconeApple = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 384 512"
    aria-hidden="true"
    focusable="false"
    className="fill-white dark:fill-black"
  >
    <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
  </svg>
);

const BotaoSSO = ({
  onClick,
  disabled,
  className,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={cn("sgdi-botao-sso", className)}
  >
    {children}
  </button>
);

const obterRotulo = (modo: "signin" | "signup", provedor: string) =>
  `${modo === "signup" ? "Cadastre-se com" : "Continuar com"} ${provedor}`;

export function BotoesAutenticacaoSocial({
  mode = "signin",
  providers = ["google", "github"],
  className,
}: PropsBotoesAutenticacaoSocial) {
  const navigate = useNavigate();
  const [pendente, setPendente] = useState<ProvedorSocial | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const executarLogin = async (provedor: ProvedorSocial) => {
    setErro(null);

    if (!firebaseConfigurado || !auth) {
      setErro(
        "Firebase não configurado. Verifique as variáveis VITE_FIREBASE_* no arquivo .env."
      );
      return;
    }

    setPendente(provedor);
    const provedorAuth =
      provedor === "google"
        ? (() => {
            const googleProvider = new GoogleAuthProvider();
            googleProvider.setCustomParameters({ prompt: "select_account" });
            return googleProvider;
          })()
        : provedor === "github"
          ? (() => {
              const githubProvider = new GithubAuthProvider();
              githubProvider.addScope("read:user");
              githubProvider.addScope("user:email");
              return githubProvider;
            })()
          : new OAuthProvider("apple.com");

    try {
      const credencial = await signInWithPopup(auth, provedorAuth);
      await sincronizarPerfilUsuarioFirestore(credencial.user);
      navigate(ROTA_PADRAO_AUTENTICADA, { replace: true });
    } catch (err: unknown) {
      const codigo = (err as { code?: string })?.code ?? "";
      if (codigo === "auth/popup-blocked") {
        try {
          await signInWithRedirect(auth, provedorAuth);
          return;
        } catch {
          setErro("O navegador bloqueou a janela de login. Permita pop-ups ou use e-mail.");
        }
      } else if (
        codigo === "auth/popup-closed-by-user" ||
        codigo === "auth/cancelled-popup-request"
      ) {
        setErro("Login cancelado antes de concluir.");
      } else if (codigo === "auth/account-exists-with-different-credential") {
        setErro(
          "Já existe uma conta com esse e-mail usando outro método de login (ex.: Google ou E-mail/Senha). Entre pelo método original."
        );
      } else if (codigo === "auth/operation-not-allowed") {
        setErro(
          "Essa opção de login não está habilitada no Firebase. Tente usar o e-mail."
        );
      } else {
        setErro("Algo deu errado ao entrar com provedor social. Tente usar o e-mail.");
      }
    } finally {
      setPendente(null);
    }
  };

  if (providers.length === 0) return null;

  return (
    <div className={cn("sgdi-container-botoes-sociais", className)}>
      {providers.includes("google") && (
        <BotaoSSO
          onClick={() => executarLogin("google")}
          disabled={pendente !== null}
          className="sgdi-botao-google"
        >
          <IconeGoogle />
          <span>{obterRotulo(mode, "Google")}</span>
        </BotaoSSO>
      )}
      {providers.includes("github") && (
        <BotaoSSO
          onClick={() => executarLogin("github")}
          disabled={pendente !== null}
          className="sgdi-botao-github"
        >
          <IconeGithub />
          <span>{obterRotulo(mode, "GitHub")}</span>
        </BotaoSSO>
      )}
      {providers.includes("apple") && (
        <BotaoSSO
          onClick={() => executarLogin("apple")}
          disabled={pendente !== null}
          className="sgdi-botao-apple"
        >
          <IconeApple />
          <span>{obterRotulo(mode, "Apple")}</span>
        </BotaoSSO>
      )}
      {erro && <p className="sgdi-erro-sso">{erro}</p>}
    </div>
  );
}

export const SocialAuthButtons = BotoesAutenticacaoSocial;
