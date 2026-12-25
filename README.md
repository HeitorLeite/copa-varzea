# Copa Musical

[Jogar no GitHub Pages](https://heitorleite.github.io/copa-varzea/) · [Baixar o código](https://github.com/HeitorLeite/copa-varzea/archive/refs/heads/main.zip)

Torneio de videoclipes para jogar em grupo ou sozinho. A publicação na raiz e o atalho /copa-musical/ levam à mesma aplicação.

## Início rápido

Use Node 22.14 ou superior e npm. No diretório do projeto, execute `npm install && npm run dev`. Abra http://localhost:3000. Para produção com servidor, use `npm run build` e `npm start`. As credenciais são opcionais.

1. Configure nome, cor, tamanho da chave e critério de desempate. Auto seleciona todas as entradas. Ao escolher um número menor, a seleção vem das primeiras posições após o sorteio. Desmarque o embaralhamento para respeitar a ordem da lista.
2. Em **Ver e editar playlist**, selecione uma música para conferir o vídeo e o refrão. Use **Trocar** para importar outro conjunto ou carregar os oito exemplos.
3. Crie a sala, compartilhe o código ou link, aguarde os participantes e inicie. O anfitrião também vota. Teclas 1 e 2 escolhem os lados. A escolha pode mudar enquanto houver votos pendentes.
4. A votação encerra com todos os presentes, pelo relógio ou pelo comando do anfitrião. Os votos já registrados continuam válidos após desconexão. Uma segunda igualdade na revanche de 15 segundos ou a ausência do voto de Minerva abre a decisão manual.
5. A última sala em andamento pode ser retomada no mesmo perfil do navegador. Uma nova sala substitui esse salvamento. Para transferir edições de músicas entre máquinas, exporte e importe o CSV.

## Playlist e vídeo

O catálogo em `src/catalog.json` guarda, por posição, ID do Spotify, título, artista, duração em segundos e ID do YouTube. As 128 posições correspondem à exportação da [playlist de origem](https://open.spotify.com/playlist/1W2H5h8wnTzA1VvW6OKilT). “Puxa o Lança” e “EXAGERADO” aparecem duas vezes cada, com IDs Spotify diferentes. Há 126 IDs de vídeo distintos. É uma cópia da seleção de dezembro de 2026. Atualizações posteriores exigem nova importação. A ordem das associações pode ser conferida no editor.

A reprodução usa apenas a [YouTube IFrame Player API](https://www.youtube.com/iframe_api), com controles nativos e duração completa. Sem extração de áudio, scraping ou armazenamento de mídia. O canal pode bloquear incorporação ou restringir reprodução em certas contas e regiões. Algumas gravações são visualizers ou faixas com capa. Nesse caso use **Trocar link/embed**. O refrão sugerido é uma estimativa de 30% entre 30 e 75 segundos, ou 45 segundos sem duração. Ajuste pelo relógio mm:ss ou por **Usar tempo atual**. Para liberação de som, alguns navegadores exigem interação em cada player.

A importação aceita CSV do Exportify, CSV da própria copa, ou uma linha por música em **Colar links**. Exemplo de linha completa abaixo.

```text
https://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI3 https://youtu.be/JGwWNGJdvx8 | Shape of You | Ed Sheeran | 01:10
```

Um link do Spotify fora do catálogo precisa de associação ao YouTube. Para novas listas, o anfitrião pode colar os links, escolher o resultado da busca opcional ou usar o botão que abre a pesquisa no YouTube.

## Dados e multiplayer

O navegador anfitrião mantém o estado e processa os votos em `src/engine.ts`. `src/live.ts` usa canais de dados WebRTC via PeerJS e sinalização pública do PeerServer. Abas do mesmo navegador podem se comunicar por BroadcastChannel. Não há contas, tabelas SQL, RLS nem dependência de Supabase. Os equivalentes de sala, músicas, participantes, confrontos e votos são os tipos Room, Track, Person, Match e Ballot.

O anfitrião precisa manter a aba ativa. A disponibilidade depende da sinalização e da rede dos participantes. Redes que bloqueiam WebRTC podem impedir a entrada. A sincronização usa eventos de reprodução e posição. Anúncios, restrições e latência de cada aparelho podem gerar diferenças. O modo independente dispensa esses comandos.

Os convidados recebem apenas a lista de quem votou e o próprio voto até a revelação. O navegador anfitrião recebe os votos individuais para contabilizar o placar e salvar a copa em localStorage. Use em grupos de confiança. Quem souber o código pode entrar. A solução não oferece sigilo contra inspeção pelo anfitrião. Os dados permanecem no navegador até serem substituídos ou removidos.

## APIs locais e publicação

Copie `.env.example` para `.env.local` se quiser usar os serviços. Reinicie o servidor após editar.

- `GET /api/spotify?url=...` usa Client Credentials e pagina a playlist. Permissões do aplicativo e do Spotify podem impedir o acesso. Nesse caso há o CSV.
- `POST /api/csv` recebe o CSV como texto bruto. O Pages usa o mesmo parser diretamente no navegador.
- `GET /api/youtube?q=...` usa YouTube Data API v3, filtra vídeos incorporáveis e mantém sugestões em memória por 24 horas. Confira o resultado antes de salvar. A associação salva fica no catálogo local do anfitrião.
- `GET /api/config` retorna apenas indicadores de disponibilidade. Não envie chaves privadas ao navegador. Para expor as rotas na internet, configure autenticação e limites de uso no servidor antes de habilitar credenciais.

O GitHub Pages serve arquivos estáticos. Os Route Handlers rodam no Next.js local ou em hospedagem Node separada. A lista incluída, a edição manual, o CSV e o multiplayer funcionam sem esse servidor. Para associar um servidor, configure NEXT_PUBLIC_API_ORIGIN ao gerar o estático e PAGES_ORIGIN no servidor.

`npm test` cobre torneios, importação, sigilo, temporização e desempates. `npm run typecheck` verifica os tipos. `npm run pages` compila a entrada React de `src/pages.tsx` e as mesmas telas do App Router para `out/` com esbuild e Tailwind. A opção `npm run pages -- --cdn` usa os pacotes de interface por CDN. Publique o conteúdo de out na raiz do Pages, incluindo .nojekyll e o atalho copa-musical. Para testes da exportação, use um servidor HTTP em localhost. O YouTube precisa de uma origem HTTP(S) válida.
