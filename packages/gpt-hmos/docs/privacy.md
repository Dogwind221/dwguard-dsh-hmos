# DwGuard HMOS privacy policy

Effective 15 December 2026 · Dogwind221

DwGuard HMOS runs as a local MCP server. It has no publisher-operated account service, analytics endpoint or hosted project database. The plugin does not send your project to Dogwind221. Which data leaves the computer depends on the client and tools you choose.

## Data used for each task

- The plugin resolves the project directory supplied by a trusted launcher or MCP client. Status checks, scans and workflow tools can read project names, source files, configuration, requirements, review notes, user preferences and existing evidence to report progress and assess delivery.
- Design and acceptance features can store user-provided references, feedback, decisions, file paths, hashes, timestamps and job records. These may identify contributors.
- DevEco operations can process build output, device identifiers, logs, file contents, visible screen text, screenshots and layout or accessibility trees. A screen or log can include personal information. Use a test profile, hide notifications and remove sensitive content before capture. Do not put credentials, personal records or signing secrets in prompts, examples or public reports.

## Recipients and controls

The local server returns requested results to the MCP client. The client may send prompts and tool results to its model provider. Starting DevEco Code can send project context to the model configured for that tool. Builds and device operations may access configured services, repositories or devices. Their operators manage that data under their own policies. Review your client permissions, project scripts and provider settings before enabling commands. Decline an action, disconnect the device, or disable the plugin to stop future use. People with access to the project, shared folders, backups or synchronized copies may see stored evidence.

## Retention and removal

When an MCP client supplies no workspace, the directory build can read a user-created UTF-8 file at `~/.dwguard-hmos/workspace.txt` containing the absolute project path. Sessions without a supplied workspace share that selection. The file remains on the computer until you edit or delete it. Remove it to clear that fallback.

Local task records, design data and evidence in the project's `.shared` directory persist until removed or replaced. There is no automatic expiry for that directory. Build tools can also keep outputs, temporary files, logs and caches outside it. Stop active jobs before removing data. Review files before deleting them, particularly if a DSH workflow uses the same directory. Uninstalling the plugin leaves project records in place. Remove copies in backups, source control and external services separately in accordance with those services’ controls.

## Support

Contact the maintainer through [GitHub Issues](https://github.com/Dogwind221/dwguard-gpt-hmos/issues). Issues are public and can remain visible until removed. Use only sanitized examples. Never post private evidence or personal identifiers.
