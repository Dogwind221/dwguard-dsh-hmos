// Core uses boolean "required" flags on fields. JSON Schema moves them up one level.
export function schema(node) {
  const out = { ...node };
  // Several subcommands share op names (profile/list, baseline/list, template/list).
  if (Array.isArray(node.enum)) out.enum = [...new Set(node.enum)];
  if (typeof out.required === 'boolean') delete out.required;
  if (node.properties) {
    const entries = Object.entries(node.properties);
    const required = entries.filter(([, s]) => s.required === true).map(([name]) => name);
    if (required.length) out.required = [...new Set([...(out.required ?? []), ...required])];
    out.properties = Object.fromEntries(entries.map(([key, s]) => [key, schema(s)]));
  }
  if (node.items) out.items = schema(node.items);
  for (const key of ['oneOf', 'anyOf', 'allOf']) if (node[key]) out[key] = node[key].map(schema);
  return out;
}
export function parameters(properties) {
  return schema({ type: 'object', properties, additionalProperties: false });
}
