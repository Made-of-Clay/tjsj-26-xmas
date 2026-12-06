export type EventHandler<T> = (payload: T) => void;

/**
 * Minimal typed event emitter. `on` returns an unsubscribe function so
 * consumers (steps 03/04) can wire and unwire without bookkeeping.
 */
export class Emitter<Events extends object> {
    #handlers = new Map<keyof Events, Set<EventHandler<never>>>();

    on<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): () => void {
        let handlers = this.#handlers.get(event);
        if (!handlers) {
            handlers = new Set<EventHandler<never>>();
            this.#handlers.set(event, handlers);
        }
        handlers.add(handler as EventHandler<never>);
        return () => this.off(event, handler);
    }

    off<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): void {
        this.#handlers.get(event)?.delete(handler as EventHandler<never>);
    }

    emit<K extends keyof Events>(event: K, payload: Events[K]): void {
        const handlers = this.#handlers.get(event);
        if (!handlers) return;
        for (const handler of handlers) {
            (handler as EventHandler<Events[K]>)(payload);
        }
    }
}
