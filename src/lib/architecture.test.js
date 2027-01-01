import { describeArchitecture } from './architecture';

test('architecture uses stored fields, family and sources only', () => {
  expect(describeArchitecture({ id: 'qwen/a', family: 'moe', confidence: 'high', architecture_specs: { disclosure: 'open_weight', num_hidden_layers: 32, num_local_experts: 8, source_url: 'https://example.test', fetched_at: '2026-01-01' } })).toMatchObject({ model_id: 'qwen/a', family: 'moe', disclosure: 'open_weight', confidence: 'high', source_url: 'https://example.test', verified_at: '2026-01-01', components: [{ id: 'num_hidden_layers', value: 32 }, { id: 'num_local_experts', value: 8 }], connections: [] });
});

test('architecture with no numeric design data returns no components and explains the gap', () => {
  expect(describeArchitecture({ id: 'x/y', architecture_specs: { disclosure: 'closed_undisclosed' } })).toMatchObject({ components: [], connections: [], text: ['The maker has not published the design details recorded here.'] });
});
