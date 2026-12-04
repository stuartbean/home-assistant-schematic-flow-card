import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { HomeAssistant } from './types.js';

type TemplateConnection = {
  subscribeMessage: (
    callback: (event: { result: unknown } | { error: string; level: string }) => void,
    message: { type: 'render_template'; template: string; report_errors: boolean },
  ) => Promise<() => Promise<void>>;
};

type TemplateSubscription = {
  value?: string;
  unsubscribe?: Promise<() => Promise<void>>;
};

export class TemplateResults implements ReactiveController {
  private _connected = false;
  private _connection?: TemplateConnection;
  private readonly _subscriptions = new Map<string, TemplateSubscription>();

  constructor(
    private readonly _host: ReactiveControllerHost,
    private readonly _getHass: () => (HomeAssistant & { connection?: TemplateConnection }) | undefined,
  ) {
    this._host.addController(this);
  }

  get(template: string): string {
    const existing = this._subscriptions.get(template);
    if (existing) return existing.value ?? '';
    if (!this._connection) return '';

    const subscription: TemplateSubscription = {};
    this._subscriptions.set(template, subscription);
    subscription.unsubscribe = this._connection.subscribeMessage((event) => {
      if (this._subscriptions.get(template) !== subscription) return;
      if ('error' in event) {
        if (event.level !== 'ERROR') return;
        console.warn('Schematic Flow Card template:', event.error);
        subscription.value = undefined;
      } else {
        const { result } = event;
        subscription.value = result == null || typeof result === 'object'
          ? undefined
          : String(result);
      }
      this._host.requestUpdate();
    }, { type: 'render_template', template, report_errors: true });
    void subscription.unsubscribe.catch((error) => {
      if (this._subscriptions.get(template) === subscription) {
        console.warn('Schematic Flow Card template:', error);
      }
    });
    return subscription.value ?? '';
  }

  clear(): void {
    for (const { unsubscribe } of this._subscriptions.values()) {
      void unsubscribe?.then((stop) => stop()).catch(() => {});
    }
    this._subscriptions.clear();
  }

  hostConnected(): void {
    this._connected = true;
    this._host.requestUpdate();
  }

  hostDisconnected(): void {
    this._connected = false;
    this._connection = undefined;
    this.clear();
  }

  hostUpdate(): void {
    const connection = this._getHass()?.connection;
    if (!this._connected || connection === this._connection) return;

    this.clear();
    this._connection = connection;
  }
}

function isTemplate(value: string): boolean {
  return /\{[{%#]/.test(value);
}

export function resolveTemplate(
  value: string | null | undefined,
  hass: HomeAssistant | null | undefined,
): string | null | undefined {
  if (typeof value !== 'string') return value === null ? null : undefined;
  if (!hass || !('templateResults' in hass) || !(hass.templateResults instanceof TemplateResults)) {
    return value;
  }
  return isTemplate(value) ? hass.templateResults.get(value) : value;
}

export function resolveTemplateBoolean(
  value: string | null | undefined,
  hass: HomeAssistant | null | undefined,
): boolean | undefined {
  const normalized = resolveTemplate(value, hass)?.trim().toLowerCase() ?? '';
  if (['true', 'yes', 'on', 'enable', '1'].includes(normalized)) return true;
  if (['false', 'no', 'off', 'disable', '0'].includes(normalized)) return false;
  return undefined;
}
