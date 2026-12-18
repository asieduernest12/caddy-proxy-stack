import { Component, OnDestroy, OnInit, signal } from '@angular/core';

type RealtimeConfig = {
  mode?: string;
  channel?: string;
  event?: string;
  apiBase?: string;
  wsPath?: string;
};

type HelloInfo = {
  message?: string;
  service?: string;
  framework?: string;
  hostname?: string;
};

type GameEvent = {
  message: string;
  client: string;
  at: string;
  receivedAt: string;
};

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [],
  template: `
    <main class="shell">
      <header class="hero">
        <p class="eyebrow">caddy-proxy-stack example · Angular CLI</p>
        <h1>Atlas realtime room</h1>
        <p class="lede">
          Angular dev server with HMR in development, static nginx bundle in
          production, and a same-origin WebSocket behind Caddy.
        </p>
      </header>

      <section class="panel status-panel">
        <div>
          <h2>Backend</h2>
          @if (hello(); as info) {
            <p data-testid="hello">
              {{ info.message }} — {{ info.service }} ({{ info.framework }}) on
              <code>{{ info.hostname }}</code>
            </p>
          } @else if (helloError()) {
            <p class="error" data-testid="hello-error">{{ helloError() }}</p>
          } @else {
            <p class="muted" data-testid="hello">Loading API…</p>
          }
        </div>
        <div class="status-badges">
          <span class="badge" data-testid="transport">{{ transport() }}</span>
          <span
            class="badge connection"
            [attr.data-state]="connection()"
            data-testid="connection"
          >
            {{ connection() }}
          </span>
        </div>
      </section>

      <section class="panel">
        <h2>Broadcast a game update</h2>
        <p class="muted">
          Posts to <code>{{ apiBase }}/broadcast</code>; the backend pushes
          <code>{{ eventName }}</code> on channel <code>{{ channelName }}</code>
          over the same-origin WebSocket path.
        </p>
        <form class="composer" (submit)="onSubmit($event)">
          <label class="sr-only" for="message">Message</label>
          <input
            id="message"
            [value]="message()"
            (input)="onInput($event)"
            data-testid="message-input"
            maxlength="200"
            placeholder="Message"
            autocomplete="off"
          />
          <button type="submit" [disabled]="sending()" data-testid="send-button">
            {{ sending() ? 'Sending…' : 'Broadcast' }}
          </button>
        </form>
        <p class="muted small">Client id: <code>{{ client }}</code></p>
        @if (sendError()) {
          <p class="error" data-testid="send-error">{{ sendError() }}</p>
        }
      </section>

      <section class="panel">
        <h2>Live events</h2>
        <ul class="events" data-testid="events">
          @for (item of messages(); track $index) {
            <li class="event-item" data-testid="event-item">
              <strong>{{ item.message }}</strong>
              <span class="meta">
                from {{ item.client }} · sent {{ item.at }} · seen {{ item.receivedAt }}
              </span>
            </li>
          } @empty {
            <li class="muted empty">No broadcasts yet. Send one above.</li>
          }
        </ul>
      </section>
    </main>
  `,
})
export class App implements OnInit, OnDestroy {
  private readonly runtimeConfig: RealtimeConfig =
    ((window as any).__REALTIME_CONFIG__ as RealtimeConfig | undefined) ?? {};
  readonly apiBase = this.runtimeConfig.apiBase || '/api';
  readonly channelName = this.runtimeConfig.channel || 'game';
  readonly eventName = this.runtimeConfig.event || 'GameUpdated';
  readonly client = `angular-${Math.random().toString(36).slice(2, 8)}`;

  readonly hello = signal<HelloInfo | null>(null);
  readonly helloError = signal('');
  readonly connection = signal('connecting');
  readonly transport = signal(this.runtimeConfig.mode || 'unknown');
  readonly messages = signal<GameEvent[]>([]);
  readonly message = signal('Hello from Angular');
  readonly sending = signal(false);
  readonly sendError = signal('');

  private echo: any = null;
  private socket: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private stopped = false;

