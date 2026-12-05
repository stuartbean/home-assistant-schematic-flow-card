import {
  ANIMATION_MAX_DURATION_S, ANIMATION_MIN_DURATION_S, expandEntityDisplay, expandPipeLabel,
  BUILT_IN_SCALES, mixColors,
} from './flow-engine.js';
import { createEntity, createNumberValueEntity, createStringValueEntity, createTemplateResolver, type Entity, type ValueEntity } from './entity-model.js';
import type {
  AnimationBinding, ColorBinding, ColorStop, EntityDisplayInput, GateConfig, HomeAssistant, LabelPosition,
  NodeControlInput, PipeLabelInput,
} from './types.js';

export interface EntityCardModel<TEntity extends Entity | undefined = Entity> {
  readonly entity: TEntity;
}

export class Animation implements EntityCardModel<ValueEntity<number | null | undefined>> {
  constructor(
    readonly entity: ValueEntity<number | null | undefined>,
    readonly min: number | undefined,
    readonly max: number,
  ) {}

  get duration() {
    const value = this.entity.value;
    const min = this.min ?? 0;
    if (value == null || value <= min || this.max <= min) return null;

    const fraction = (Math.min(value, this.max) - min) / (this.max - min);
    return ANIMATION_MAX_DURATION_S - fraction * (ANIMATION_MAX_DURATION_S - ANIMATION_MIN_DURATION_S);
  }
}

export class Color implements EntityCardModel<ValueEntity<number | null | undefined> | undefined> {
  constructor(
    readonly scale: ColorStop[],
    readonly entity: ValueEntity<number | null | undefined> | undefined,
    readonly stops?: ColorStop[],
  ) {}

  get currentCssColor(): string | null {
    return this.getCssColor(this.entity?.value);
  }

  getCssColor(value?: number | null): string | null {
    const scale = this.scale;
    if (value == null) return null;

    const first = scale[0]!;
    const last = scale[scale.length - 1]!;
    if (value <= first.at) return first.color;
    if (value >= last.at) return last.color;

    for (let i = 1; i < scale.length; i++) {
      const lower = scale[i - 1]!;
      const upper = scale[i]!;
      if (value >= lower.at && value <= upper.at) {
        const fraction = (value - lower.at) / (upper.at - lower.at);
        return mixColors(lower.color, upper.color, fraction);
      }
    }
    return last.color;
  }
}

export interface Label extends EntityCardModel<ValueEntity<string | undefined>> {
  color?: Color;
}

export interface PositionedLabel extends Label {
  position?: LabelPosition;
  offset?: number;
}

export interface Gate extends EntityCardModel {
  active_states?: string[];
}

export interface Control extends EntityCardModel {
  label?: string;
}

export function createComponentFactories(getHass: () => HomeAssistant | undefined) {
  const resolveTemplate = createTemplateResolver(getHass);

  function buildAnimation(binding?: AnimationBinding): Animation | undefined {
    if (!binding) return undefined;
    return new Animation(createNumberValueEntity(binding, getHass), binding.min, binding.max);
  }

  function buildColor(binding?: ColorBinding): Color | undefined {
    if (!binding) return undefined;
    const stops = binding.stops?.length ? binding.stops : undefined;
    const name = binding.scale === 'auto' || binding.scale === undefined ? 'temperature' : binding.scale;
    const scale = stops ?? BUILT_IN_SCALES[name];
    if (!scale?.length) return undefined;

    const entity = binding.entity?.trim() || binding.value?.trim()
      ? createNumberValueEntity(binding, getHass)
      : undefined;
    return new Color(scale, entity, stops);
  }

  function buildLabel(input: EntityDisplayInput): Label {
    const binding = expandEntityDisplay(input);
    return {
      entity: createStringValueEntity({
        entity: binding.entity,
        value: binding.value,
        friendlyName: binding.label,
        unit: binding.unit,
        icon: binding.icon,
      }, getHass),
      color: buildColor(binding.color),
    };
  }

  function buildPositionedLabel(input: PipeLabelInput): PositionedLabel {
    const binding = expandPipeLabel(input);
    return { ...buildLabel(binding), position: binding.position, offset: binding.offset };
  }

  function buildGate(input?: GateConfig): Gate | undefined {
    if (input === undefined) return undefined;
    const gate = typeof input === 'string' ? { entity: input } : input;
    return { entity: createEntity({ entity: gate.entity }, getHass), active_states: gate.active_states };
  }

  function buildControl(input?: NodeControlInput): Control | undefined {
    if (input === undefined) return undefined;
    const control = typeof input === 'string' ? { entity: input } : input;
    return {
      entity: createEntity({ entity: control.entity }, getHass),
      get label() { return resolveTemplate(control.label); },
    };
  }

  return { resolveTemplate, buildAnimation, buildColor, buildLabel, buildPositionedLabel, buildGate, buildControl };
}
