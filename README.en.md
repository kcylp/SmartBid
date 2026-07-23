# CITICHIC Bid Client

![CITICHIC Intelligent Equipment](client/assets/citic-logo-full.png)

A Windows 10/11 desktop application for AI-assisted bid document preparation, maintained by the Automation Technology Department of CITIC Heavy Industries Kaicheng Intelligent Equipment Co., Ltd. The developer identifier is `kcylp`.

Current version: `V1.0.0`
Release date: `2026-07-17`

## Capabilities

- Commercial bid and technical proposal workspaces with tender files, prior bids, company templates, and reference uploads.
- New-project facts take priority; prior bids are used only as structural and writing references.
- Direct Word `.docx` export for commercial bids and technical proposals.
- OpenAI-compatible, Anthropic-compatible, and custom gateway/model configurations.
- User-managed connections for DeepSeek, Qwen, Kimi, MiniMax, OpenAI, Anthropic, and other providers.
- Knowledge base, rejection-risk checks, duplicate checks, template management, and tender radar workflows.
- Windows installer and portable ZIP releases with online update checks through GitHub Releases.

## Requirements

- 64-bit Windows 10 or Windows 11
- 8 GB RAM or more recommended
- Network access to the AI provider configured by the user

## Download and Updates

Official builds are published at:

`https://github.com/kcylp/CITICHIC-Bid-Client/releases`

Release assets include the Windows installer, portable ZIP, `latest.yml`, and blockmap files required by the desktop updater.

No personal API keys are bundled. Each user configures their own endpoint, key, and model in the application settings.

## Development

```powershell
git clone https://github.com/kcylp/CITICHIC-Bid-Client.git
cd CITICHIC-Bid-Client\client
npm ci
npm run dev
```

Production checks and build:

```powershell
cd client
npm run build
npm run verify:no-private-ai-config
npm run verify:branding
npm run dist:win
```

Build artifacts are written to `client/release/`.

## Releasing

1. Update the version in `client/package.json`.
2. Run build, test, branding, and private-configuration checks.
3. Commit and push the source.
4. Create and push a `v*` tag, such as `v1.0.1`.
5. GitHub Actions builds the Windows EXE/ZIP and uploads the update metadata to the Release.

Do not commit API keys, user settings, tender documents, customer data, or internal documents.

## License and Acknowledgement

Licensed under the [GNU Affero General Public License v3.0](LICENSE). Copyright and maintenance details are in [NOTICE](NOTICE).

Special acknowledgement to the original project developers for their work on open-source bid tooling.
