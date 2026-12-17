<p align="center">
  <img src="./logo.png" alt="llame logo" width="300" />
  <br />
  <!-- repo-tagline:start -->
  <strong>💬 Private AI chats in your browser 🔒</strong>
  <!-- repo-tagline:end -->
</p>

LLAME runs language and vision models in your browser with WebGPU. The model runs on your device, so you can chat without an API key or a hosted inference service.

## Try it

1. [Open LLAME](https://llame.tsilva.eu) in a browser with WebGPU support.
2. Select a verified chat model and wait for the model files to download from Hugging Face.
3. Ask a short question. When the reply appears, turn on the tokenization view to see how the model divides your text into tokens.

Base models such as GPT-2 continue your prompt as plain text. Choose a chat model for a conversation.

Your browser stores conversations and uploaded images in IndexedDB. Clearing site data can remove them.

[Local setup, model verification and deployment](docs/development.md)

## License

[MIT](LICENSE)
