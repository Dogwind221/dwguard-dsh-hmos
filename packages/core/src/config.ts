import type { DeviceConfig } from './device.js';
import { resolveDevicePolicy } from './device.js';

/** Fully resolved options used by every tool. */
export interface Options {
  readonly sharedDir: string;
  readonly promptSection: boolean;
  readonly installSkills: boolean;
  readonly minCriteriaPerDimension: number;
  readonly requireRebuttalOnBlocker: boolean;
  readonly requirePrereviewBeforeDispatch: boolean;
  readonly knowledgeMaxEntriesPerTopic: number;
  /** Local official-docs corpus; empty means auto-detect. */
  readonly docsDir: string;
  /** Shadow-review nudge interval in minutes. */
  readonly shadowIntervalMinutes: number;
  /** Minutes without a delivery before the round is reported as stalled. */
  readonly stallMinutes: number;
  /** Executor policy: `auto` = IDE-first; `ide` / `cli` force one. */
  readonly executor: 'auto' | 'ide' | 'cli';
  /** `devecocli` binary; empty means resolve from PATH. */
  readonly devecocliPath: string;
  /** HarmonyOS SDK root; empty means auto-detect. */
  readonly harmonySdkPath: string;
  /** `deveco` binary (DevEco Code CLI); empty means resolve from PATH / npm global. */
  readonly devecoCodePath: string;
  /** Project root for DevEco Code CLI; empty means the session workspace. */
  readonly codeProjectDir: string;
  /** Optional model (`provider/model`) and agent for `deveco run`. */
  readonly codeModel: string;
  readonly codeAgent: string;
  /** Pass `--auto` to `deveco run`; false keeps interactive approval. */
  readonly codeAuto: boolean;
  /** Hard timeout for one DevEco Code run, in minutes. */
  readonly codeTimeoutMinutes: number;
  /** Effective device policy (host memory, mode, matrix scope, pool, lock timeout). */
  readonly device: DeviceConfig;
  /** Design RAG (0.6.2) settings. */
  readonly designTopK: number;
  readonly designMaxChunks: number;
  readonly designRanker: 'lexical' | 'hybrid';
  /** Cards included in `tasks/design-brief.md`. */
  readonly designBriefCards: number;
  /** Brand cards force-injected into every brief. */
  readonly designBrandCards: number;
  /** Principle cards injected into every brief. */
  readonly designPrincipleCards: number;
  /** Audit rounds allowed per round (hard stop). */
  readonly maxAuditRounds: number;
  readonly maxAuditTokens: number;
  /** Design searches allowed per round (hard stop). */
  readonly maxDesignSearches: number;
  /** 0.8.5: optional bearer token for the board route. */
  readonly boardToken: string;
  /** 0.8.6: rotate a background log above this size at job start. */
  readonly maxDevecoLogBytes: number;
  /** 0.8.5: strict evidence policy (default true). */
  readonly strictEvidence: boolean;
  /** Max attempts for one harness step before a human decision (0.8.0). */
  readonly harnessMaxRetries: number;
  /** MCP fallback command (empty = skip MCP tier). */
  readonly devecoMcpCommand: string;
  /** hdc binary for the hdc+hvigor fallback tier. */
  readonly hdcPath: string;
  /** hvigor binary for the hdc+hvigor fallback tier. */
  readonly hvigorPath: string;
  /** OpenAI-compatible embedding endpoint (empty = lexical only). */
  readonly designEmbeddingEndpoint: string;
  readonly designEmbeddingProvider: 'openai' | 'dashscope';
  readonly designEmbeddingModel: string;
  readonly designEmbeddingModelVersion: string;
  readonly designEmbeddingApiKeyEnv: string;
  readonly designEmbeddingTimeoutMs: number;
  readonly designEmbeddingWeight: number;
  /** Global directory for cross-project aesthetic templates (empty = default). */
  readonly aestheticTemplatesDir: string;
  /** Global directory for design card packs (empty = default). */
  readonly designPacksDir: string;
  readonly designClipEndpoint: string;
  readonly designClipModel: string;
  readonly designClipModelVersion: string;
  readonly designClipProvider: 'custom' | 'dashscope';
  readonly designClipApiKeyEnv: string;
  readonly designClipTimeoutMs: number;
  readonly designClipWeight: number;
  readonly designLicenseRequired: boolean;
}

