<p align="center">
  <img src="./logo.png" alt="llame logo" width="300" />
  <br />
  <!-- repo-tagline:start -->
  <strong>💬 Private AI chats in your browser 🔒</strong>
  <!-- repo-tagline:end -->
</p>

<p align="center">
  <a href="https://github.com/tsilva/llame/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/tsilva/llame/ci.yml?branch=main&amp;label=CI" alt="CI workflow status on main" /></a>
  <a href="https://github.com/tsilva/llame/actions/workflows/production-delivery.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/tsilva/llame/production-delivery.yml?branch=main&amp;label=Deploy" alt="Production delivery workflow status on main" /></a>
  <a href="https://github.com/tsilva/llame/blob/main/.github/workflows/ci.yml"><img src="https://img.shields.io/badge/Node.js%20tested-22-blue" alt="Tested with Node.js 22" /></a>
  <a href="https://github.com/tsilva/llame/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT license" /></a>
</p>

LLAME runs language and vision models in your browser with WebGPU. The model runs on your device, so you can chat without an API key or a hosted inference service.

## Try it

1. [Open LLAME](https://llame.tsilva.eu) in a browser with WebGPU support and select **Launch app**.
2. Ask a question with **SmolLM2 135M** for lightweight text chat (about 260 MB), or keep **Qwen3.5 0.8B** and select **Try a sample book page**.
3. Review the download estimate (about 1.1 GB for the default model) and select **Download and send**. Your reply appears as the model generates it. The browser can reuse saved model files on later visits.

Base models such as GPT-2 continue your prompt as plain text. Choose a chat model for a conversation.

Your browser stores conversations and uploaded images in IndexedDB. Clearing site data can remove them.

[Local setup, model verification and deployment](docs/development.md)

## License

[MIT](LICENSE)
