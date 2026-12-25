/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'ui-cannot-skip-gateway',
      comment: 'UI layer must talk to gateway / shared helpers, never tools or engine directly.',
      severity: 'error',
      from: { path: '^(src/ai/ui|src/renderer)' },
      to: { path: '^src/ai/(tools|engine)' },
    },
    {
      name: 'gateway-cannot-depend-on-ui',
      severity: 'error',
      from: { path: '^src/ai/gateway' },
      to: { path: '^(src/ai/ui|src/renderer)' },
    },
    {
      name: 'tools-are-pure-capabilities',
      comment: 'Tools must not import ui, gateway, or engine.',
      severity: 'error',
      from: { path: '^src/ai/tools' },
      to: { path: '^(src/ai/ui|src/ai/gateway|src/ai/engine|src/renderer)' },
    },
    {
      name: 'engine-is-leaf-layer',
      comment: 'Engine wraps local binaries only and must not import upper layers.',
      severity: 'error',
      from: { path: '^src/ai/engine' },
      to: { path: '^(src/ai/ui|src/ai/gateway|src/ai/tools|src/renderer)' },
    },
    {
      name: 'shared-stays-shared',
      severity: 'error',
      from: { path: '^src/shared' },
      to: { path: '^(src/ai|src/main|src/renderer)' },
    },
    {
      name: 'no-circular-ai',
      severity: 'error',
      from: { path: '^src/ai' },
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
  },
};
