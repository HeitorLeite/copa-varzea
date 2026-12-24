# Copa da Várzea

Site estático no GitHub Pages. Para testar, sirva a pasta por HTTP em localhost. A edição é feita em src/app.tsx. Compile com npx tsc src/app.tsx --jsx react --target es2020 --noCheck --outFile app.js (TypeScript 5.6+).

O anfitrião coordena votos por PeerJS e salva a última copa no navegador. Para retomar, abra o site no mesmo perfil e reconecte os convidados. O áudio precisa ser selecionado de novo. Use em grupos de confiança. Para atualizar a playlist, informe o Client ID público do Spotify e cadastre o endereço do site com a barra final como redirect.