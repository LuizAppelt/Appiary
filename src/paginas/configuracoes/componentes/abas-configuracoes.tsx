import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/componentes/ui/abas';
import { ProfileForm } from './formulario-perfil';
import { FormularioDadosPrestador } from './formulario-dados-prestador';
import { ChangePasswordForm } from './formulario-trocar-senha';
import { AbaIntegracoes } from './aba-integracoes';
import { ThemeToggle } from './alternador-tema';
import { DangerZone } from './zona-perigo';
import { Separator } from '@/componentes/ui/separador';

type ValorAba = 'profile' | 'integracoes' | 'general';

const abasValidas: ValorAba[] = ['profile', 'integracoes', 'general'];

function obterAbaDaUrl(search: string, hash: string): ValorAba {
  const params = new URLSearchParams(search);
  const abaQuery = params.get('aba') as ValorAba | null;
  if (abaQuery && abasValidas.includes(abaQuery)) {
    return abaQuery;
  }
  const valorHash = hash.replace('#', '') as ValorAba;
  return abasValidas.includes(valorHash) ? valorHash : 'profile';
}

export function AbasConfiguracoes() {
  const localizacao = useLocation();
  const [aba, setAba] = useState<ValorAba>(() =>
    obterAbaDaUrl(localizacao.search, localizacao.hash)
  );

  useEffect(() => {
    setAba(obterAbaDaUrl(localizacao.search, localizacao.hash));
  }, [localizacao.search, localizacao.hash]);

  const lidarComMudancaAba = (valor: string) => {
    const novaAba = valor as ValorAba;
    setAba(novaAba);
    window.history.replaceState(null, '', `${localizacao.pathname}#${novaAba}`);
  };

  return (
    <Tabs value={aba} onValueChange={lidarComMudancaAba}>
      <TabsList>
        <TabsTrigger value="profile">Perfil &amp; Prestador</TabsTrigger>
        <TabsTrigger value="integracoes">Integrações</TabsTrigger>
        <TabsTrigger value="general">Geral</TabsTrigger>
      </TabsList>

      <TabsContent value="profile" className="mt-6 space-y-6">
        <ProfileForm />
        <Separator />
        <FormularioDadosPrestador />
        <Separator />
        <ChangePasswordForm />
      </TabsContent>

      <TabsContent value="integracoes" className="mt-6 space-y-6">
        <AbaIntegracoes />
      </TabsContent>

      <TabsContent value="general" className="mt-6 space-y-6">
        <ThemeToggle />
        <DangerZone />
      </TabsContent>
    </Tabs>
  );
}

export const SettingsTabs = AbasConfiguracoes;




