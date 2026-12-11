<div align="center">

# @idaria/plugin-llm-seibertgpt

### Run your idaria agents on SeibertGPT, hosted in the EU.

A signed idaria plugin that adds SeibertGPT as a provider you pick on the Providers page of idaria Admin. SeibertGPT is run by Seibert Group (Wiesbaden) and serves DeepSeek V4.1 Flash from a data center in Helsinki, so prompt data stays in the EU. A GDPR data processing agreement (AVV) is available. Declarative: no runtime code, the model list ships in the manifest.

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Built for idaria](https://img.shields.io/badge/built%20for-idaria-2496ED.svg)](https://github.com/byte5ai/idaria)
[![TypeScript](https://img.shields.io/badge/built%20with-TypeScript-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[**Main repo**](https://github.com/byte5ai/idaria) · [**Website**](https://idaria.ai) · [**idaria Hub**](https://hub.idaria.ai) · [**Models**](#models) · [**Install**](#install)

🇩🇪 Diese Anleitung gibt es auch [auf Deutsch](./README.de.md).

</div>

---

idaria is a self-hostable agentic OS: compose multi-agent teams from signed plugins, run them on your own machine, and get an auditable trail for every action. This plugin makes SeibertGPT one of the model providers those agents can run on. Main repo: [byte5ai/idaria](https://github.com/byte5ai/idaria). SeibertGPT API docs: [gpt.seibert.ai/api-doku](https://gpt.seibert.ai/api-doku).

## Models

SeibertGPT serves one model, DeepSeek V4.1 Flash, in several thinking variants. The variant is part of the model id, so each idaria class gets its own variant:

| Model id | Thinking | Class |
| --- | --- | --- |
| `deepseek-v41-flash-high` | high effort | frontier |
| `deepseek-v41-flash` | standard | balanced |
| `deepseek-v41-flash-fast` | off | fast |

Agents ask for a class (`fast`, `balanced`, `frontier`). idaria maps the class to the model, so an agent never hard-codes one. Once the API key is set, idaria reads the live list from `GET /v1/models` and classifies new generations by the same suffix rules. `-low` and `-max` are skipped on purpose. `-max` keeps a request slot busy for a long time, and on a one-slot plan every other agent waits for it.

## How it works in idaria

A model plugin (kind `model`); only the kernel's model gateway calls it. It is a declarative provider plugin, so it ships no runtime provider code. The idaria kernel reads the `llm_provider` block from `manifest.yaml` (id, base URL, models) when the plugin loads, before any agent activates, and registers it in the provider catalog. SeibertGPT speaks the OpenAI-compatible wire format, so idaria drives it through its built-in OpenAI-compatible adapter. The manifest flags the provider as EU-hosted, so the Providers page of idaria Admin shows the matching data-protection note.

## Install

1. Install from the [idaria Hub](https://hub.idaria.ai) in idaria Admin (Store, Upload), or drop the built ZIP in directly.
2. On the Providers page of idaria Admin, paste your SeibertGPT API key (`gpt_…`). idaria stores it encrypted in the vault under `provider:seibertgpt/api_key`.
3. Assign SeibertGPT and a model to an agent, one of its helpers, or the fact check.

## Before you go live

**Plan size.** The Standard plan allows one request at a time. An agent that fans out to helpers sends several, and the extra ones come back as `429 concurrency_limit`. idaria retries those, but turns get slow. For multi-agent setups pick Premium (2 parallel requests) or Professional (4).

**IP binding.** A key is bound to one client IP for a while. If your idaria instance leaves through more than one egress IP (several machines, a NAT pool), requests from the second IP fail with `403 ip_locked`. Give each instance its own key, or route it through one fixed IP.

**Context size.** Plans offer 350k to 1M tokens of context, but on every plan a new or long-idle session is rejected above 350k tokens (`cold_request_too_large`). That is why the manifest declares a 350k context window, whatever plan you book.

## Configuration

| Setup field | Required | Default | Notes |
| --- | :---: | --- | --- |
| `seibertgpt_base_url` | no | `https://api.gpt.seibert.ai/v1` | Point at a SeibertGPT-compatible gateway if you route through one. |

The key is set centrally on the Providers page, not per plugin, so the agent runtime reads it from the shared vault scope.

## Build from source

```bash
npm ci
npm run build     # tsc, emits dist/
npm test          # validates manifest.yaml against the kernel's invariants
npm run package   # → out/idaria-plugin-llm-seibertgpt-<version>.zip
```

`npm ci` is the whole setup: the types come from `@idaria/plugin-api` on npm, pinned exactly in `devDependencies`. That version is also the lower bound of `compat.core` in `manifest.yaml`; `npm run package` fails if they differ, so raise both together. `@idaria/plugin-api` and `@idaria/llm-provider` are provided by the idaria host at runtime (optional peer deps).

## License

[MIT](LICENSE), byte5 GmbH
