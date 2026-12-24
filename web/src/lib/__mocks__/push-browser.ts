/** The browser as the stories about notifications on a device need it (`src/lib/push.ts`). Not in the image (`.dockerignore`). */

/** A browser that answers as the story says, whatever the one showing it would. Returns the way back. */
export function browser(permission: NotificationPermission, { push = true, userAgent = "Android" } = {}): () => void {
  const was = [
    [window, "PushManager"],
    [window, "Notification"],
    [navigator, "userAgent"],
  ].map(([on, name]) => ({ on: on as object, name: name as string, own: Object.getOwnPropertyDescriptor(on, name as string) }));
  if (push) {
    Object.defineProperty(window, "PushManager", { value: function PushManager() {}, configurable: true });
  } else {
    Reflect.deleteProperty(window, "PushManager");
  }
  Object.defineProperty(window, "Notification", { value: { permission, requestPermission: async () => permission }, configurable: true });
  Object.defineProperty(navigator, "userAgent", { value: userAgent, configurable: true });
  return () => {
    for (const { on, name, own } of was) {
      if (own) Object.defineProperty(on, name, own);
      else Reflect.deleteProperty(on, name);
    }
  };
}

/** A service worker whose push service gives a subscription. Returns the way back. */
export function subscribes(): () => void {
  const subscription = {
    toJSON: () => ({ endpoint: "https://push.invalid/1", keys: { p256dh: "p", auth: "a" } }),
    options: { applicationServerKey: null },
    unsubscribe: async () => {
      held = null;
      return true;
    },
  };
  let held: typeof subscription | null = null;
  const pushManager = {
    getSubscription: async () => held,
    subscribe: async () => (held = subscription),
  };
  const registration = { pushManager };
  Object.defineProperty(navigator, "serviceWorker", {
    value: { register: async () => registration, ready: Promise.resolve(registration), getRegistration: async () => registration },
    configurable: true,
  });
  return () => {
    // Its own is the prototype's, which this uncovers.
    Reflect.deleteProperty(navigator, "serviceWorker");
    localStorage.removeItem("push-owner");
    localStorage.removeItem("push-turned-down");
  };
}