const DEFAULTS: Options = {
  sharedDir: '.shared',
  promptSection: true,
  installSkills: true,
  minCriteriaPerDimension: 1,
  requireRebuttalOnBlocker: true,
  requirePrereviewBeforeDispatch: true,
  knowledgeMaxEntriesPerTopic: 200,
  docsDir: '',
  shadowIntervalMinutes: 10,
  stallMinutes: 30,
  executor: 'auto',
  devecocliPath: '',
  harmonySdkPath: '',
  devecoCodePath: '',
  codeProjectDir: '',
  codeModel: '',
  codeAgent: '',
  codeAuto: false,
  codeTimeoutMinutes: 45,
  device: resolveDevicePolicy({}),
  designTopK: 5,
  designMaxChunks: 2000,
  designRanker: 'lexical',
  designBriefCards: 5,
  designBrandCards: 3,
  designPrincipleCards: 3,
  maxAuditRounds: 5,
  maxAuditTokens: 32000,
  maxDesignSearches: 12,
  harnessMaxRetries: 3,
  boardToken: '',
  maxDevecoLogBytes: 10 * 1024 * 1024,
  strictEvidence: true,
  devecoMcpCommand: 'deveco-mcp',
  hdcPath: 'hdc',
  hvigorPath: 'hvigorw',
  designEmbeddingEndpoint: '',
  designEmbeddingProvider: 'openai',
  designEmbeddingModel: 'text-embedding-3-small',
  designEmbeddingModelVersion: '',
  designEmbeddingApiKeyEnv: 'DWG_DESIGN_EMBEDDING_KEY',
  designEmbeddingTimeoutMs: 8000,
  designEmbeddingWeight: 0.35,
  aestheticTemplatesDir: '',
  designPacksDir: '',
  designClipEndpoint: '',
  designClipModel: 'clip-vit-base-patch32',
  designClipModelVersion: '',
  designClipProvider: 'custom',
  designClipApiKeyEnv: 'DWG_DESIGN_CLIP_KEY',
  designClipTimeoutMs: 8000,
  designClipWeight: 0.5,
  designLicenseRequired: true
};

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function positiveInt(value: unknown, fallback: number, min: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.trunc(value));
}