  ngOnInit(): void {
    void this.loadHello();

    if (!this.runtimeConfig.mode) {
      this.connection.set('config error');
      this.sendError.set(
        'Missing /realtime-config.js (mounted by the stack compose file).',
      );
      return;
    }

    void this.connect();
  }

  ngOnDestroy(): void {
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.echo?.disconnect();
    this.socket?.close();
  }

  onInput(event: Event): void {
    this.message.set((event.target as HTMLInputElement).value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    void this.sendBroadcast();
  }

  private pushMessage(payload: any): void {
    const next: GameEvent = {
      message: payload?.message ?? '(no message)',
      client: payload?.client ?? 'unknown',
      at: payload?.at ?? '',
      receivedAt: new Date().toLocaleTimeString(),
    };
    this.messages.update((items) => [next, ...items].slice(0, 8));
  }

  private async loadHello(): Promise<void> {
    try {
      const response = await fetch(
        `${this.apiBase}/hello?name=${encodeURIComponent('Angular visitor')}`,
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      this.hello.set(await response.json());
    } catch (error) {
      this.helloError.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async connect(): Promise<void> {
    try {
      const response = await fetch(`${this.apiBase}/config`);
      if (!response.ok) {
        throw new Error(`Config request failed with HTTP ${response.status}`);
      }
      const body = await response.json();
      const info = body.realtime || {};
      this.transport.set(info.driver || this.runtimeConfig.mode);

      if (this.runtimeConfig.mode === 'reverb') {
        await this.connectReverb(info);
      } else {
        this.connectNative(info);
      }
    } catch (error) {
      this.connection.set('error');
      this.sendError.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async connectReverb(info: any): Promise<void> {
    const echoModule: any = await import('laravel-echo');
    const pusherModule: any = await import('pusher-js');
    const Echo = echoModule.default ?? echoModule;
    const Pusher = pusherModule.default ?? pusherModule;

    const isTls = window.location.protocol === 'https:';
    const port = window.location.port
      ? Number(window.location.port)
      : isTls
        ? 443
        : 80;

    (window as any).Pusher = Pusher;
    this.echo = new Echo({
      broadcaster: 'reverb',
      key: info.key,
      wsHost: window.location.hostname,
      wsPort: port,
      wssPort: port,
      forceTLS: isTls,
      enabledTransports: ['ws', 'wss'],
      wsPath: info.path || '/ws',
      disableStats: true,
    });

    const pusher = this.echo.connector.pusher;
    this.connection.set(this.echo.connectionStatus());
    pusher.connection.bind('state_change', ({ current }: { current: string }) => {
      this.connection.set(current);
    });

    this.echo
      .channel(this.channelName)
      .listen(`.${this.eventName}`, (payload: any) => this.pushMessage(payload));
  }

  private connectNative(info: any): void {
    const path = info.path || this.runtimeConfig.wsPath || '/ws';
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${window.location.host}${path}`;

    const open = (): void => {
      if (this.stopped) {
        return;
      }
      this.connection.set('connecting');
      this.socket = new WebSocket(url);

      this.socket.addEventListener('open', () => {
        this.connection.set('connected');
      });

      this.socket.addEventListener('message', (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.event === this.eventName) {
            this.pushMessage(payload);
          }
        } catch {
          // Ignore non-JSON frames.
        }
      });

      this.socket.addEventListener('close', () => {
        if (this.stopped) {
          return;
        }
        this.connection.set('disconnected');
        this.reconnectTimer = window.setTimeout(open, 1500);
      });

      this.socket.addEventListener('error', () => {
        this.connection.set('error');
        this.socket?.close();
      });
    };

    open();
  }

  private async sendBroadcast(): Promise<void> {
    this.sending.set(true);
    this.sendError.set('');
    try {
      const response = await fetch(`${this.apiBase}/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: this.message(), client: this.client }),
      });
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`HTTP ${response.status}: ${body}`);
      }
      await response.json();
    } catch (error) {
      this.sendError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.sending.set(false);
    }
  }
}
