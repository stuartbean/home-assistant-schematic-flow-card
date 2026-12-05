import {
  createComponentFactories, type Animation, type Color, type Control,
  type Gate, type Label, type PositionedLabel,
} from './component-factories.js';
import type {
  Anchor, AnnotationConfig, CanvasConfig, HeaderChipConfig, HomeAssistant, NodeConfig, NodeKind,
  PipeConfig, Point, SchematicFlowCardConfig,
} from './types.js';

export { Animation, Color } from './component-factories.js';
export type { Control, EntityCardModel, Gate, Label, PositionedLabel } from './component-factories.js';

export interface Pipe {
  id: string;
  from: string;
  to: string;
  waypoints?: Point[];
  from_anchor?: Anchor;
  to_anchor?: Anchor;
  from_offset?: Point;
  to_offset?: Point;
  animation?: Animation;
  color?: Color;
  gated_by?: Gate;
  labels?: PositionedLabel[];
}

export interface DiagramNode {
  x: number;
  y: number;
  width?: number;
  height?: number;
  kind?: NodeKind;
  label?: string;
  icon?: string;
  primary_entity?: string;
  color?: Color;
  labels?: Label[];
  control?: Control;
}

export interface HeaderChip extends Label {
  hide_value?: boolean;
}

export interface Annotation extends Label {
  at: Point;
}

export interface CardModel {
  canvas: CanvasConfig;
  title?: string;
  subtitle?: string;
  header_chips?: HeaderChip[];
  nodes: Record<string, DiagramNode>;
  pipes: Pipe[];
  annotations?: Annotation[];
}

export function createCardModel(config: SchematicFlowCardConfig, getHass: () => HomeAssistant | undefined): CardModel {
  const { resolveTemplate, buildAnimation, buildColor, buildLabel, buildPositionedLabel, buildGate, buildControl } =
    createComponentFactories(getHass);

  function buildPipe(binding: PipeConfig): Pipe {
    return {
      id: binding.id,
      from: binding.from,
      to: binding.to,
      waypoints: binding.waypoints,
      from_anchor: binding.from_anchor,
      to_anchor: binding.to_anchor,
      from_offset: binding.from_offset,
      to_offset: binding.to_offset,
      animation: buildAnimation(binding.animation),
      color: buildColor(binding.color),
      labels: binding.labels?.map(buildPositionedLabel),
      gated_by: buildGate(binding.gated_by),
    };
  }

  function buildNode(binding: NodeConfig): DiagramNode {
    return {
      x: binding.x,
      y: binding.y,
      width: binding.width,
      height: binding.height,
      kind: binding.kind,
      primary_entity: binding.primary_entity,
      get label() { return resolveTemplate(binding.label); },
      get icon() { return resolveTemplate(binding.icon); },
      labels: binding.labels?.map(buildLabel),
      color: buildColor(binding.color),
      control: buildControl(binding.control),
    };
  }

  function buildHeaderChip(input: string | HeaderChipConfig): HeaderChip {
    const chip = typeof input === 'string' ? { entity: input } : input;
    return Object.assign(buildLabel(chip), { hide_value: chip.hide_value });
  }

  function buildAnnotation(binding: AnnotationConfig): Annotation {
    return Object.assign(buildLabel(binding), { at: binding.at });
  }

  return {
    canvas: config.canvas,
    get title() { return resolveTemplate(config.title); },
    get subtitle() { return resolveTemplate(config.subtitle); },
    header_chips: config.header_chips?.map(buildHeaderChip),
    nodes: Object.fromEntries(Object.entries(config.nodes).map(([id, binding]) => [id, buildNode(binding)])),
    pipes: config.pipes.map(binding => buildPipe({ ...config.defaults?.pipes, ...binding })),
    annotations: config.annotations?.map(buildAnnotation),
  };
}
