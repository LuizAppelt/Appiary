import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { Button } from '@/componentes/ui/botao-ui';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import { IconLoader2 } from '@tabler/icons-react';
import { auth, firebaseConfigurado } from '@/integracoes/firebase/cliente';
import { sincronizarPerfilUsuarioFirestore } from '@/lib/autenticacao/provedor-autenticacao';
import { SucessoCadastro } from './sucesso-cadastro';
import './formulario-cadastro.css';

interface PropsFormularioCadastro {
  aoAlternarAba: () => void;
}

function traduzirErroCadastroFirebase(err: unknown): string {
  const codigo = (err as { code?: string })?.code ?? '';
  switch (codigo) {
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Tente fazer login.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/operation-not-allowed':
      return 'Cadastro por e-mail/senha não está habilitado no projeto Firebase.';
    case 'auth/network-request-failed':
      return 'Falha de conexão com o servidor de autenticação.';
    default:
      return (err as { message?: string })?.message || 'Não foi possível criar a conta.';
  }
}

export function FormularioCadastro({ aoAlternarAba }: PropsFormularioCadastro) {
  const navigate = useNavigate();
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [emailSucesso, setEmailSucesso] = useState<string | null>(null);

  const enviarFormulario = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);

    if (!firebaseConfigurado || !auth) {
      setErro('Firebase não configurado. Verifique as variáveis VITE_FIREBASE_* no arquivo .env.');
      return;
    }

    setEnviando(true);
    try {
      const emailLimpo = email.trim();
      const nomeLimpo = nomeCompleto.trim() || emailLimpo.split('@')[0];

      const credencial = await createUserWithEmailAndPassword(auth, emailLimpo, senha);

      if (nomeLimpo) {
        try {
          await updateProfile(credencial.user, { displayName: nomeLimpo });
        } catch (errProfile) {
          console.warn('Aviso ao atualizar displayName no Firebase Auth:', errProfile);
        }
      }

      await sincronizarPerfilUsuarioFirestore(credencial.user, nomeLimpo);

      if (credencial.user) {
        navigate('/board', { replace: true });
        return;
      }

      setEmailSucesso(emailLimpo);
      setEnviando(false);
    } catch (err) {
      setErro(traduzirErroCadastroFirebase(err));
      setEnviando(false);
    }
  };

  if (emailSucesso) {
    return <SucessoCadastro email={emailSucesso} />;
  }

  return (
    <form onSubmit={enviarFormulario} className="sgdi-formulario-cadastro">
      <div className="sgdi-cadastro-campo-grupo">
        <Label htmlFor="signup-fullname">Nome completo</Label>
        <Input
          id="signup-fullname"
          type="text"
          placeholder="Seu Nome Completo"
          value={nomeCompleto}
          onChange={(e) => setNomeCompleto(e.target.value)}
          required
        />
      </div>
      <div className="sgdi-cadastro-campo-grupo">
        <Label htmlFor="signup-email">E-mail</Label>
        <Input
          id="signup-email"
          type="email"
          placeholder="seu.email@empresa.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="sgdi-cadastro-campo-grupo">
        <Label htmlFor="signup-password">Senha</Label>
        <Input
          id="signup-password"
          type="password"
          placeholder="••••••••"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />
      </div>
      {erro && (
        <p className="sgdi-cadastro-erro">{erro}</p>
      )}
      <Button type="submit" disabled={enviando}>
        {enviando ? (
          <>
            <IconLoader2 className="animate-spin" />
            Criando conta…
          </>
        ) : (
          'Criar conta →'
        )}
      </Button>
      <p className="sgdi-cadastro-rodape-texto">
        Já tem uma conta?{' '}
        <button
          type="button"
          className="sgdi-cadastro-link-botao"
          onClick={aoAlternarAba}
        >
          Ir para login
        </button>
      </p>
    </form>
  );
}

export const SignUpForm = FormularioCadastro;
