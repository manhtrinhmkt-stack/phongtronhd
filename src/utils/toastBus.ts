type ToastListener = (message: string) => void;

class ToastBus {
  private listener: ToastListener | null = null;

  setListener(fn: ToastListener | null) {
    this.listener = fn;
  }

  show(message: string) {
    if (this.listener) {
      this.listener(message);
    }
  }
}

export const toastBus = new ToastBus();
