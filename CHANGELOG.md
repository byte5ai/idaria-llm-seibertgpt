# Changelog

## 0.4.0

- Breaking: needs idaria core 2.x. `compat.core` is now `>=2.0.0 <3.0` and the build uses `@idaria/plugin-api` 2.0.0 (exact devDependency). This follows kernel PR byte5ai/idaria#2978, which renamed the kernel's code names to the glossary as a hard cut; a kernel of the 2.x line refuses a package whose `compat.core` does not admit it. It replaces the `>=1.120.0 <2.0` bound named below, which was never released.
- Unchanged: `identity.kind` (already `model`, so the retired kind `extension` does not apply), the `llm_provider` block, models, credentials, behaviour. The manifest names no model role, so the renamed roles of `@idaria/llm-provider-api` 0.2.0 (`agent`, `helper`, `factCheck`) need no change here.

- Packaging: `npm run package` now runs `tsc` itself on an empty `dist/` (no `composite`, no build-info cache) and stops on type errors, so the ZIP can no longer miss a module or carry files of deleted sources (byte5ai/idaria-plugin-starter#15). `npm run build` beforehand is no longer needed. No version bump.
- Changed: builds against `@idaria/plugin-api` 1.120.0 from npm (exact devDependency, ADR 0405); no idaria checkout needed. `npm run package` fails if that version and the `compat.core` lower bound differ.
- Changed: `compat.core` is now `>=1.120.0 <2.0`, so the next release installs only on idaria core v0.271.1 or newer. idaria.byte5.net runs v0.267, so publish to the Hub only after its next deploy.
- Changed: the `package.json` inside the ZIP no longer carries `devDependencies` or `scripts` (ADR 0405 §7).
- Docs: README, manifest texts and comments use the words of the binding glossary of 2026-12-08 (`docs/terminology.md` in byte5ai/idaria): administrator, model, helper, fact check, agent runtime, kernel, idaria Admin, idaria Hub, model list. The manifest name is now "SeibertGPT Model Provider" (was "SeibertGPT LLM Provider"). Texts only; code names (`llm_provider`, the plugin id, `compat.core`) are unchanged. No version bump.

## 0.3.0

<!-- rebrand-keep:start -->
- Changed: the plugin id is now `@idaria/plugin-llm-seibertgpt` (was `@omadia/plugin-llm-seibertgpt`), following the product rename omadia -> idaria. Hard cut: no alias for the old id. Peer dependencies are `@idaria/plugin-api` and `@idaria/llm-provider`.
<!-- rebrand-keep:end -->
- Unchanged: `llm_provider` block, models, credentials, behaviour.

## 0.2.0

- Changed: `identity.kind` is now `model` (was `extension`). This is a model plugin; only the kernel's model gateway calls it (spec 2042, byte5ai/idaria#2053).
- Changed: `compat.core` is `>=1.78.0 <2.0` (the `model` kind needs a kernel that knows it).
- Added: `$config.<base_url_field>` in `permissions.network.outbound`, so an operator-set base URL host is allowed next to the literal default host(s).
- Unchanged: plugin id, `llm_provider` block, credentials.
