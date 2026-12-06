import { useState, type FormEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { Button } from '@/componentes/ui/botao-ui';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import { IconLoader2 } from '@tabler/icons-react';
import { auth, firebaseConfigurado } from '@/integracoes/firebase/cliente';
import { sincronizarPerfilUsuarioFirestore } from '@/lib/autenticacao/provedor-autenticacao';
import './formulario-login.css';

interface PropsFormularioLogin {
  aoAlternarAba: () => void;
}

function traduzirErroLoginFirebase(err: unknown): string {
  const codigo = (err as { code?: string })?.code ?? '';
  switch (codigo) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos, ou usuário ainda não cadastrado.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido.';
    case 'auth/user-disabled':
      return 'Esta conta está desativada. Contate o suporte.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
    case 'auth/network-request-failed':
      return 'Falha de conexão com o servidor de autenticação.';
    default:
      return (err as { message?: string })?.message || 'Não foi possível concluir o login.';
  }
}

export function FormularioLogin({ aoAlternarAba }: PropsFormularioLogin) {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [avisoRecuperacao, setAvisoRecuperacao] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviandoReset, setEnviandoReset] = useState(false);

  const rotaOrigem = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/board';

  const enviarFormulario = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setAvisoRecuperacao(null);

    if (!firebaseConfigurado || !auth) {
      setErro('Firebase não configurado. Verifique as variáveis VITE_FIREBASE_* no arquivo .env.');
      return;
    }

    setEnviando(true);
    try {
      const credencial = await signInWithEmailAndPassword(auth, email.trim(), senha);
      await sincronizarPerfilUsuarioFirestore(credencial.user);
      navigate(rotaOrigem, { replace: true });
    } catch (err) {
      setErro(traduzirErroLoginFirebase(err));
      setEnviando(false);
    }
  };

  const solicitarRedefinicaoSenha = async () => {
    setErro(null);
    setAvisoRecuperacao(null);

    const emailLimpo = email.trim();
    if (!emailLimpo) {
      setErro('Informe seu e-mail acima para receber o link de redefinição de senha.');
      return;
    }

    if (!firebaseConfigurado || !auth) {
      setErro('Firebase não configurado. Verifique as variáveis VITE_FIREBASE_* no arquivo .env.');
      return;
    }

    setEnviandoReset(true);
    try {
      await sendPasswordResetEmail(auth, emailLimpo);
      setAvisoRecuperacao(
        'Se este e-mail estiver cadastrado, enviamos um link de redefinição de senha.'
      );
    } catch (err) {
      setErro(traduzirErroLoginFirebase(err));
    } finally {
      setEnviandoReset(false);
    }
  };

  return (
    <form onSubmit={enviarFormulario} className="sgdi-formulario-login">
      <div className="sgdi-campo-grupo">
        <Label htmlFor="signin-email">E-mail</Label>
        <Input
          id="signin-email"
          type="email"
          placeholder="seu.email@empresa.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="sgdi-campo-grupo">
        <div className="flex items-center justify-between">
          <Label htmlFor="signin-password">Senha</Label>
          <button
            type="button"
            className="sgdi-botao-link text-xs"
            onClick={solicitarRedefinicaoSenha}
            disabled={enviandoReset || enviando}
          >
            {enviandoReset ? 'Enviando…' : 'Esqueci minha senha'}
          </button>
        </div>
        <Input
          id="signin-password"
          type="password"
          placeholder="••••••••"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />
      </div>
      {erro && (
        <p className="sgdi-erro-form">{erro}</p>
      )}
      {avisoRecuperacao && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400">{avisoRecuperacao}</p>
      )}
      <Button type="submit" disabled={enviando}>
        {enviando ? (
          <>
            <IconLoader2 className="animate-spin" />
            Entrando…
          </>
        ) : (
          'Entrar →'
        )}
      </Button>
      <p className="sgdi-texto-troca-aba">
        Não tem conta?{' '}
        <button
          type="button"
          className="sgdi-botao-link"
          onClick={aoAlternarAba}
        >
          Ir para cadastro
        </button>
      </p>
    </form>
  );
}

export const SignInForm = FormularioLogin;
