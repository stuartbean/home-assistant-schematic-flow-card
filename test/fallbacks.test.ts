// @vitest-environment node
import type { TemplateResult } from 'lit';
import { describe, expect, it } from 'vitest';

import { createCardModel } from '../src/card-model.js';
import { resolveFriendlyName } from '../src/flow-engine.js';
import { renderAnnotations, renderHeaderChips, renderPipes } from '../src/renderer.js';
import type { EntityDisplayInput, HomeAssistant, SchematicFlowCardConfig } from '../src/types.js';

const flow = 'sensor.flow';
const temp = 'sensor.temperature';
const pressure = 'sensor.pressure';
const hass: HomeAssistant = {
  states: {
    [flow]: { entity_id: flow, state: '50', attributes: { friendly_name: 'Flow', unit_of_measurement: 'L/min' } },
    [temp]: { entity_id: temp, state: 'unavailable', attributes: { unit_of_measurement: '°C' } },
    [pressure]: { entity_id: pressure, state: '10', attributes: {} },
  },
  callService: async () => undefined,
};
const handlers = { onMoreInfo: () => {}, onToggle: () => {} };
const config: SchematicFlowCardConfig = {
  type: 'custom:schematic-flow-card',
  canvas: { width: 600, height: 300 },
  nodes: { inlet: { x: 0, y: 0 }, outlet: { x: 300, y: 0, label: 'Outlet' } },
  pipes: [],
};

function chipBindings(chip: EntityDisplayInput): readonly unknown[] {
  const header = renderHeaderChips([chip], hass, handlers) as TemplateResult;
  const [chips] = header.values as [TemplateResult[]];
  return chips[0].values;
}

describe('display fallbacks', () => {
  it('uses the configured label, then friendly name, then entity ID, preserving an empty label', () => {
    expect(resolveFriendlyName({ entity: flow, label: 'Inlet' }, hass)).toBe('Inlet');
    expect(resolveFriendlyName({ entity: flow }, hass)).toBe('Flow');
    expect(resolveFriendlyName({ entity: temp }, hass)).toBe(temp);
    expect(resolveFriendlyName({ entity: flow, label: '' }, hass)).toBe('');
  });

  it('supplies the chip reading and unit, or a bare dash for unavailable or missing entities', () => {
    const cases: [EntityDisplayInput, string, string][] = [
      [flow, '50', ' L/min'],
      [{ entity: flow, unit: '' }, '50', ''],
      [temp, '—', ''],
      ['sensor.missing', '—', ''],
    ];
    for (const [chip, value, unit] of cases) {
      expect(chipBindings(chip)).toContainEqual(expect.objectContaining({ values: [value, unit] }));
    }
  });

  it('keeps the unit on an annotation when its reading is unavailable', () => {
    const annotations = renderAnnotations([{ entity: temp, at: [0, 0] }], hass);
    expect(Array.isArray(annotations) && annotations[0].values).toContain('— °C');
  });

  const stops = [{ at: 10, color: '#abcdef' }, { at: 50, color: '#123456' }];

  it('inherits pipe color from animation only when the color source is omitted', () => {
    const pipe = { from: 'inlet', to: 'outlet', animation: { entity: flow, max: 100 } };
    const pipes = [
      { ...pipe, id: 'inherited', color: { stops } },
      { ...pipe, id: 'explicit', color: { stops, entity: pressure } },
      { ...pipe, id: 'unavailable', color: { stops, entity: temp } },
    ];
    const model = createCardModel({ ...config, pipes }, () => hass);
    const [inherited, explicit, unavailable] = renderPipes(model.pipes, config.nodes, handlers);
    expect(inherited.values).toContainEqual(expect.stringContaining('stroke: #123456;'));
    expect(explicit.values).toContainEqual(expect.stringContaining('stroke: #abcdef;'));
    expect(unavailable.values).toContainEqual(expect.stringContaining('stroke: var(--primary-color);'));
  });

  it('inherits chip color from the displayed entity only when the color source is omitted', () => {
    expect(chipBindings({ entity: flow, color: { stops } })).toContain('--chip-accent: #123456;');
    expect(chipBindings({ entity: flow, color: { stops, entity: pressure } })).toContain('--chip-accent: #abcdef;');
    expect(chipBindings({ entity: flow, color: { stops, entity: temp } })).toContain('');
  });
});
