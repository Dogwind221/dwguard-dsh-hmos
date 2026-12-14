// The caller supplies the workspace. Hosts keep their own session and UI services.
export interface ToolRunContext { readonly signal: AbortSignal }
export interface HostServices {
  workspace(exec: ToolRunContext, tool: string): string | Promise<string>;
  captureUiTree?(exec: ToolRunContext): Promise<string | null>;
}

/** One model-facing content block. */
export interface ContentBlock {
  readonly type: 'text';
  readonly text: string;
}

/** Loose JSON-Schema node accepted by the tool registry. */
export type JsonSchemaNode = Record<string, unknown>;

/** Canonical output declaration: schema plus model-facing rendering. */
export interface ToolOutput<R> {
  readonly schema: JsonSchemaNode;
  render(args: unknown, value: R): ContentBlock[];
}

/** Pure presentation projection for one pending call. */
export interface ToolCallView {
  readonly card: 'generic';
  readonly title: string;
  readonly kind: string;
  readonly rawInput?: unknown;
}

/** A complete tool definition. */
export interface ToolDefinition<A, R> {
  readonly name: string;
  readonly description: string;
  readonly parameters: Record<string, JsonSchemaNode>;
  readonly output: ToolOutput<R>;
  execute(args: A, exec: ToolRunContext): Promise<R>;
  readonly timeoutMs?: number;
  presentCall?(args: A): ToolCallView | undefined;
  isConcurrencySafe?(args: A): boolean;
}

