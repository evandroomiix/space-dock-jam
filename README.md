# 🚀 Space Dock Jam

Um jogo de puzzle espacial inspirado em jogos de estacionamento e embarque — **100% justo, sem anúncios e com todas as fases verificadas matematicamente para terem solução**.

## ✨ Diferenciais
- **Física e colisão transparentes:** Nenhuma nave trava sem motivo. Se a pista na direção da seta estiver livre até a borda, ela decola.
- **Zero anúncios:** Botões de **Desfazer**, **Dica (com solver BFS real)** e **Reiniciar** totalmente gratuitos.
- **Campanha + Modo Infinito:** 10 fases iniciais progressivas e geração procedural garantida após a fase 10.
- **Áudio sintetizado:** Efeitos sonoros via Web Audio API (sem arquivos pesados).

## 🛠️ Rodar localmente
```bash
npm install
npm run dev
```

## 🌐 Hospedar no GitHub Pages
Este projeto já vem configurado com **GitHub Actions** (`.github/workflows/deploy.yml`) e `base: './'` no `vite.config.ts`:
1. Crie um repositório no GitHub (ex: `space-dock-jam`).
2. Conecte e envie seu código:
   ```bash
   git remote add origin https://github.com/SEU_USUARIO/space-dock-jam.git
   git branch -M main
   git push -u origin main
   ```
3. No GitHub, vá em **Settings → Pages → Build and deployment → Source** e selecione **GitHub Actions**.
4. Pronto! Em ~1 minuto seu jogo estará online para jogar no PC ou celular.
