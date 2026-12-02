import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { HomeAssistant } from './types.js';

type TemplateSubscription = {
  value?: string;
  unsubscribe?: Promise<() => Promise<void>>;
};

export class TemplateResults implements ReactiveController {
  private _connected = false;
  private _connection?: HomeAssistant['connection'];
  private readonly _subscriptions = new Map<string, TemplateSubscription>();

  constructor(
    private readonly _host: ReactiveControllerHost,
    private readonly _getConnection: () => HomeAssistant['connection'],
  ) {
    this._host.addController(this);
  }

  get(template: string): string {
    if (!/\{[{%#]/.test(template)) return template;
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
          : String(result).trim();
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
    const connection = this._getConnection();
    if (!this._connected || connection === this._connection) return;

    this.clear();
    this._connection = connection;
  }
}
