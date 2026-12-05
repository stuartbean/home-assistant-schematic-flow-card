import { getEntity, UNAVAILABLE_STATES } from './flow-engine.js';
import { resolveTemplate } from './template-results.js';
import type { HomeAssistant } from './types.js';

type GetHass = () => HomeAssistant | undefined;

export interface Entity {
  readonly id: string | undefined;
  readonly state: string | undefined;
  readonly available: boolean | undefined;
  readonly unit: string | undefined;
  readonly friendlyName: string | undefined;
  readonly icon: string | undefined;
}

export interface ValueEntity<TValue> extends Entity {
  readonly value: TValue;
}

interface EntityConfig {
  entity?: string;
  friendlyName?: string;
  unit?: string;
  icon?: string;
}

interface EntityValueConfig<T = string> extends EntityConfig {
  value?: T;
}

export function createTemplateResolver(getHass: GetHass) {
  return (value?: string): string | undefined => resolveTemplate(value, getHass()) ?? undefined;
}

class BaseEntity implements Entity {
  protected readonly resolveTemplate: (value?: string) => string | undefined;

  constructor(
    private readonly config: EntityConfig,
    private readonly getHass: GetHass,
  ) {
    this.resolveTemplate = createTemplateResolver(getHass);
  }

  get id() { return this.config.entity; }
  protected get haEntity() { return getEntity(this.getHass(), this.id); }
  get state() { return this.haEntity?.state; }
  get available(): boolean | undefined {
    if (this.id == null) return undefined;
    const state = this.state;
    return state !== undefined && !UNAVAILABLE_STATES.has(state);
  }
  get unit() { return this.resolveTemplate(this.config.unit) ?? this.haEntity?.attributes.unit_of_measurement; }
  get friendlyName() { return this.resolveTemplate(this.config.friendlyName) ?? this.haEntity?.attributes.friendly_name; }
  get icon() { return this.resolveTemplate(this.config.icon) ?? this.haEntity?.attributes.icon; }
}

class StringValueEntity extends BaseEntity implements ValueEntity<string | undefined> {
  constructor(private readonly valueConfig: EntityValueConfig, getHass: GetHass) {
    super(valueConfig, getHass);
  }

  get value() {
    if (this.valueConfig.value != null) return this.resolveTemplate(this.valueConfig.value);
    return this.state;
  }
}

class NumberValueEntity extends BaseEntity implements ValueEntity<number | null | undefined> {
  constructor(private readonly valueConfig: EntityValueConfig, getHass: GetHass) {
    super(valueConfig, getHass);
  }

  get value(): number | null | undefined {
    const configured = this.valueConfig.value;
    const hasOverride = Boolean(configured?.trim());
    if (this.id == null && !hasOverride) return undefined;
    const raw = hasOverride
      ? this.resolveTemplate(configured)
      : this.state;
    if (!raw?.trim()) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
}

class BooleanValueEntity extends BaseEntity implements ValueEntity<boolean | undefined> {
  constructor(private readonly valueConfig: EntityValueConfig<string | boolean>, getHass: GetHass) {
    super(valueConfig, getHass);
  }

  get value(): boolean | undefined {
    const configured = this.valueConfig.value;
    if (typeof configured === 'boolean') return configured;
    const raw = configured == null ? this.state : this.resolveTemplate(configured);
    const normalized = raw?.trim().toLowerCase() ?? '';
    if (['true', 'yes', 'on', 'enable', '1'].includes(normalized)) return true;
    if (['false', 'no', 'off', 'disable', '0'].includes(normalized)) return false;
    return undefined;
  }
}

export function createEntity(config: EntityConfig, getHass: GetHass): Entity {
  return new BaseEntity(config, getHass);
}

export function createStringValueEntity(config: EntityValueConfig, getHass: GetHass): ValueEntity<string | undefined> {
  return new StringValueEntity(config, getHass);
}

export function createNumberValueEntity(config: EntityValueConfig, getHass: GetHass): ValueEntity<number | null | undefined> {
  return new NumberValueEntity(config, getHass);
}

export function createBooleanValueEntity(config: EntityValueConfig<string | boolean>, getHass: GetHass): ValueEntity<boolean | undefined> {
  return new BooleanValueEntity(config, getHass);
}
