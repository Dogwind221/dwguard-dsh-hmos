/**
 * DSH loader-facing configuration schema.
 *
 * The defaults and normalization live in dwguard-hmos-core's resolveOptions;
 * this schemastery schema only validates the dsh row's config block. The two
 * must stay in lockstep — tests/core-wiring.test.mjs asserts their defaults
 * resolve to the same options.
 *
 * @module dwguard-dsh-hmos/config
 */
import z from '@deepseek-ai/schemastery';
import { SCREEN_FAMILIES } from 'dwguard-hmos-core/model.js';
/** Loader-facing schema of the `dsh` row's `config` block. */
export const Config = z.object({
    /** Directory (relative to the workspace, or absolute) holding the shared protocol. */
    sharedDir: z.string().default('.shared'),
    /** Register the DwGuard team-policy system-prompt section. */
    promptSection: z.boolean().default(true),
    /** Register the three DwGuard skills. */
    installSkills: z.boolean().default(true),
    /** Minimum acceptance criteria required per dimension when a task pack is written. */
    minCriteriaPerDimension: z.number().default(1),
    /** Refuse a pre-review blocker that carries no attempted rebuttal. */
    requireRebuttalOnBlocker: z.boolean().default(true),
    /** Refuse to dispatch a task pack that has no passing pre-review. */
    requirePrereviewBeforeDispatch: z.boolean().default(true),
    /** Entries kept per knowledge topic before the append starts warning. */
    knowledgeMaxEntriesPerTopic: z.number().default(200),
    /** Local official-docs corpus for `dwguard_rules search` (absolute, or relative to the workspace). */
    docsDir: z.string().default(''),
    /** Minutes between shadow-review nudges while DevEco is coding. */
    shadowIntervalMinutes: z.number().default(10),
    /** Minutes without a delivery before `dwguard_status` reports a stalled round. */
    stallMinutes: z.number().default(30),
    /** Executor policy: `auto` = IDE-first, CLI only where it wins. */
    executor: z.string().default('auto'),
    /** `devecocli` binary; empty means `devecocli` on PATH. */
    devecocliPath: z.string().default(''),
    /** HarmonyOS SDK root for `api` lookups; empty means auto-detect (DEVECO_SDK_HOME etc.). */
    harmonySdkPath: z.string().default(''),
    /** `deveco` binary (DevEco Code CLI); empty means resolve from PATH / npm global. */
    devecoCodePath: z.string().default(''),
    /** Project root for DevEco Code CLI; empty means the session workspace. */
    codeProjectDir: z.string().default(''),
    /** Optional model (`provider/model`) for `deveco run`. */
    codeModel: z.string().default(''),
    /** Optional agent name for `deveco run`. */
    codeAgent: z.string().default(''),
    /** Pass `--auto` to `deveco run`; false (default) keeps interactive approval. */
    codeAuto: z.boolean().default(false),
    /** Hard timeout for one DevEco Code run, in minutes (1–240). */
    codeTimeoutMinutes: z.number().default(45),
    /** Host memory in GB; 0 means auto-detect (`os.totalmem()`), >0 overrides (CI/containers). */
    hostMemoryGb: z.number().default(0),
    /** Device mode: `auto` (by host memory) / `single` / `matrix`. */
    deviceMode: z.string().default('auto'),
    /** Below this host-memory threshold the policy forces single-device verification. */
    matrixMinMemoryGb: z.number().default(32),
    /** Screen families the matrix covers (phone / widefold / foldable / triplefold). */
    deviceMatrix: z.array(z.string()).default([...SCREEN_FAMILIES]),
    /** Per-dimension required families; empty/invalid entries fall back to the defaults. */
    matrixScope: z.any().default({}),
    /** Downgrade missing matrix families from gate error to warning. */
    allowMissingMatrixFamilies: z.boolean().default(false),
    /** Device pool entries `{ sn, family, apiLevel?, kind? }`. */
    devicePool: z.array(z.any()).default([]),
    /** Max concurrent devices; 0 = auto from host memory. */
    maxConcurrency: z.number().default(0),
    /** A lock older than this is treated as stale and stolen. */
    deviceLockTimeoutMs: z.number().default(600000),
    /** Design RAG (0.6.2): default result count. */
    designTopK: z.number().default(5),
    /** Chunk cap before the library warns about index size. */
    designMaxChunks: z.number().default(2000),
    /** `lexical` (deterministic BM25) or `hybrid` (reserved; falls back to lexical). */
    designRanker: z.string().default('lexical'),
    /** Cards per design brief handed to DevEco (0.6.2 P1). */
    designBriefCards: z.number().default(5),
    /** Brand cards force-injected into every brief (0.6.3 B). */
    designBrandCards: z.number().default(3),
    /** Principle cards injected into the brief's direction section (0.6.7). */
    designPrincipleCards: z.number().default(3),
    /** Hard stop: audits allowed in one round before the orchestrator must ask the user (0.6.3 C). */
    maxAuditRounds: z.number().default(5),
    maxAuditTokens: z.number().default(32000),
    /** Hard stop: design searches allowed in one round (0.6.3 C). */
    maxDesignSearches: z.number().default(12),
    /** 0.8.5: optional bearer token for the board route (empty = loopback-only). */
    boardToken: z.string().default(''),
    /** 0.8.6: rotate a background devecocli log above this size at job start. */
    maxDevecoLogBytes: z.number().default(10 * 1024 * 1024),
    /** 0.8.5: must+pass requires structured evidence/observation; self-report is an error. */
    strictEvidence: z.boolean().default(true),
    /** Max attempts for one harness step before a human decision (0.8.0). */
    harnessMaxRetries: z.number().default(3),
    /** Automatic fallback chain (0.8.0): MCP command, hdc and hvigor binaries. */
    devecoMcpCommand: z.string().default('deveco-mcp'),
    hdcPath: z.string().default('hdc'),
    hvigorPath: z.string().default('hvigorw'),
    /** Embedding wire protocol: `openai` (compatible /embeddings) or `dashscope` (native contents). */
    designEmbeddingProvider: z.string().default('openai'),
    /** OpenAI-compatible embedding endpoint for hybrid rerank (0.6.4); empty = lexical only. */
    designEmbeddingEndpoint: z.string().default(''),
    /** Embedding model name sent to the endpoint. */
    designEmbeddingModel: z.string().default('text-embedding-3-small'),
    designEmbeddingModelVersion: z.string().default(''),
    /** Env var holding the endpoint API key. */
    designEmbeddingApiKeyEnv: z.string().default('DWG_DESIGN_EMBEDDING_KEY'),
    /** Embedding request timeout (ms). */
    designEmbeddingTimeoutMs: z.number().default(8000),
    /** Semantic weight in the hybrid blend (0–1). */
    designEmbeddingWeight: z.number().default(0.35),
    /** Global directory for cross-project aesthetic templates (0.6.4); empty = ~/.dsh/dwguard/aesthetic-templates. */
    aestheticTemplatesDir: z.string().default(''),
    /** Global directory for design card packs (0.6.5); empty = ~/.dsh/dwguard/design-packs. */
    designPacksDir: z.string().default(''),
    /** Optional multimodal (CLIP-style) embedding endpoint (0.6.5); empty = off. */
    designClipEndpoint: z.string().default(''),
    designClipModel: z.string().default('clip-vit-base-patch32'),
    designClipModelVersion: z.string().default(''),
    /** Multimodal wire protocol: our custom contract or DashScope native contents API (0.6.6). */
    designClipProvider: z.string().default('custom'),
    designClipApiKeyEnv: z.string().default('DWG_DESIGN_CLIP_KEY'),
    designClipTimeoutMs: z.number().default(8000),
    designClipWeight: z.number().default(0.5),
    /** Exclude cards whose license is unknown from search results. */
    designLicenseRequired: z.boolean().default(true)
});
export { resolveOptions } from 'dwguard-hmos-core/config.js';
