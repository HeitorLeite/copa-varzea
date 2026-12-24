# Copa da Várzea (primeira versão)

## Rodar localmente
1. No Supabase, crie um projeto, execute `supabase/schema.sql` no SQL Editor e ative Authentication > Anonymous sign-ins.
2. No painel do Spotify for Developers, crie um app e cadastre a Redirect URI `http://127.0.0.1:3000/`.
3. Copie `.env.example` para `.env.local` e preencha.
4. `npm install` e `npm run dev`, depois abra http://127.0.0.1:3000 (não use localhost).

## Publicar
Suba para o GitHub, importe na Vercel, cadastre as três variáveis e adicione a URL publicada (com `/` no final) às Redirect URIs.

## Como jogar
Importe a playlist, crie a sala, envie o convite, carregue os áudios que você tem autorização para usar e sorteie.
A importação fica vinculada ao navegador do apresentador (sessão anônima): limpar os dados perde o acesso.

## Ainda não implementado
Fase de grupos, Rei da Mesa, Batalha livre, áudio remoto sincronizado, chat, reações,
demais estatísticas, histórico, animações, atalhos, gestão de participantes, correção de resultados e testes automatizados.
