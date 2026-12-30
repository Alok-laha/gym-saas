"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Download, X } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type InstallContextValue = {
  isMobile: boolean;
  isInstalled: boolean;
  promptInstall: () => Promise<boolean>;
};

const InstallContext = createContext<InstallContextValue | null>(null);

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [isMobile, setIsMobile] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 760px)");
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const updateMobile = () => setIsMobile(mobileQuery.matches);
    const updateInstalled = () =>
      setIsInstalled(
        standaloneQuery.matches ||
          Boolean(
            (navigator as Navigator & { standalone?: boolean }).standalone,
          ),
      );
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    updateMobile();
    updateInstalled();
    mobileQuery.addEventListener("change", updateMobile);
    standaloneQuery.addEventListener("change", updateInstalled);
    window.addEventListener(
      "beforeinstallprompt",
      onBeforeInstallPrompt as EventListener,
    );
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      mobileQuery.removeEventListener("change", updateMobile);
      standaloneQuery.removeEventListener("change", updateInstalled);
      window.removeEventListener(
        "beforeinstallprompt",
        onBeforeInstallPrompt as EventListener,
      );
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function promptInstall() {
    if (!installPrompt) return false;

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
      return true;
    } catch (error) {
      console.error("Could not open the app install prompt.", error);
      setInstallPrompt(null);
      return false;
    }
  }

  return (
    <InstallContext.Provider
      value={{ isMobile, isInstalled, promptInstall }}
    >
      {children}
    </InstallContext.Provider>
  );
}

function usePwaInstall() {
  const context = useContext(InstallContext);
  if (!context) {
    throw new Error("PWA install controls must be inside PwaInstallProvider.");
  }
  return context;
}

function InstallInstructions({
  isIos,
  onClose,
}: {
  isIos: boolean;
  onClose: () => void;
}) {
  return (
    <div className="pwa-install-backdrop" onClick={onClose}>
      <section
        aria-labelledby="pwa-install-title"
        aria-modal="true"
        className="pwa-install-dialog"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="pwa-install-dialog-heading">
          <div>
            <h2 id="pwa-install-title">Add Gymflow to your phone</h2>
            <p>
              {isIos
                ? "In Safari, tap Share, then choose Add to Home Screen."
                : "Open your browser menu and choose Install app or Add to Home screen."}
            </p>
          </div>
          <button
            aria-label="Close install instructions"
            className="pwa-install-close"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <button className="primary" onClick={onClose} type="button">
          Got it
        </button>
      </section>
    </div>
  );
}

export function HomeInstallPrompt() {
  const { isMobile, isInstalled, promptInstall } = usePwaInstall();
  const isIos = isIosDevice();
  const [dismissed, setDismissed] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  if (!isMobile || isInstalled || dismissed) return null;

  async function install() {
    if (!(await promptInstall())) setShowInstructions(true);
  }

  return (
    <>
      <aside className="pwa-install-prompt">
        <div className="pwa-install-copy">
          <strong>Take Gymflow with you</strong>
          <span>Add the app to your home screen for quick access.</span>
        </div>
        <div className="pwa-install-actions">
          <button className="primary" onClick={install} type="button">
            <Download size={16} />
            Install app
          </button>
          <button
            className="pwa-install-dismiss"
            onClick={() => setDismissed(true)}
            type="button"
          >
            Not now
          </button>
        </div>
      </aside>
      {showInstructions && (
        <InstallInstructions
          isIos={isIos}
          onClose={() => setShowInstructions(false)}
        />
      )}
    </>
  );
}

export function InstallAppButton() {
  const { isMobile, isInstalled, promptInstall } = usePwaInstall();
  const isIos = isIosDevice();
  const [showInstructions, setShowInstructions] = useState(false);

  if (!isMobile || isInstalled) return null;

  async function install() {
    if (!(await promptInstall())) setShowInstructions(true);
  }

  return (
    <>
      <button
        aria-label="Install Gymflow app"
        className="secondary pwa-install-button"
        onClick={install}
        type="button"
      >
        <Download size={16} />
        <span>Install app</span>
      </button>
      {showInstructions && (
        <InstallInstructions
          isIos={isIos}
          onClose={() => setShowInstructions(false)}
        />
      )}
    </>
  );
}