function str(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function fraction(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/**
 * Normalize whatever the loader passed into complete options.
 * @param raw - the row's config value (possibly `undefined`).
 * @returns options with every default applied.
 */
export function resolveOptions(raw: unknown): Options {
  const input = (raw ?? {}) as Record<string, unknown>;
  return {
    sharedDir: str(input['sharedDir'], DEFAULTS.sharedDir),
    promptSection: bool(input['promptSection'], DEFAULTS.promptSection),
    installSkills: bool(input['installSkills'], DEFAULTS.installSkills),
    minCriteriaPerDimension: positiveInt(input['minCriteriaPerDimension'], DEFAULTS.minCriteriaPerDimension, 1),
    requireRebuttalOnBlocker: bool(input['requireRebuttalOnBlocker'], DEFAULTS.requireRebuttalOnBlocker),
    requirePrereviewBeforeDispatch: bool(input['requirePrereviewBeforeDispatch'], DEFAULTS.requirePrereviewBeforeDispatch),
    knowledgeMaxEntriesPerTopic: positiveInt(input['knowledgeMaxEntriesPerTopic'], DEFAULTS.knowledgeMaxEntriesPerTopic, 1),
    docsDir: typeof input['docsDir'] === 'string' ? input['docsDir'].trim() : DEFAULTS.docsDir,
    shadowIntervalMinutes: positiveInt(input['shadowIntervalMinutes'], DEFAULTS.shadowIntervalMinutes, 1),
    stallMinutes: positiveInt(input['stallMinutes'], DEFAULTS.stallMinutes, 1),
    executor: input['executor'] === 'ide' || input['executor'] === 'cli' ? input['executor'] : 'auto',
    devecocliPath: typeof input['devecocliPath'] === 'string' ? input['devecocliPath'].trim() : DEFAULTS.devecocliPath,
    harmonySdkPath:
      typeof input['harmonySdkPath'] === 'string' ? input['harmonySdkPath'].trim() : DEFAULTS.harmonySdkPath,
    devecoCodePath:
      typeof input['devecoCodePath'] === 'string' ? input['devecoCodePath'].trim() : DEFAULTS.devecoCodePath,
    codeProjectDir:
      typeof input['codeProjectDir'] === 'string' ? input['codeProjectDir'].trim() : DEFAULTS.codeProjectDir,
    codeModel: typeof input['codeModel'] === 'string' ? input['codeModel'].trim() : DEFAULTS.codeModel,
    codeAgent: typeof input['codeAgent'] === 'string' ? input['codeAgent'].trim() : DEFAULTS.codeAgent,
    codeAuto: bool(input['codeAuto'], DEFAULTS.codeAuto),
    codeTimeoutMinutes: Math.min(
      240,
      positiveInt(input['codeTimeoutMinutes'], DEFAULTS.codeTimeoutMinutes, 1)
    ),
    device: resolveDevicePolicy({
      hostMemoryGb: input['hostMemoryGb'],
      deviceMode: input['deviceMode'],
      matrixMinMemoryGb: input['matrixMinMemoryGb'],
      deviceMatrix: input['deviceMatrix'],
      matrixScope: input['matrixScope'],
      allowMissingMatrixFamilies: input['allowMissingMatrixFamilies'],
      devicePool: input['devicePool'],
      maxConcurrency: input['maxConcurrency'],
      deviceLockTimeoutMs: input['deviceLockTimeoutMs']
    }),
    designTopK: positiveInt(input['designTopK'], DEFAULTS.designTopK, 1),
    designMaxChunks: positiveInt(input['designMaxChunks'], DEFAULTS.designMaxChunks, 1),
    designRanker: input['designRanker'] === 'hybrid' ? 'hybrid' : 'lexical',
    designBriefCards: positiveInt(input['designBriefCards'], DEFAULTS.designBriefCards, 1),
    designBrandCards: positiveInt(input['designBrandCards'], DEFAULTS.designBrandCards, 0),
    designPrincipleCards: positiveInt(input['designPrincipleCards'], DEFAULTS.designPrincipleCards, 0),
    maxAuditTokens: positiveInt(input['maxAuditTokens'], DEFAULTS.maxAuditTokens, 1),
    maxAuditRounds: positiveInt(input['maxAuditRounds'], DEFAULTS.maxAuditRounds, 1),
    maxDesignSearches: positiveInt(input['maxDesignSearches'], DEFAULTS.maxDesignSearches, 1),
    harnessMaxRetries: positiveInt(input['harnessMaxRetries'], DEFAULTS.harnessMaxRetries, 1),
    boardToken: str(input['boardToken'], DEFAULTS.boardToken),
    maxDevecoLogBytes: positiveInt(input['maxDevecoLogBytes'], DEFAULTS.maxDevecoLogBytes, 1024),
    strictEvidence: input['strictEvidence'] === false ? false : true,
    devecoMcpCommand: str(input['devecoMcpCommand'], DEFAULTS.devecoMcpCommand),
    hdcPath: str(input['hdcPath'], DEFAULTS.hdcPath),
    hvigorPath: str(input['hvigorPath'], DEFAULTS.hvigorPath),
    designEmbeddingEndpoint: typeof input['designEmbeddingEndpoint'] === 'string' ? input['designEmbeddingEndpoint'].trim() : DEFAULTS.designEmbeddingEndpoint,
    designEmbeddingProvider: input['designEmbeddingProvider'] === 'dashscope' ? 'dashscope' : DEFAULTS.designEmbeddingProvider,
    designEmbeddingModel: str(input['designEmbeddingModel'], DEFAULTS.designEmbeddingModel),
    designEmbeddingModelVersion: str(input['designEmbeddingModelVersion'], DEFAULTS.designEmbeddingModelVersion),
    designEmbeddingApiKeyEnv: str(input['designEmbeddingApiKeyEnv'], DEFAULTS.designEmbeddingApiKeyEnv),
    designEmbeddingTimeoutMs: positiveInt(input['designEmbeddingTimeoutMs'], DEFAULTS.designEmbeddingTimeoutMs, 1000),
    designEmbeddingWeight: fraction(input['designEmbeddingWeight'], DEFAULTS.designEmbeddingWeight),
    aestheticTemplatesDir:
      typeof input['aestheticTemplatesDir'] === 'string'
        ? input['aestheticTemplatesDir'].trim()
        : DEFAULTS.aestheticTemplatesDir,
    designPacksDir:
      typeof input['designPacksDir'] === 'string' ? input['designPacksDir'].trim() : DEFAULTS.designPacksDir,
    designClipEndpoint:
      typeof input['designClipEndpoint'] === 'string' ? input['designClipEndpoint'].trim() : DEFAULTS.designClipEndpoint,
    designClipModel: str(input['designClipModel'], DEFAULTS.designClipModel),
    designClipModelVersion: str(input['designClipModelVersion'], DEFAULTS.designClipModelVersion),
    designClipProvider: input['designClipProvider'] === 'dashscope' ? 'dashscope' : DEFAULTS.designClipProvider,
    designClipApiKeyEnv: str(input['designClipApiKeyEnv'], DEFAULTS.designClipApiKeyEnv),
    designClipTimeoutMs: positiveInt(input['designClipTimeoutMs'], DEFAULTS.designClipTimeoutMs, 1000),
    designClipWeight: fraction(input['designClipWeight'], DEFAULTS.designClipWeight),
    designLicenseRequired: bool(input['designLicenseRequired'], DEFAULTS.designLicenseRequired)
  };
}
