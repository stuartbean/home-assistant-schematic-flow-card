// @vitest-environment node
import type { TemplateResult } from 'lit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('literal display values', () => {
  let header: TemplateResult;
  let chip: TemplateResult;
  let node: TemplateResult;

  beforeAll(async () => {
    // The card announces itself to the HA card picker when its module loads.
    vi.stubGlobal('window', { customCards: [] });
    const { SchematicFlowCard: Card } = await import('../src/schematic-flow-card.js');
    const card = new Card();
    const entity = 'sensor.boiler_mode';
    card.hass = {
      states: { [entity]: { entity_id: entity, state: 'heating', attributes: {} } },
      callService: async () => undefined,
    };
    card.setConfig({
      type: 'custom:schematic-flow-card',
      title: 'Plant room',
      subtitle: 'Ground floor',
      canvas: { width: 600, height: 300 },
      header_chips: [{ entity, label: 'Operating mode', icon: 'mdi:fire' }],
      nodes: {
        boiler: {
          x: 0, y: 0, label: 'Main boiler', icon: 'mdi:water-boiler',
          labels: [entity], control: { entity: 'switch.pump', label: 'Pump override' },
        },
      },
      pipes: [],
    });

    const [cardHeader, chips, , , diagram] = card.render().values as
      [TemplateResult, TemplateResult, number, number, TemplateResult];
    header = cardHeader;
    [chip] = chips.values[0] as TemplateResult[];
    [node] = diagram.values[1] as TemplateResult[];
  });

  afterAll(() => vi.unstubAllGlobals());

  it('supplies the configured title and subtitle in order', () => {
    expect(header.values).toMatchObject([
      { values: ['Plant room'] },
      { values: ['Ground floor'] },
    ]);
  });

  it('supplies the chip label, icon and text state', () => {
    expect(chip.values).toContain('Operating mode');
    expect(chip.values).toContainEqual(expect.objectContaining({ values: ['mdi:fire'] }));
    expect(chip.values).toContainEqual(expect.objectContaining({ values: ['heating', ''] }));
  });

  it('supplies the node label, icon, text reading and control caption', () => {
    expect(node.values).toContain('Main boiler');
    expect(node.values).toContainEqual(expect.objectContaining({
      values: expect.arrayContaining(['mdi:water-boiler']),
    }));
    const [readings, control] = node.values.slice(-2) as [TemplateResult[], TemplateResult];
    expect(readings[0].values).toContain('heating');
    expect(control.values).toContainEqual(expect.objectContaining({ values: ['Pump override'] }));
  });
});
